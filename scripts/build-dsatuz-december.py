"""Build versioned SAT source content and frozen December practice allocations."""
from __future__ import annotations

from collections import Counter, defaultdict
import hashlib
import argparse
import html
import importlib.util
import io
import json
from pathlib import Path
import re
import sys
import unicodedata
import subprocess
from fractions import Fraction

import pymupdf
from PIL import Image, ImageDraw
from bs4 import BeautifulSoup

from lib.sat_questionbank import plain, unified
from lib.dsatuz_inventory import ocr_words
from lib.dsatuz_presentation import apply_reviewed_transcriptions, note_lists

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / 'tmp/sat-dsatuz'
DATA = ROOT / 'src/data/sat'
ASSETS = ROOT / 'public/sat/december-2026'
SOURCES = Path('D:/Downloads/Telegram Desktop')
READING_TASK=re.compile(r'(?m)^(Which (?:choice|statement|quotation|finding|potential finding|additional finding|of the following)|Based on\b|As used in the text|As presented in the text|According to the (?:text|table|graph)|What is (?:the main|a potential)|What does the text|The student wants|Assuming the data|How would|Both texts discuss)')
spec = importlib.util.spec_from_file_location('sat_pdf_source', ROOT / 'scripts/import-sat-questionbank.py')
source_module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(source_module)


class SourceHTML(source_module.Builder):
    def __init__(self):
        ASSETS.mkdir(parents=True, exist_ok=True)
        self.verify = False

    def asset(self, content, extension):
        name = hashlib.sha256(content).hexdigest()[:24]+'.'+extension
        path = ASSETS / name
        if not path.exists():
            path.write_bytes(content)
        # The shared converter validates its internal prefix before publication.
        return '/sat/question-bank/'+name

    def html(self, raw):
        # Reuse the reviewed MathML/SVG conversion, with this collection's asset root.
        result = super().html(raw)
        return result.replace('/sat/question-bank/','/sat/december-2026/')


def original_official_questions(renderer):
    index = json.loads((CACHE/'supplied-official-index.json').read_text(encoding='utf-8'))
    literal=json.loads((CACHE/'exact-source-matches.json').read_text(encoding='utf-8')) if (CACHE/'exact-source-matches.json').exists() else []
    ids={row['questionId'] for row in index}
    metadata={row['questionId']:row for section in [1,2] for row in json.loads((CACHE/f'official-index-{section}.json').read_text(encoding='utf-8'))}
    for match in literal:
        if match['sourceKeyAgrees'] and match['officialId'] not in ids:
            index.append(metadata[match['officialId']]);ids.add(match['officialId'])
    questions = []
    for metadata in index:
        source_id = metadata['questionId']
        raw = unified(json.loads((CACHE/'official'/(source_id+'.json')).read_text(encoding='utf-8')), source_id)
        context, task = renderer.content(raw)
        mc = raw['type']=='mcq'
        answers = raw['correct_answer']
        options = raw.get('answerOptions',[])
        if mc and answers[0] not in ['A','B','C','D']:
            answers = [chr(65+next(i for i,o in enumerate(options) if o['id']==key)) for key in raw['keys']]
        section = 'math' if metadata['pPcc'].split('#')[1] in ['H','P','Q','S'] else 'reading-writing'
        question = dict(id=source_id, moduleId='math1' if section=='math' else 'rw1', number=1,
            section=section,kind='multiple-choice' if mc else 'student-response',correctAnswer=answers[0],
            prompt=plain(raw.get('stimulus','')+'\n\n'+raw['stem']),
            choices=[{'key':chr(65+i),'text':plain(o['content']),'html':renderer.html(o['content'])} for i,o in enumerate(options)] if mc else [],
            domain=metadata['primary_class_cd_desc'],skill=metadata['skill_desc'],
            difficulty={'E':'Foundation','M':'Medium','H':'Advanced'}[metadata['difficulty']],
            asset='',assetWidth=0,assetHeight=0,explanation=plain(raw['rationale']),sourceQuestionId=source_id,
            sourceContent={'context':context,'task':task,'explanation':renderer.html(raw['rationale'])})
        if not mc:question['acceptedAnswers']=answers
        questions.append(question)
    return questions


def image_html(renderer, image, label):
    stream=io.BytesIO()
    image.save(stream,format='WEBP',lossless=True,method=4)
    path=renderer.asset(stream.getvalue(),'webp').replace('/sat/question-bank/','/sat/december-2026/')
    return '<img src="'+path+'" alt="'+html.escape(label,quote=True)+'" width="'+str(image.width)+'" height="'+str(image.height)+'" />'


def image_asset(renderer,image):
    stream=io.BytesIO();image.save(stream,format='WEBP',lossless=True,method=4)
    return renderer.asset(stream.getvalue(),'webp').replace('/sat/question-bank/','/sat/december-2026/')


def original_question_visual(renderer,markup):
    paths=re.findall(r'<img src="(/sat/december-2026/[a-f0-9]{24}\.webp)"',markup)
    assert paths,'Missing original question crop'
    images=[Image.open(ROOT/'public'/path.lstrip('/')).convert('RGB') for path in paths]
    if len(images)==1:asset=paths[0]
    else:
        combined=Image.new('RGB',(max(image.width for image in images),sum(image.height for image in images)+16*(len(images)-1)),'white')
        top=0
        for image in images:
            combined.paste(image,((combined.width-image.width)//2,top));top+=image.height+16
        asset=image_asset(renderer,combined)
    return {'asset':asset,'alt':'Original source question'}


def remap_letters(text,mapping):
    def replace(match):
        return re.sub(r'\b[A-D]\b',lambda letter:mapping[letter[0]],match[0])
    return re.sub(r'\bChoices?\s+[A-D](?:(?:,\s*(?:and\s+)?|\s+and\s+)[A-D])*',replace,text)


def crop_parts(renderer, document, parts, label, remove_number=False):
    tags=[]
    for page,box in parts:
        clip=pymupdf.Rect(box)
        if clip.is_empty:continue
        pix=document[page-1].get_pixmap(matrix=pymupdf.Matrix(2.4,2.4),clip=clip)
        image=Image.frombytes('RGB',[pix.width,pix.height],pix.samples)
        if remove_number:
            for word in document[page-1].get_text('words'):
                if re.fullmatch(r'\d+\.',word[4]) and clip.x0-1<=word[0]<clip.x0+8 and clip.y0-2<=word[1]<clip.y0+6:
                    ImageDraw.Draw(image).rectangle([(max(0,(word[0]-clip.x0-1)*2.4),max(0,(word[1]-clip.y0-1)*2.4)),
                        ((word[2]-clip.x0+1)*2.4,(word[3]-clip.y0+1)*2.4)],fill='white')
        ink=image.convert('L').point(lambda pixel:255 if pixel<160 else 0).getbbox()
        if not ink:continue
        image=image.crop((max(0,ink[0]-8),max(0,ink[1]-8),min(image.width,ink[2]+8),min(image.height,ink[3]+8)))
        tags.append(image_html(renderer,image,label))
    return ''.join(tags)


def native_math_content(renderer, record):
    """Copy original stem/choice pixels, excluding the printed labels and source keys."""
    cache_version='native-content-v4' if record['group'].startswith('hard-math') else ('native-content-v9' if record['group'].startswith('november-') else 'native-content-v8')
    cached=CACHE/cache_version/(record['sourceId']+'.json')
    if cached.exists():
        data=json.loads(cached.read_text(encoding='utf-8'));return data['task'],data['choices']
    stem=[]
    choices=defaultdict(list)
    current=None
    with pymupdf.open(SOURCES/record['filename']) as document:
        for part in record['parts']:
            page=document[part['page']-1]
            left,top,right,bottom=part['box']
            lines=part['lines']
            headings=[l['box'][1] for l in lines if re.match(r'Section \d:',l['text'])]
            if headings:bottom=min(bottom,min(headings)-4)
            labels=[]
            page_words=page.get_text('words')
            for word in page_words:
                if left<=word[0]<left+48 and top-1<=word[1]<bottom and re.fullmatch(r'[A-D]' if record['group'].startswith('march-') else r'[A-D][).]',word[4]):
                    labels.append((word[1],word[4][0],word[2]+2,(word[1]+word[3])/2,word[3]))
            labels.sort()
            if record['group'].startswith('march-') and current is None:
                first_a=next((index for index,label in enumerate(labels) if label[1]=='A'),None)
                labels=labels[first_a:] if first_a is not None else []
            response=next((l['box'][1] for l in lines if l['text'].startswith('Student-Produced Response:')),None)
            if not labels:
                end=min(bottom,response-4) if response else bottom
                if current:choices[current].append((part['page'],[left+18,top,right,end]))
                else:stem.append((part['page'],[left,top,right,end]))
                continue
            bodies={key:[] for _,key,_,_,_ in labels}
            for word in page_words:
                if word[0]<labels[0][2] or word[2]>right+1 or word[1]<labels[0][0]-13 or word[3]>bottom:continue
                if 'TopTierPrep' in word[4] or re.fullmatch(r'[A-D][).]?',word[4]):continue
                if record['section']=='reading-writing':
                    preceding=[label for label in labels if word[1]>=label[0]-1]
                    nearest=preceding[-1] if preceding else labels[0]
                else:
                    nearest=min(labels,key=lambda label:abs(label[3]-(word[1]+word[3])/2))
                bodies[nearest[1]].append(word)
            bounds={}
            for y,key,x,center,label_bottom in labels:
                assigned=bodies[key]
                bounds[key]=(min([y]+[word[1] for word in assigned])-2,max([label_bottom]+[word[3] for word in assigned])+2)
            first_top=bounds[labels[0][1]][0]
            if record['group'].startswith('november-'):
                first_top=labels[0][0]-3
            if not current:
                stem.append((part['page'],[left,top,right,first_top-2]))
            else:
                choices[current].append((part['page'],[left+18,top,right,first_top-2]))
            for i,(y,key,x,center,label_bottom) in enumerate(labels):
                start,end=bounds[key]
                if i+1==len(labels):end=bottom
                choices[key].append((part['page'],[x,start,right,end]))
                current=key
        task=crop_parts(renderer,document,stem,record['text'].split('\nA)')[0].strip(),True)
        rendered=[{'key':key,'text':'Original choice '+key,'html':crop_parts(renderer,document,parts,'Choice '+key)} for key,parts in sorted(choices.items())]
    cached.parent.mkdir(exist_ok=True)
    cached.write_text(json.dumps({'task':task,'choices':rendered},ensure_ascii=False),encoding='utf-8')
    return task,rendered


def reviewed_hard_math(renderer, records):
    solutions=json.loads((DATA/'decemberHardMathSolutions.json').read_text(encoding='utf-8'))
    result=[]
    by_id={r['sourceId']:r for r in records}
    for source_id,solution in solutions.items():
        record=by_id[source_id]
        task,choices=native_math_content(renderer,record)
        mc=solution['answer'] in ['A','B','C','D']
        if mc:assert [c['key'] for c in choices]==list('ABCD'),source_id
        n=record['sourceNumber']
        domain='Algebra' if n<=20 or 106<=n<=125 else 'Advanced Math' if n<=65 or 126<=n<=170 else 'Geometry and Trigonometry' if n<=90 or 171<=n<=195 else 'Problem-Solving and Data Analysis'
        if n==190:domain='Algebra'
        if n==116:domain='Advanced Math'
        q=dict(id=source_id,moduleId='math2',number=1,section='math',kind='multiple-choice' if mc else 'student-response',
               correctAnswer=solution['answer'],prompt=record['text'],choices=choices if mc else [],
               domain=domain,skill=math_skill(n,domain),
               difficulty='Medium' if solution['score']<=6 else 'Advanced',asset='',assetWidth=0,assetHeight=0,explanation=solution['explanation'],
               sourceQuestionId=source_id,visual=original_question_visual(renderer,task),sourceContent={'context':'','task':'','explanation':'<p>'+html.escape(solution['explanation'])+'</p>'})
        if not mc:
            answers=solution.get('acceptedAnswers',[solution['answer']])[:]
            if not solution.get('sourceCorrection'):
                source_key=record['answers'][0].replace('\u2212','-').replace(',','')
                answers.extend(re.findall(r'-?(?:\d+(?:/\d+)?(?:\.\d+)?|\.\d+)',source_key))
            q['acceptedAnswers']=list(dict.fromkeys(answers))
        result.append(q)
    return result


def math_skill(number,domain):
    if domain=='Algebra':
        if number in [1,2,10,13,14,109,110,111,115,117,119,120,121,190]:return 'Systems of two linear equations in two variables'
        if number in [3,18,20,107,108,122]:return 'Linear inequalities in one or two variables'
        if number in [4,11,12,116]:return 'Linear equations in one variable'
        if number==8:return 'Linear equations in two variables'
        return 'Linear functions'
    if domain=='Advanced Math':
        if number in [24,26,27,29,30,31,35,42,55,61,132,133,134,136]:return 'Equivalent expressions'
        if number in [25,32,34,40,43,46,50,58,60,63,64,65,116,127,130,137,138,143,146,147,151,160,161,162,166]:return 'Nonlinear equations in one variable and systems of equations in two variables'
        if number in [159,168]:return 'Equivalent expressions'
        return 'Nonlinear functions'
    if domain=='Geometry and Trigonometry':
        if number in [66,67,73,76,77,78,84,87,88,172,173,176,177,180,183,187,191,192,195]:return 'Area and volume'
        if number in [68,70,75,85,171,174]:return 'Lines, angles, and triangles'
        if number in [72,74,82,86,175,181,182,185,186]:return 'Right triangles and trigonometry'
        return 'Circles'
    if number in [91,101,208]:return 'Two-variable data: Models and scatterplots'
    if number in [92,97,104,204,205,210]:return 'One-variable data: Distributions and measures of center and spread'
    if number in [96,206,209]:return 'Probability and conditional probability'
    if number==197:return 'Evaluating statistical claims: Observational studies and experiments'
    if number in [94,99,105,202,203,207]:return 'Ratios, rates, proportional relationships, and units'
    return 'Percentages'


def reviewed_grammar(renderer,records):
    manual=json.loads((DATA/'decemberGrammarSolutions.json').read_text(encoding='utf-8'))
    audit=json.loads((CACHE/'grammar-audit.json').read_text(encoding='utf-8'))
    sources={r['sourceId']:r for r in records}
    result=[]
    for row in audit:
        source_id=row['sourceId']
        solution=manual.get(source_id)
        if not solution and row['status']!='key-agrees':continue
        source=sources[source_id]
        path=CACHE/'hard-grammar'/f'{source["sourceNumber"]:03}.png'
        image=Image.open(path).convert('RGB');w,h=image.size
        words=ocr_words(path.with_suffix('.tsv'))
        context_words=[word for word in words if word['box'][0]<w*.49]
        bottom=min(h,max(word['box'][3] for word in context_words)+8)
        original_context=image.crop((0,0,int(w*.495),bottom))
        choices=[]
        for i,box in enumerate(row['choiceBounds']):
            choice=image.crop(tuple(box))
            # Tight crops preserve the supplied pixels at their native readable size.
            ink=choice.convert('L').point(lambda pixel:255 if pixel<150 else 0).getbbox()
            if ink:choice=choice.crop((max(0,ink[0]-4),max(0,ink[1]-4),min(choice.width,ink[2]+4),min(choice.height,ink[3]+4)))
            text=row['choiceText'][i] or 'Original choice '+chr(65+i)
            choices.append({'key':chr(65+i),'text':text,'html':image_html(renderer,choice,text)})
        for key,text in (solution or {}).get('choiceCorrections',{}).items():
            choices[ord(key)-65]={'key':key,'text':text,'html':'<p>'+html.escape(text)+'</p>'}
        if solution:
            answer=solution['answer'];explanation=solution['explanation'];skill=solution['skill'];rating='Advanced'
            explanation_html='<p>'+html.escape(explanation)+'</p>'
        else:
            candidate=row['candidate'];mapping={candidate['choices'][old]['key']:chr(65+i) for i,old in enumerate(row['mapping'])}
            answer=row['sourceAnswer'];explanation=remap_letters(candidate['explanation'],mapping)
            explanation_html=renderer.html(remap_letters(candidate['sourceContent']['explanation'],mapping))
            skill=candidate['skill'];rating=candidate['difficulty']
        assert answer==source['answers'][0] or (solution and solution.get('sourceCorrection')),source_id
        task='Which choice completes the text so that it conforms to the conventions of Standard English?'
        result.append(dict(id=source_id,moduleId='rw2',number=1,section='reading-writing',kind='multiple-choice',
          correctAnswer=answer,prompt=source['text'],choices=choices,domain='Standard English Conventions',skill=skill,difficulty=rating,
          asset='',assetWidth=0,assetHeight=0,explanation=explanation,sourceQuestionId='dsatuz-'+source_id,
          visual={'asset':image_asset(renderer,original_context),'alt':'Original passage: '+ ' '.join(word['text'] for word in context_words)},
          sourceContent={'context':'','task':'<p>'+task+'</p>','explanation':explanation_html}))
        if row['status']=='key-agrees':result[-1]['sourceFamily']=row['candidateId']
        if source_id in ['hard-grammar-69','hard-grammar-70']:result[-1]['sourceFamily']='dsatuz-michelin-scope-influence'
    return result


def reviewed_reading(renderer,records):
    manual=json.loads((DATA/'decemberReadingSolutions.json').read_text(encoding='utf-8'))
    by_id={r['sourceId']:r for r in records};result=[]
    for source_id,solution in manual.items():
        record=by_id[source_id]
        chunks=re.split(r'(?m)^([A-D])\.\s*',record['text'])
        assert chunks[1::2]==list('ABCD'),source_id
        stem=re.sub(r'^\d+\.\s*','',chunks[0]).strip()
        match=re.search(r'(?m)^(?:Which choice|As used in the text|Based on the texts)[\s\S]*\?\s*$',stem)
        assert match,source_id
        context=stem[:match.start()].strip();task=match[0].strip()
        def text(value):
            return re.sub(r'\s+',' ',re.sub(r'(?<=[A-Za-z])-\n(?=[A-Za-z])','',value)).strip()
        context=text(context);task=text(task)
        if source_id.endswith('-hard-1'):
            context=context.replace('relatively its trajectory','relatively ______ its trajectory')
        if source_id=='november-3-1-2-hard-3':context=context.replace('unusually because','unusually ______ because')
        if source_id=='november-4-1-2-hard-2':context+=' ______'
        if source_id=='november-4-1-2-hard-3':context=context.replace('not always :','not always ______:')
        if source_id=='november-4-1-2-hard-4':context=context.replace('hardly brand success','hardly ______ brand success')
        choices=[{'key':key,'text':text(value),'html':'<p>'+html.escape(text(value))+'</p>'} for key,value in zip(chunks[1::2],chunks[2::2])]
        context_html='<p>'+html.escape(context)+'</p>'
        if source_id=='november-3-1-2-hard-2':
            original=stem[:match.start()].strip();poem_start=original.index('There is no Frigate like a Book',original.index('There is no Frigate like a Book')+1) if original.count('There is no Frigate like a Book')>1 else original.index('\nThere is no Frigate like a Book')+1
            context_html='<p>'+html.escape(text(original[:poem_start]))+'</p><p>'+html.escape(original[poem_start:].strip()).replace('\n','<br />')+'</p>'
        elif 'Text 1:' in context and 'Text 2:' in context:
            one,two=context.split('Text 2:',1)
            context_html='<p><strong>Text 1:</strong> '+html.escape(one.removeprefix('Text 1:').strip())+'</p><p><strong>Text 2:</strong> '+html.escape(two.strip())+'</p>'
        skill=solution['skill']
        domain='Craft and Structure' if skill in ['Words in Context','Text Structure and Purpose','Cross-Text Connections'] else 'Information and Ideas'
        result.append(dict(id=source_id,moduleId='rw2',number=1,section='reading-writing',kind='multiple-choice',
          correctAnswer=solution['answer'],prompt=context+'\n\n'+task,choices=choices,domain=domain,skill=skill,difficulty='Advanced',
          asset='',assetWidth=0,assetHeight=0,explanation=solution['explanation'],sourceQuestionId='dsatuz-'+source_id,
          sourceContent={'context':context_html,'task':'<p>'+html.escape(task)+'</p>','explanation':'<p>'+html.escape(solution['explanation'])+'</p>'}))
        families={'november-3-1-2-hard-1':'monarch-legitimacy','november-4-1-2-hard-1':'monarch-legitimacy',
                  'november-3-1-2-hard-4':'lindy-hop-structure','november-3-1-2-hard-6':'lindy-hop-structure'}
        if source_id in families:result[-1]['sourceFamily']=families[source_id]
    return result


def native_reading_context(renderer,record):
    before_choices=re.split(r'(?m)^A\s*\n' if record['group'].startswith('march-') else r'(?m)^A[.)]\s*',unicodedata.normalize('NFKC',record['text']),maxsplit=1)[0]
    marker=READING_TASK.search(before_choices)
    assert marker,record['sourceId']
    task=before_choices[marker.start():].strip()
    first_line=task.split('\n')[0]
    parts=[]
    for part in record['parts']:
        found=next((line for line in part['lines'] if unicodedata.normalize('NFKC',line['text'])==first_line),None)
        left,top,right,bottom=part['box']
        if found:bottom=min(bottom,found['box'][1]-3)
        if bottom>top:parts.append((part['page'],[left,top,right,bottom]))
        if found:break
    with pymupdf.open(SOURCES/record['filename']) as document:
        markup=crop_parts(renderer,document,parts,'Original reading passage')
    task=re.sub(r'\s+',' ',task)
    return original_question_visual(renderer,markup),'<p>'+html.escape(task)+'</p>'


def november_reading_content(renderer, record, solution):
    """Restore the source's front-loaded tasks and actual blank rules as readable HTML."""
    lines=[]
    with pymupdf.open(SOURCES/record['filename']) as document:
        for part in record['parts']:
            rules=[d['rect'] for d in document[part['page']-1].get_drawings()
                   if d['rect'].height<1 and 35<d['rect'].width<80
                   and part['box'][1]<=d['rect'].y0<=part['box'][3]]
            used=set()
            for line in part['lines']:
                box=line['box'];text=line['text']
                for i,rule in enumerate(rules):
                    if i not in used and abs(rule.y0-(box[3]-2.5))<3:
                        words=[w for w in document[part['page']-1].get_text('words')
                               if abs(w[1]-box[1])<2 and w[0]>=part['box'][0] and w[2]<=part['box'][2]]
                        before=' '.join(w[4] for w in words if w[2]<rule.x0+2)
                        after=' '.join(w[4] for w in words if w[0]>rule.x1-2)
                        text=before+' ______ '+after;used.add(i)
                lines.append(text)
    raw=re.sub(r'^\d+\.\s*','', '\n'.join(lines))
    body=re.split(r'(?m)^A[.)]\s*',raw,maxsplit=1)[0]
    options=re.split(r'(?m)^[A-D][.)]\s*',raw)[1:]
    assert len(options)==4,record['sourceId']
    squash=lambda value:re.sub(r'\s+',' ',re.sub(r'(?<=[a-z])-\n(?=[a-z])','',value)).strip()
    if re.match(r'^(?:Which|As used|According to|Based on|What does|The student wants)',body):
        end=body.index('?')+1;task=squash(body[:end]);context=body[end:].strip()
    else:
        marker=READING_TASK.search(body);assert marker,record['sourceId']
        context=body[:marker.start()].strip();task=squash(body[marker.start():])
    context=solution.get('context',context);task=solution.get('task',task)
    markup='<p>'+html.escape(squash(context))+'</p>'
    target=solution.get('targetSentence')
    if target:
        assert target in squash(context),(record['sourceId'],'Missing marked sentence')
        markup=markup.replace(html.escape(target),'<u>'+html.escape(target)+'</u>')
    if record['group'] in ['november-3','november-4'] and not solution.get('context') and len(re.findall(r'(?m)^\d+(?:\.\d+)?$',context))>=3:
        original,_=native_reading_context(renderer,record)
        markup=''.join('<img src="'+html.escape(path)+'" alt="Original passage and source table" />' for path in original.get('assets',[original.get('asset')]) if path)
    # Original tables remain source pixels; their prose follows in the source order.
    starts={'november-1-1-1-baseline-8':'Some scientists','november-1-1-2-easy-12':'In the table,',
        'november-1-1-2-easy-14':'Deposits of','november-1-1-2-easy-15':'To keep',
        'november-1-1-2-hard-11':'Drosophila (','november-1-1-2-hard-12':'The ability',
        'november-1-1-2-hard-13':'Deposits of','november-2-1-1-baseline-11':'The nearly',
        'november-2-1-2-easy-10':'To keep','november-2-1-2-hard-9':'The ability'}
    start=starts.get(record['sourceId'])
    if start and not solution.get('context'):
        prose=context.index(start);table=context[:prose].strip();first=table.split('\n')[0]
        clips=[]
        for part in record['parts']:
            top=next((l['box'][1]-2 for l in part['lines'] if l['text']==first),None)
            bottom=next((l['box'][1]-3 for l in part['lines'] if l['text'].startswith(start)),None)
            if top is not None:clips.append([part['page'],[part['box'][0],top,part['box'][2],bottom or part['box'][3]]])
        assert clips,record['sourceId']
        with pymupdf.open(SOURCES/record['filename']) as document:
            markup=crop_parts(renderer,document,clips,'Original source table')+'<p>'+html.escape(squash(context[prose:]))+'</p>'
    choices=[{'key':chr(65+i),'text':squash(text),'html':'<p>'+html.escape(squash(text))+'</p>'} for i,text in enumerate(options)]
    return markup,'<p>'+html.escape(task)+'</p>',choices


def reviewed_context_html(text):
    text=text.replace('\\n','\n')
    markup=html.escape(text)
    markup=re.sub(r'(?<!_)__([^_](?:.*?[^_])?)__(?!_)',r'<u>\1</u>',markup,flags=re.S)
    markup=re.sub(r'\*\*([^*]+)\*\*',r'<strong>\1</strong>',markup)
    markup=re.sub(r'\*([^*]+)\*',r'<em>\1</em>',markup)
    return ''.join('<p>'+p.replace('\n','<br />')+'</p>' for p in markup.split('\n\n') if p.strip())


def reviewed_native_sources(renderer,records):
    path=DATA/'decemberNativeSolutions.json'
    if not path.exists():return []
    solutions=json.loads(path.read_text(encoding='utf-8'));by_id={r['sourceId']:r for r in records};result=[]
    subprocess.run(['node',str(ROOT/'scripts/render-dsatuz-math.mjs')],cwd=ROOT,check=True)
    typeset=json.loads((CACHE/'typeset-math.json').read_text(encoding='utf-8'))
    literal={r['sourceId'] for r in json.loads((CACHE/'exact-source-matches.json').read_text(encoding='utf-8')) if r['sourceKeyAgrees']}
    for source_id,solution in solutions.items():
        if source_id in literal:continue
        record=by_id[source_id];answer=solution['answer'];mc=answer in list('ABCD')
        if record['answers'] and not solution.get('sourceCorrection'):
            source_key=record['answers'][0].replace('\u2212','-').replace(',','')
            agrees=answer in source_key
            if not agrees and not mc:
                try:
                    token=re.search(r'-?(?:\d+(?:/\d+)?(?:\.\d+)?|\.\d+)',source_key)[0]
                    tolerance=0.5*10**(-len(token.split('.')[-1]))+1e-10 if '.' in token else 1e-10
                    agrees=abs(float(Fraction(answer))-float(Fraction(token)))<=tolerance
                except (ValueError,ZeroDivisionError,TypeError):pass
            assert agrees,(source_id,answer,record['answers'])
        context=''
        if record['group'].startswith('june-'):
            task=typeset[source_id]['task'];visual=None
            context=reviewed_context_html(solution.get('context',''))
            choices=[{'key':chr(65+i),'text':text,'html':typeset[source_id]['choices'][i]} for i,text in enumerate(solution.get('choices',[]))]
            if solution.get('figurePixelParts'):
                figures=''
                for pixel_box in solution['figurePixelParts']:
                    original=Image.open(ROOT/record['parts'][0]['image']).convert('RGB')
                    figures+=image_html(renderer,original.crop(pixel_box),'Original source figure')
                context=figures+context
            for key,part in solution.get('choicePixelParts',{}).items():
                image_record=by_id[part.get('sourceId',source_id)]
                original=Image.open(ROOT/image_record['parts'][0]['image']).convert('RGB').crop(part['box'])
                # Remove only the screenshot's near-white selection fill; keep original ink.
                original.putdata([(255,255,255) if min(pixel)>230 else pixel for pixel in original.getdata()])
                choices[ord(key)-65]['html']=image_html(renderer,original,choices[ord(key)-65]['text'])
        elif record['section']=='reading-writing' and record['group'].startswith('november-'):
            context,task,choices=november_reading_content(renderer,record,solution);visual=None
        elif solution.get('task'):
            task=typeset[source_id]['task']
            choices=[{'key':chr(65+i),'text':text,'html':typeset[source_id]['choices'][i]} for i,text in enumerate(solution.get('choices',[]))]
            if solution.get('choiceVisualParts'):
                with pymupdf.open(SOURCES/record['filename']) as document:
                    for key,parts in solution['choiceVisualParts'].items():
                        choices[ord(key)-65]['html']=crop_parts(renderer,document,parts,choices[ord(key)-65]['text'])
            visual=None
            if solution.get('visualParts'):
                with pymupdf.open(SOURCES/record['filename']) as document:
                    visual=original_question_visual(renderer,crop_parts(renderer,document,solution['visualParts'],'Original source diagram'))
        else:
            task,choices=native_math_content(renderer,record)
            visual=original_question_visual(renderer,task)
            if record['section']=='reading-writing':visual,task=native_reading_context(renderer,record)
        if solution.get('choiceTexts'):
            choices=[{'key':chr(65+i),'text':text,'html':typeset[source_id]['choices'][i]} for i,text in enumerate(solution['choiceTexts'])]
        if mc:assert [c['key'] for c in choices]==list('ABCD'),source_id
        q=dict(id=source_id,moduleId='math1' if record['section']=='math' else 'rw1',number=1,section=record['section'],
            kind='multiple-choice' if mc else 'student-response',correctAnswer=answer,prompt=solution.get('task',record['text']),choices=choices if mc else [],
            domain=solution['domain'],skill=solution['skill'],difficulty=solution['difficulty'],asset='',assetWidth=0,assetHeight=0,
            explanation=solution['explanation'],sourceQuestionId='dsatuz-'+source_id,
            sourceContent={'context':context,'task':task if solution.get('task') or record['section']=='reading-writing' else '','explanation':'<p>'+html.escape(solution['explanation'])+'</p>'})
        if visual:q['visual']=visual
        if not mc:q['acceptedAnswers']=solution.get('acceptedAnswers',[answer])
        if solution.get('sourceFamily'):q['sourceFamily']=solution['sourceFamily']
        if solution.get('sourceCorrection'):q['sourceCorrected']=True
        result.append(q)
    return result


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--allocate',action='store_true',help='Freeze this unpublished collection after source verification.')
    args=parser.parse_args()
    renderer=SourceHTML()
    records=json.loads((CACHE/'segments.json').read_text(encoding='utf-8'))
    questions=original_official_questions(renderer)
    questions.extend(reviewed_hard_math(renderer,records))
    questions.extend(reviewed_grammar(renderer,records))
    questions.extend(reviewed_reading(renderer,records))
    questions.extend(reviewed_native_sources(renderer,records))
    apply_reviewed_transcriptions(questions, DATA)
    (CACHE/'verified-questions.json').write_text(json.dumps(questions,ensure_ascii=False),encoding='utf-8')
    print('Prepared',len(questions),'verified source questions.',flush=True)
    if args.allocate:
        import runpy
        runpy.run_path(str(ROOT/'scripts/allocate-dsatuz-december.py'),run_name='__main__')
        runpy.run_path(str(ROOT/'scripts/audit-dsatuz-release.py'),run_name='__main__')
