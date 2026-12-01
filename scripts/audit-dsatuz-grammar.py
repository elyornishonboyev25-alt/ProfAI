"""Compare the original grammar scans/keys with existing reviewed source questions.

No model calls. Pixel rows locate the four original answer boxes, OCR only indexes
their text, and complete choice permutations must agree with the supplied key.
"""
from collections import Counter,defaultdict
from itertools import permutations
import difflib
import json
from pathlib import Path
import re
import sys
import unicodedata

from PIL import Image
from lib.dsatuz_inventory import ocr_words
from lib.sat_questionbank import plain,unified

ROOT=Path(__file__).resolve().parents[1]
CACHE=ROOT/'tmp/sat-dsatuz'


def norm(text):
    return re.sub(r'\s+','',unicodedata.normalize('NFKC',text).lower().replace('’',"'").replace('“','"').replace('”','"').replace('—','-'))


def token(text):
    return re.findall('[a-z]{3,}',unicodedata.normalize('NFKC',text).lower())


def prepare_candidates():
    corpus={}
    for q in json.loads((CACHE/'existing-catalog.json').read_text(encoding='utf-8')):
        if q['section']=='reading-writing' and q['skill'] in ['Boundaries','Form, Structure, and Sense']:
            corpus[q.get('sourceQuestionId') or q['id']]=q
    index={r['questionId']:r for r in json.loads((CACHE/'official-index-1.json').read_text(encoding='utf-8'))}
    for path in (CACHE/'official').glob('*.json'):
        meta=index.get(path.stem)
        if not meta or meta['primary_class_cd']!='SEC':continue
        raw=unified(json.loads(path.read_text(encoding='utf-8')),path.stem)
        corpus[path.stem]={'sourceQuestionId':path.stem,'section':'reading-writing',
          'prompt':plain(raw.get('stimulus','')+'\n\n'+raw['stem']),
          'correctAnswer':raw['correct_answer'][0],
          'choices':[{'key':chr(65+i),'text':plain(o['content']),'html':o['content']} for i,o in enumerate(raw['answerOptions'])],
          'domain':'Standard English Conventions','skill':meta['skill_desc'],'difficulty':{'E':'Foundation','M':'Medium','H':'Advanced'}[meta['difficulty']],
          'explanation':plain(raw['rationale']),'sourceContent':{'context':raw.get('stimulus',''),'task':raw['stem'],'explanation':raw['rationale']}}
    return list(corpus.values())


if __name__=='__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    corpus=prepare_candidates()
    inverted=defaultdict(set)
    for n,q in enumerate(corpus):
        q['_tokens']=Counter(token(q['prompt']))
        for word in q['_tokens']:inverted[word].add(n)
    records=[r for r in json.loads((CACHE/'segments.json').read_text(encoding='utf-8')) if r['group']=='hard-grammar']
    result=[]
    for record in records:
        path=CACHE/'hard-grammar'/f'{record["sourceNumber"]:03}.png'
        image=Image.open(path).convert('L');w,h=image.size
        words=ocr_words(path.with_suffix('.tsv'))
        passage=' '.join(t['text'] for t in words if t['box'][0]<w*.49 and t['box'][1]<h*.96)
        query=Counter(token(passage));hits=Counter()
        for word in sorted((word for word in query if inverted[word]),key=lambda word:len(inverted[word]))[:18]:
            if len(inverted[word])<100:
                for n in inverted[word]:hits[n]+=1
        ranked=[]
        for n,_ in hits.most_common(8):
            q=corpus[n];overlap=sum((query&q['_tokens']).values());score=overlap/max(1,sum(query.values()))
            ranked.append((score,n))
        ranked.sort(reverse=True)
        if not ranked:
            result.append({'sourceId':record['sourceId'],'status':'unmatched'});continue
        score,n=ranked[0];q=corpus[n]
        left,right=int(w*.56),int(w*.97);raw=image.crop((left,0,right,h)).tobytes();cw=right-left;groups=[]
        for y in range(h):
            if sum(v<190 for v in raw[y*cw:(y+1)*cw])>cw*.72:
                if not groups or y>groups[-1][-1]+3:groups.append([y])
                else:groups[-1].append(y)
        assert len(groups)==8,(record['sourceId'],groups)
        bounds=[];choice_text=[]
        for i in range(4):
            top,bottom=groups[2*i][-1]+2,groups[2*i+1][0]-1
            bounds.append([int(w*.543),top,int(w*.985),bottom])
            selected=[t for t in words if t['box'][0]>=w*.54 and top<=sum(t['box'][1::2])/2<bottom]
            lines=[]
            for word in sorted(selected,key=lambda t:(sum(t['box'][1::2])/2,t['box'][0])):
                center=sum(word['box'][1::2])/2
                if not lines or abs(center-lines[-1][0])>10:lines.append((center,[word]))
                else:lines[-1][1].append(word)
            choice_text.append(' '.join(t['text'] for _,line in lines for t in sorted(line,key=lambda t:t['box'][0])))
        mappings=[]
        for permutation in permutations(range(4)):
            sims=[difflib.SequenceMatcher(None,norm(q['choices'][permutation[i]]['text']),norm(choice_text[i])).ratio() for i in range(4)]
            mappings.append((sum(sims),permutation,sims))
        mappings.sort(reverse=True)
        _,mapping,sims=mappings[0]
        mapped_key=next((chr(65+i) for i,p in enumerate(mapping) if q['choices'][p]['key']==q['correctAnswer']),None)
        row={'sourceId':record['sourceId'],'sourceNumber':record['sourceNumber'],'candidateId':q.get('sourceQuestionId'),
             'passageCoverage':round(score,4),'sourceAnswer':record['answers'][0], 'mappedAnswer':mapped_key,
             'mapping':list(mapping),'choiceSimilarities':[round(s,4) for s in sims],'choiceText':choice_text,
             'choiceBounds':bounds,'candidate':{k:v for k,v in q.items() if not k.startswith('_')},
             'status':'key-agrees' if mapped_key==record['answers'][0] and score>.91 and min(sims)>.68 else 'review'}
        result.append(row)
        if len(result)%25==0:print('Grammar comparisons',len(result),'/',len(records),flush=True)
    (CACHE/'grammar-audit.json').write_text(json.dumps(result,ensure_ascii=False),encoding='utf-8')
    print('STATUSES',dict(Counter(r['status'] for r in result)),flush=True)
    for r in result:
        if r['status']!='key-agrees':print(r['sourceId'],r.get('passageCoverage'),r.get('choiceSimilarities'),r.get('sourceAnswer'),r.get('mappedAnswer'),r.get('choiceText'),flush=True)
