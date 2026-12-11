"""Find literal source matches. Similarity scores never authorize publication."""
import html,json,re,sys,unicodedata
from collections import Counter
from pathlib import Path
from lib.sat_questionbank import plain,unified
sys.stdout.reconfigure(encoding='utf-8')
ROOT=Path(__file__).resolve().parents[1];CACHE=ROOT/'tmp/sat-dsatuz'
def norm(s):
 s=unicodedata.normalize('NFKC',html.unescape(s)).lower()
 # Documented PDF font extraction faults; never change numeric parameters.
 s=re.sub(r'\bblank\b','',s)
 for bad,good in [('efect','effect'),('afect','affect'),('difer','differ'),('infi uenc','influenc'),('infiuenc','influenc')]:s=s.replace(bad,good)
 return re.sub(r'[^\w]+','',s).replace('_','')
records=json.loads((CACHE/'segments.json').read_text(encoding='utf-8'))
matches={r['sourceId']:r['matches'] for r in json.loads((CACHE/'match-candidates.json').read_text(encoding='utf-8'))}
found=[];content_matches=[]
for r in records:
 if r['section']!='reading-writing' or r['group'] in ['hard-grammar','june-rw']:continue
 chunks=re.split(r'(?m)^([A-D])(?:[.)]\s*|\s*\n)',r['text'])
 if len(chunks)!=9:continue
 stem=norm(chunks[0]);choices=[norm(chunks[i+1]) for i in [1,3,5,7]]
 for candidate in matches[r['sourceId']]:
  path=CACHE/'official'/(candidate['id']+'.json')
  if not path.exists():continue
  raw=unified(json.loads(path.read_text(encoding='utf-8')),path.stem)
  passage=norm(plain(raw.get('stimulus','')));task=norm(plain(raw['stem']))
  if not passage or not task:continue
  if stem not in [passage+task,task+passage]:continue
  options=[norm(plain(o['content'])) for o in raw.get('answerOptions',[])]
  if len(options)!=4:continue
  key=raw['correct_answer'][0]
  if key not in list('ABCD'):key=chr(65+next(i for i,o in enumerate(raw['answerOptions']) if o['id']==raw['keys'][0]))
  if r['answers'] and r['answers'][0] in list('ABCD') and choices[ord(r['answers'][0])-65]==options[ord(key)-65]:
   content_matches.append({'sourceId':r['sourceId'],'officialId':path.stem,'answer':r['answers'][0],'officialAnswer':key})
  if Counter(options)!=Counter(choices):continue
  mapping=[options.index(c) for c in choices]
  answer=chr(65+mapping.index(ord(key)-65))
  found.append({'sourceId':r['sourceId'],'officialId':path.stem,'answer':answer,'mapping':mapping,'sourceKeyAgrees':not r['answers'] or answer==r['answers'][0]})
  break
(CACHE/'exact-source-matches.json').write_text(json.dumps(found,indent=2),encoding='utf-8')
(CACHE/'verified-content-matches.json').write_text(json.dumps(content_matches,indent=2),encoding='utf-8')
print('Literal passage, task and all four choices:',len(found));print(Counter(r['sourceId'].rsplit('-',1)[0] for r in found));print('Disagreements:',[r for r in found if not r['sourceKeyAgrees']])
print('Literal passage, task and correct option:',len(content_matches))
