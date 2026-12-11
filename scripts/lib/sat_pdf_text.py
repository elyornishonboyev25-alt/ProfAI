"""Transcribe searchable SAT PDF prose and mathematical notation to HTML/MathML.

PDF geometry is used to identify fractions and scripts, never as a displayed
screenshot. Original diagram crops are handled separately by the source importer.
"""
from collections import Counter
from dataclasses import dataclass
import html,re,unicodedata
import pymupdf

MATH_NS='http://www.w3.org/1998/Math/MathML'
def clean(text):
    return unicodedata.normalize('NFKC',text).replace('\u00ad','').replace('\ufeff','')

@dataclass
class Glyph:
    text:str
    box:pymupdf.Rect
    base:float
    size:float
    font:str=''
    markup:str=''
    math:bool=False


def tokens(page,box,allowed_lines=None):
    clip=pymupdf.Rect(box);out=[]
    permitted={tuple(round(v,1) for v in b) for b in allowed_lines} if allowed_lines is not None else None
    for block in page.get_text('rawdict')['blocks']:
        for line in block.get('lines',[]):
            if abs(line['dir'][1])>.01:continue
            if permitted is not None and tuple(round(v,1) for v in line['bbox']) not in permitted:continue
            for span in line['spans']:
                if span['size']>30:continue
                for char in span['chars']:
                    rect=pymupdf.Rect(char['bbox']);center=(rect.tl+rect.br)/2
                    if clip.contains(center):out.append(Glyph(clean(char['c']),rect,char['origin'][1],span['size'],span['font']))
    return out


def row_math(nodes):
    nodes=sorted(nodes,key=lambda n:n.box.x0)
    if not nodes:return '<mrow></mrow>'
    size=max(n.size for n in nodes)
    common=Counter(round(n.base,1) for n in nodes if (n.text.strip() or n.markup) and n.size>=size*.88).most_common(1)[0][0]
    result=[];i=0
    while i<len(nodes):
        n=nodes[i];i+=1
        if n.markup:markup=n.markup
        elif not n.text.strip():continue
        else:
            text=html.escape(n.text)
            tag='mi' if re.fullmatch(r'[A-Za-z\u03b1-\u03c9\u0391-\u03a9]',n.text) else 'mn' if n.text.isdigit() or n.text=='.' else 'mo'
            markup=f'<{tag}>{text}</{tag}>'
        scripts=[]
        while i<len(nodes) and nodes[i].size<size*.88 and nodes[i].base<common-size*.17 and nodes[i].box.x0>=n.box.x0:
            scripts.append(nodes[i]);i+=1
        if scripts:markup='<msup>'+markup+row_math(scripts)+'</msup>'
        result.append(markup)
    return '<mrow>'+''.join(result)+'</mrow>'


def fractions(page,nodes,clip):
    bars=[]
    for drawing in page.get_drawings():
        r=drawing['rect']
        if r.height<1.6 and 2<r.width<220 and pymupdf.Rect(clip).contains(r):
            if drawing.get('fill') and min(drawing['fill'])>.65:continue
            bars.append(r)
    for bar in sorted(bars,key=lambda r:r.width):
        selected=[n for n in nodes if n.math and n.text.strip() and bar.x0-4<=(n.box.x0+n.box.x1)/2<=bar.x1+4]
        above=[n for n in selected if n.box.y1<=bar.y0+2 and -2<=bar.y0-n.box.y1<9]
        below=[n for n in selected if n.box.y0>=bar.y1-2 and -2<=n.box.y0-bar.y1<9]
        if not above or not below:continue
        topbase=max(n.base for n in above);bottomtop=min(n.box.y0 for n in below)
        above=[n for n in above if abs(n.base-topbase)<3]
        below=[n for n in below if abs(n.box.y0-bottomtop)<3]
        if any(re.search('[A-Za-z]{4}',n.text) for n in above+below):continue
        involved=above+below
        rect=pymupdf.Rect(bar)
        for n in involved:rect|=n.box
        size=max(n.size for n in involved)*1.08
        node=Glyph('',rect,bar.y0+size*.25,size,markup='<mfrac>'+row_math(above)+row_math(below)+'</mfrac>',math=True)
        nodes=[n for n in nodes if n not in involved]+[node]
    return nodes


def scripts(nodes):
    changed=True
    while changed:
        changed=False
        for script in sorted(nodes,key=lambda n:n.box.x0):
            if not script.math or not script.text.strip() or script.markup:continue
            candidates=[base for base in nodes if base.math and base is not script and (base.text.strip() or base.markup)
                        and script.size<base.size*.88 and base.box.x1-1<=script.box.x0<=base.box.x1+3
                        and 2<base.base-script.base<base.size]
            if not candidates:continue
            base=min(candidates,key=lambda n:abs(n.box.x1-script.box.x0))
            group=[n for n in nodes if n.math and not n.markup and abs(n.base-script.base)<1 and n.size<=script.size+1
                   and n.box.x0>=script.box.x0-1 and n.box.x1<=script.box.x0+base.size*2]
            group.sort(key=lambda n:n.box.x0)
            contiguous=[];edge=script.box.x0
            for n in group:
                if n.box.x0>edge+3:break
                contiguous.append(n);edge=n.box.x1
            if not contiguous:continue
            rect=pymupdf.Rect(base.box)
            for n in contiguous:rect|=n.box
            node=Glyph(base.text,rect,base.base,base.size,base.font,'<msup>'+row_math([base])+row_math(contiguous)+'</msup>',True)
            nodes=[n for n in nodes if n not in contiguous and n is not base]+[node];changed=True;break
    return nodes


def radicals(page,nodes,clip):
    for root in list(nodes):
        if root.text!='\u221a' or root.markup:continue
        right=sorted([n for n in nodes if n.math and n is not root and n.box.x0>=root.box.x1-2
                      and abs(n.base-root.base)<root.size*1.1 and n.box.x0-root.box.x1<180],key=lambda n:n.box.x0)
        if not right:continue
        # An actual vinculum determines the radicand where present.
        bars=[d['rect'] for d in page.get_drawings() if d['rect'].height<1.6 and d['rect'].width>2
              and abs(d['rect'].y0-root.box.y0)<6 and abs(d['rect'].x0-root.box.x1)<6]
        selected=[]
        if bars:
            bar=max(bars,key=lambda b:b.width)
            selected=[n for n in right if n.box.x0<bar.x1+1]
        elif right[0].text=='(':
            depth=0
            for n in right:
                selected.append(n)
                if n.text=='(':depth+=1
                if n.text==')':
                    depth-=1
                    if depth==0:break
        else:
            selected=[right[0]]
            if right[0].text.isdigit():
                edge=right[0].box.x1
                for n in right[1:]:
                    if not n.text.isdigit() or n.box.x0>edge+2:break
                    selected.append(n);edge=n.box.x1
        if not selected:continue
        rect=pymupdf.Rect(root.box)
        for n in selected:rect|=n.box
        baseline=max(n.base for n in selected)
        index=next((n for n in nodes if n.math and n is not root and n not in selected and n.text.strip()
                    and n.box.x1<=root.box.x1 and root.box.x0-n.box.x1<4 and n.size<root.size*.85 and n.base<baseline-2),None)
        markup=('<mroot>'+row_math(selected)+row_math([index])+'</mroot>') if index else '<msqrt>'+row_math(selected)+'</msqrt>'
        node=Glyph('',rect,baseline,max(n.size for n in selected),markup=markup,math=True)
        nodes=[n for n in nodes if n is not root and n not in selected and n is not index]+[node]
    return nodes


def transcribe(page,box,exclude=(),allowed_lines=None):
    nodes=tokens(page,box,allowed_lines)
    nodes=[n for n in nodes if not any(pymupdf.Rect(b).contains((n.box.tl+n.box.br)/2) for b in exclude)]
    if not nodes:return ''
    # The ordinary text font is identified from actual multiword source spans.
    fonts=Counter()
    for b in page.get_text('dict',clip=pymupdf.Rect(box))['blocks']:
        for l in b.get('lines',[]):
            if abs(l['dir'][1])>.01:continue
            for s in l['spans']:
                if len(re.findall(r'[A-Za-z]{3,}',s['text']))>=3:fonts[s['font']]+=len(s['text'])
    prose=fonts.most_common(1)[0][0] if fonts else ''
    size=Counter(round(n.size,1) for n in nodes if n.text.strip()).most_common(1)[0][0]
    for n in nodes:
        n.math=n.font not in fonts and (not prose or bool(re.search(r'CM(?:MI|R|SY|EX)|Math|Italic',n.font)) or (bool(prose) and n.font!=prose and 'Bold' not in n.font))
    nodes=scripts(nodes)
    nodes=fractions(page,nodes,box)
    nodes=scripts(nodes)
    nodes=radicals(page,nodes,box)
    anchors=sorted([n for n in nodes if (n.text.strip() or n.markup) and (not n.math or n.size>=size*.88)],key=lambda n:n.base)
    baselines=[]
    for n in anchors:
        if not baselines or abs(n.base-baselines[-1])>size*.27:baselines.append(n.base)
    rows=[[] for _ in baselines]
    for n in nodes:
        if not baselines:continue
        index=min(range(len(baselines)),key=lambda i:abs(n.base-baselines[i]))
        rows[index].append(n)
    output=[];paragraph=[]
    def flush():
        nonlocal paragraph
        if paragraph:
            joined=' '.join(paragraph)
            joined=re.sub(r'(?<=[a-z])-\s+(?=[a-z])','',joined)
            output.append('<p>'+joined+'</p>');paragraph=[]
    previous=None
    for baseline,row in zip(baselines,rows):
        if not row:continue
        row=sorted(row,key=lambda n:n.box.x0)
        nonspace=[n for n in row if n.text.strip() or n.markup]
        if not nonspace:continue
        ismath=all(n.math or n.markup or re.fullmatch(r'[\d\W]',n.text) for n in nonspace)
        if ismath:
            flush();output.append('<math xmlns="'+MATH_NS+'" display="block">'+row_math(row)+'</math>')
        else:
            if previous is not None and baseline-previous>size*2.2:flush()
            parts=[];run=[]
            def endmath():
                nonlocal run
                if run:
                    if any(n.text.strip() or n.markup for n in run):parts.append('<math xmlns="'+MATH_NS+'" display="inline">'+row_math(run)+'</math>')
                    run=[]
            for n in row:
                if n.math or n.markup:run.append(n)
                else:endmath();parts.append(html.escape(n.text))
            endmath();paragraph.append(''.join(parts).strip())
        previous=baseline
    flush()
    return ''.join(output)
