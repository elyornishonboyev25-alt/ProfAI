"""Reviewed text corrections for the published December SAT collection."""
import html,json,re
from pathlib import Path
from bs4 import BeautifulSoup


def note_lists(markup):
    soup=BeautifulSoup(markup,'html.parser')
    for paragraph in list(soup.find_all('p')):
        parts=re.split(r'<br\s*/?>|\n',paragraph.decode_contents())
        if sum(bool(re.match(r'\s*[-•]\s+',part)) for part in parts)<2:continue
        replacement=[];items=[]
        for part in parts:
            match=re.match(r'\s*[-•]\s+(.*)',part,flags=re.S)
            if match:items.append(match[1])
            elif items:items[-1]+=' '+part
            elif part.strip():replacement.append('<p>'+part+'</p>')
        replacement.append('<ul>'+''.join('<li>'+item+'</li>' for item in items)+'</ul>')
        fragment=BeautifulSoup(''.join(replacement),'html.parser')
        for node in list(fragment.contents):paragraph.insert_before(node)
        paragraph.decompose()
    return str(soup)


def paragraph(text):
    markup=html.escape(text)
    markup=re.sub(r'\*([^*]+)\*',r'<em>\1</em>',markup)
    return '<p>'+markup.replace('C12H26','C<sub>12</sub>H<sub>26</sub>')+'</p>'


def apply_reviewed_transcriptions(questions,data):
    path=Path(data)/'decemberTextTranscriptions.json'
    if not path.exists():return
    corrections=json.loads(path.read_text(encoding='utf-8'))
    typeset_path=Path(data).resolve().parents[2]/'tmp/sat-dsatuz/typeset-math.json'
    typeset=json.loads(typeset_path.read_text(encoding='utf-8')) if typeset_path.exists() else {}
    for question in questions:
        fix=corrections.get(question['sourceQuestionId'],{})
        if 'context' in fix:
            question['sourceContent']['context']=paragraph(fix['context'])
            question.pop('visual',None)
            task=BeautifulSoup(question['sourceContent']['task'],'html.parser').get_text(' ',strip=True)
            question['prompt']=fix['context']+'\n\n'+task
        for table in fix.get('contextTables',[]):
            markup='<table><caption>'+html.escape(table['caption'])+'</caption><thead><tr>'+''.join('<th scope="col">'+html.escape(header)+'</th>' for header in table['headers'])+'</tr></thead><tbody>'
            for row in table['rows']:
                markup+='<tr>'+''.join('<td>'+('<em>'+html.escape(str(value))+'</em>' if index in table.get('italicColumns',[]) else html.escape(str(value)))+'</td>' for index,value in enumerate(row))+'</tr>'
            question['sourceContent']['context']+=markup+'</tbody></table>'
        if 'choices' in fix:
            assert len(question['choices'])==len(fix['choices'])
            for choice,text in zip(question['choices'],fix['choices']):
                choice['text']=text;choice['html']=paragraph(text)
        if fix.get('taskRichText') or fix.get('choicesRichText'):
            rendered=typeset.get('presentation:'+question['sourceQuestionId'])
            assert rendered,('Typeset reviewed notation first with node scripts/render-dsatuz-math.mjs',question['sourceQuestionId'])
            if fix.get('taskRichText'):
                question['sourceContent']['task']=rendered['task'];question['prompt']=fix['taskRichText']
            if fix.get('choicesRichText'):
                assert len(question['choices'])==len(fix['choicesRichText'])
                for i,(choice,text) in enumerate(zip(question['choices'],fix['choicesRichText'])):
                    choice['text']=text;choice['html']=rendered['choices'][i]
        if fix.get('choiceTables'):
            for choice,table in zip(question['choices'],fix['choiceTables']):
                choice['html']='<table><thead><tr>'+''.join('<th scope="col"><em>'+html.escape(header)+'</em></th>' for header in table['headers'])+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+html.escape(str(value))+'</td>' for value in row)+'</tr>' for row in table['rows'])+'</tbody></table>'
        if question['sourceQuestionId'].startswith('dsatuz-march-'):
            spellings={'efect':'effect','efects':'effects','efectively':'effectively','diferent':'different','diference':'difference','diferences':'differences','ofered':'offered','ofers':'offers','afect':'affect','afects':'affects','afected':'affected','ofcial':'official','ofcially':'officially','difcult':'difficult','dificult':'difficult','fiooded':'flooded','infiuences':'influences'}
            def proofread(text):
                text=re.sub(r'\bC\s+pek\b','Čapek',text).replace('Smal Rain','Small Rain').replace('die-of ','die-off ')
                return re.sub(r'\b(?:'+'|'.join(spellings)+r')\b',lambda match:spellings[match[0]],text)
            question['prompt']=proofread(question['prompt'])
            for field in ['context','task']:question['sourceContent'][field]=proofread(question['sourceContent'][field])
            for choice in question['choices']:
                choice['text']=proofread(choice['text']);choice['html']=proofread(choice['html'])
        if 'underline' in fix:
            context=question['sourceContent']['context']
            target=html.escape(fix['underline'])
            assert target in context,(question['sourceQuestionId'],'Missing underlined text',target)
            if '<u>'+target+'</u>' not in context:question['sourceContent']['context']=context.replace(target,'<u>'+target+'</u>',1)
        if 'explanation' in fix:
            question['explanation']=fix['explanation'];question['sourceContent']['explanation']=paragraph(fix['explanation'])
        # Keep the existing SATVisual zoom for source graphs after removing prose
        # screenshots. The diagram pixels themselves are never regenerated.
        source=BeautifulSoup(question['sourceContent']['context'],'html.parser')
        originals=source.find_all('img',alt=re.compile(r'^Original source graph or (?:diagram|table)$'))
        if len(originals)==1:
            image=originals[0]
            question['visual']={'asset':image['src'],'alt':image.get('alt','Original source graph')}
            image.decompose();question['sourceContent']['context']=str(source)
        question['sourceContent']['context']=note_lists(question['sourceContent']['context'])
        if question['skill']=='Rhetorical Synthesis' and '<ul' not in question['sourceContent']['context']:
            text=BeautifulSoup(question['sourceContent']['context'],'html.parser').get_text(' ',strip=True)
            intro=''
            if 'following notes:' in text:
                intro,text=text.split('following notes:',1);intro+='following notes:'
            if '•' in text:items=[part.strip() for part in text.split('•') if part.strip()]
            elif text.startswith('. '):items=[part.strip() for part in re.split(r'(?:^|\s)\.\s+',text) if part.strip()]
            else:items=[part.strip() for part in re.split(r'(?<=[.!?])\s+(?=[A-Z“])',text) if part.strip()]
            question['sourceContent']['context']=(paragraph(intro) if intro else '')+'<ul>'+''.join('<li>'+html.escape(item)+'</li>' for item in items)+'</ul>'
