"""Refresh presentation of published SAT sources without reallocating any paper.

All work is local. Answer keys, worked explanations, stable IDs and module order
are preserved. Only original graph/diagram pixels remain as raster assets.
"""
from __future__ import annotations
from collections import defaultdict,Counter
from pathlib import Path
import argparse,html,importlib.util,json,re,sys,unicodedata,subprocess
import pymupdf
from bs4 import BeautifulSoup
from lib.sat_pdf_text import transcribe,clean
from lib.dsatuz_presentation import apply_reviewed_transcriptions
ROOT=Path(__file__).resolve().parents[1];CACHE=ROOT/'tmp/sat-dsatuz';DATA=ROOT/'src/data/sat'
spec=importlib.util.spec_from_file_location('source_builder',ROOT/'scripts/build-dsatuz-december.py');builder=importlib.util.module_from_spec(spec);spec.loader.exec_module(builder)


def source_regions(record,document):
    """Use source line identity; tall roots/fractions may overlap adjacent lines."""
    stem=[];choices=defaultdict(list);current=None
    for part in record['parts']:
        left,top,right,bottom=part['box'];page=document[part['page']-1]
        chunks=[];lines=[];label_box=None
        def save():
            nonlocal lines
            if not lines:return
            box=[left,top if current is None else min(line['box'][1] for line in lines)-2,right,max(line['box'][3] for line in lines)+2]
            (choices[current] if current else stem).append([part['page'],box,[line['box'] for line in lines]])
            lines=[]
        for line in part['lines']:
            match=re.match(r'^([A-D])[).](?:\s|$)',line['text']) if not record['group'].startswith('march-') else re.fullmatch(r'([A-D])',line['text'])
            if match and line['box'][0]<left+48:
                save();current=match[1]
            if line['text'].startswith('Student-Produced Response:'):break
            if not line['text'].startswith('Note: Figure not drawn'):lines.append(line)
        save()
        if not part['lines'] and not current:stem.append([part['page'],[left,top,right,bottom],[]])
    return stem,dict(choices)


def figure_regions(page,box):
    clip=pymupdf.Rect(box);regions=[]
    for drawing in page.get_drawings():
        rect=drawing['rect']
        if not clip.contains(rect) or rect.width>clip.width*.95 and rect.height<3:continue
        fill=drawing.get('fill');stroke=drawing.get('color')
        if fill and min(fill)>.72 and (not stroke or min(stroke)>.72):continue
        if drawing['type']=='f' and rect.width>clip.width*.9:continue
        if rect.width<1 and rect.height<1:continue
        regions.append(pymupdf.Rect(rect)+(-1,-1,1,1))
    # Join connected drawing strokes (axes, grids and geometric outlines).
    changed=True
    while changed:
        changed=False
        for i,rect in enumerate(regions):
            expanded=rect+(-5,-5,5,5)
            j=next((j for j in range(i+1,len(regions)) if expanded.intersects(regions[j])),None)
            if j is not None:regions[i]|=regions.pop(j);changed=True;break
    regions=[r for r in regions if r.width>35 and r.height>18]
    for image in page.get_image_info():
        transform=image['transform'];r=pymupdf.Rect(image['bbox'])
        if abs(transform[1])>.01 or abs(transform[2])>.01:continue # diagonal watermark
        if r.width>35 and r.height>25 and clip.contains(r):regions.append(r)
    prose=[]
    for block in page.get_text('dict')['blocks']:
        for line in block.get('lines',[]):
            if abs(line['dir'][1])>.01:continue
            text=''.join(s['text'] for s in line['spans'])
            if len(re.findall('[a-z]{3,}',text))>=4 and pymupdf.Rect(line['bbox']).intersects(clip):prose.append(pymupdf.Rect(line['bbox']))
    result=[]
    for region in regions:
        r=region+(-24,-18,24,18);r &= clip
        below=[line.y0 for line in prose if line.y0>region.y1]
        above=[line.y1 for line in prose if line.y1<region.y0]
        if below:r.y1=min(r.y1,min(below)-3)
        if above:r.y0=max(r.y0,max(above)+3)
        if not any(existing.contains(r) for existing in result):result=[e for e in result if not r.contains(e)]+[r]
    return result


def plain(markup):return BeautifulSoup(markup,'html.parser').get_text(' ',strip=True)

def rewrite_math(question,record,document,renderer,report):
    stems,regions=source_regions(record,document);html_parts=[];figures=[]
    for number,box,allowed in stems:
        if box[3]<=box[1]:continue
        page=document[number-1];figs=figure_regions(page,box)
        # Remove the printed question number, never a mathematical numerator.
        omit=[]
        if record['group'].startswith('november-'):
            first=next((w for w in page.get_text('words') if box[0]<=w[0]<box[0]+20 and box[1]<=w[1]<box[1]+15 and re.fullmatch(r'\d+\.',w[4])),None)
            if first:omit.append(list(first[:4]))
        html_parts.append(transcribe(page,box,[list(r) for r in figs]+omit,allowed))
        figures.extend([number,list(r)] for r in figs)
    question['sourceContent']['task']=''.join(html_parts)
    question.pop('visual',None)
    question['sourceContent']['context']=builder.crop_parts(renderer,document,figures,'Original source graph or diagram') if figures else ''
    if figures and 'Note: Figure not drawn to scale.' in record['text']:
        question['sourceContent']['context']+='<p>Note: Figure not drawn to scale.</p>'
    if figures:report['figures'][question['sourceQuestionId']]=figures
    for choice in question['choices']:
        if '<img' not in choice.get('html',''):continue
        clips=regions.get(choice['key'],[])
        if any(figure_regions(document[n-1],box) for n,box,allowed in clips):
            report['figureChoices'].append([question['sourceQuestionId'],choice['key']]);continue
        markup_parts=[]
        for n,box,allowed in clips:
            label_boxes=[list(w[:4]) for w in document[n-1].get_text('words') if re.fullmatch(r'[A-D][).]',w[4]) and box[0]<=w[0]<box[0]+48 and box[1]<=w[1]<box[3]]
            markup_parts.append(transcribe(document[n-1],box,label_boxes,allowed))
        markup=''.join(markup_parts)
        assert markup,(record['sourceId'],choice['key'])
        choice['html']=markup;choice['text']=plain(markup)
    question['prompt']=plain(question['sourceContent']['task'])


def reading_html(context):
    context=clean(context).replace('_____blank','______')
    context=re.sub(r'_{3,}','______',context)
    lines=[line.strip() for line in context.splitlines() if line.strip()]
    if 'following notes:' in context:
        index=next(i for i,line in enumerate(lines) if 'following notes:' in line)
        intro=' '.join(lines[:index+1]);notes=[];note=[]
        for line in lines[index+1:]:
            note.append(re.sub(r'^[•-]\s*','',line))
            if re.search(r'[.!?][”"\']?$',line):notes.append(' '.join(note));note=[]
        if note:notes.append(' '.join(note))
        return '<p>'+html.escape(intro)+'</p><ul>'+''.join('<li>'+html.escape(n)+'</li>' for n in notes)+'</ul>'
    markup=html.escape(re.sub(r'\s+',' ',context).strip())
    markup=re.sub(r'\b(Text [12])\b',r'</p><p><strong>\1</strong></p><p>',markup)
    return ('<p>'+markup+'</p>').replace('<p></p>','')


def rewrite_reading(question,record,document,renderer,report):
    full=clean(record['text'])
    marker=builder.READING_TASK.search(full);assert marker,record['sourceId']
    first=re.search(r'(?m)^A\s*\n',full[marker.start():]);assert first,record['sourceId']
    end=marker.start()+first.start()
    context=full[:marker.start()].strip();task=re.sub(r'\s+',' ',full[marker.start():end]).strip()
    context_html=reading_html(context)
    # A graph/table has axis labels or numeric rows before its explanatory prose.
    first_prose=next((line for line in context.splitlines() if len(re.findall(r'\b[a-z]{3,}\b',line))>=4),None)
    prefix=context[:context.index(first_prose)].strip() if first_prose else ''
    figures=[]
    if prefix and len(re.findall(r'\d',prefix))>=3 and not prefix.startswith('Text 1'):
        stop=clean(first_prose)
        for p in record['parts']:
            found=next((l for l in p['lines'] if clean(l['text'])==stop),None)
            box=list(p['box']);box[3]=found['box'][1]-3 if found else box[3]
            if box[3]>box[1]:figures.append([p['page'],box])
            if found:break
        context_html=builder.crop_parts(renderer,document,figures,'Original source graph or table')+reading_html(context[context.index(first_prose):])
        report['figures'][question['sourceQuestionId']]=figures
    options=re.split(r'(?m)^[A-D]\s*\n',full[end:])[1:]
    assert len(options)==4,(record['sourceId'],len(options))
    for choice,text in zip(question['choices'],options):
        text=re.sub(r'\s+',' ',text).strip();choice['text']=text;choice['html']='<p>'+html.escape(text)+'</p>'
    question.pop('visual',None);question['sourceContent']['context']=context_html
    question['sourceContent']['task']='<p>'+html.escape(task)+'</p>';question['prompt']=re.sub(r'\s+',' ',context)+'\n\n'+task


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--sample',action='store_true');args=parser.parse_args()
    questions=json.loads((DATA/'december2026Questions.json').read_text(encoding='utf-8'))
    original=json.loads(json.dumps(questions));records={r['sourceId']:r for r in json.loads((CACHE/'segments.json').read_text(encoding='utf-8'))}
    solutions=json.loads((DATA/'decemberNativeSolutions.json').read_text(encoding='utf-8'))
    renderer=builder.SourceHTML();report={'figures':{},'figureChoices':[],'updated':[]};docs={}
    for q in questions:
        key=q['sourceQuestionId'];source=key.removeprefix('dsatuz-');record=records.get(source)
        if not record or source.startswith('hard-grammar'):continue
        eligible=(source.startswith('hard-math-') or (source.startswith('november-') and q['section']=='math' and not solutions.get(source,{}).get('task')) or (source.startswith('march-') and q['section']=='reading-writing'))
        if not eligible:continue
        if args.sample and source not in ['hard-math-1','hard-math-27','hard-math-101','hard-math-137','november-1-2-1-baseline-14','march-intl-1','march-intl-11','march-intl-27']:continue
        if record['filename'] not in docs:docs[record['filename']]=pymupdf.open(builder.SOURCES/record['filename'])
        doc=docs[record['filename']]
        if q['section']=='math':rewrite_math(q,record,doc,renderer,report)
        else:rewrite_reading(q,record,doc,renderer,report)
        report['updated'].append(key)
        if len(report['updated'])%100==0:print('Transcribed',len(report['updated']),flush=True)
    # Immutable identity, grading, allocation and solution data must survive this refresh.
    for old,new in zip(original,questions):
        for field in ['id','moduleId','number','sourceQuestionId','sourceFamily','correctAnswer','acceptedAnswers','kind','section','explanation','domain','skill','difficulty']:
            assert old.get(field)==new.get(field),(old['sourceQuestionId'],field)
        assert [c['key'] for c in old['choices']]==[c['key'] for c in new['choices']]
    (CACHE/'presentation-repair-report.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    if not args.sample:
        subprocess.run(['node',str(ROOT/'scripts/render-dsatuz-math.mjs')],cwd=ROOT,check=True)
        apply_reviewed_transcriptions(questions,DATA)
    target=CACHE/'presentation-sample.json' if args.sample else DATA/'december2026Questions.json'
    target.write_text(json.dumps(questions,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    print('Transcribed',len(report['updated']),'source questions; preserved',len(report['figures']),'original figure regions.',flush=True)
    for doc in docs.values():doc.close()
if __name__=='__main__':main()
