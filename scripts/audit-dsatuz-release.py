"""Account for every supplied source occurrence; never count answer keys or continuation pages as new questions."""
import json
from collections import Counter
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];DATA=ROOT/'src/data/sat';CACHE=ROOT/'tmp/sat-dsatuz'
def read(path):return json.loads(path.read_text(encoding='utf-8'))
records=read(CACHE/'segments.json');questions=read(DATA/'december2026Questions.json');native=read(DATA/'decemberNativeSolutions.json');reading=read(DATA/'decemberReadingSolutions.json');grammar=read(DATA/'decemberGrammarSolutions.json');hard=read(DATA/'decemberHardMathSolutions.json')
exact={r['sourceId']:r['officialId'] for r in read(CACHE/'exact-source-matches.json') if r['sourceKeyAgrees']}
lookup={q['sourceQuestionId']:q for q in questions};rows=[]
for r in records:
 key=r['sourceId'];published=('hard-math-'+str(r['sourceNumber'])) if r['group'].startswith('hard-math') else 'dsatuz-'+key
 status='included';reason='';mapped=published
 if key in exact:status='canonical-copy';mapped=exact[key]
 elif published in lookup:pass
 elif key in ['june-math-169','june-math-173']:status='continuation';reason='Continuation of preceding question, not a separate question.';mapped='dsatuz-june-math-'+('168' if key.endswith('169') else '172')
 elif key=='june-math-179':status='withheld';reason='Printed cube-root equation and supplied answer do not determine a valid unique answer for unspecified positive integer n.';mapped=None
 else:status='withheld';reason='Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it.';mapped=None
 solution=native.get(key) or reading.get(key) or grammar.get(key) or hard.get(published,{})
 row={'sourceId':key,'file':r['filename'],'sourceNumber':r['sourceNumber'],'status':status,'publishedQuestionId':mapped}
 if reason:row['reason']=reason
 if solution.get('sourceCorrection'):row['sourceCorrected']=True
 if solution.get('explanation') and solution.get('sourceCorrection'):row['correctionExplanation']=solution['explanation']
 rows.append(row)
counts=Counter(r['status'] for r in rows)
audit={'version':'2026-12-01-v1','rawExtractedSourceOccurrences':len(records)+355,'providedCollegeBoardQuestions':355,'answerKeyQuestionsAdded':0,'sourceStatuses':dict(counts),'continuationPages':2,'usableSourceQuestionOccurrences':len(records)+355-counts['withheld']-counts['continuation'],'publishedPoolSize':len(questions),'forms':len(read(DATA/'december2026Forms.json')['forms']),'reusePolicy':'Distinct source families within each paper; questions can recur across different papers. Form count is not a count of disjoint question sets.','difficultyPolicy':'Editorial challenge ordering, not psychometrically calibrated or an official prediction.','records':rows}
(DATA/'december2026SourceAudit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print({k:v for k,v in audit.items() if k!='records'})
