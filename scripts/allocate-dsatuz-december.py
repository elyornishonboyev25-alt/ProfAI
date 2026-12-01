"""Freeze source-preserving SAT challenge forms; never run during a build.

Questions can occur in different practice forms, but never repeat within a paper.
The three named predictions prioritize the most challenging reviewed material.
Every paper retains 27+27+22+22 questions and the existing SAT section timings.
"""
from collections import Counter
from itertools import product
import json
import re
import html
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'src/data/sat'
CACHE=ROOT/'tmp/sat-dsatuz'
VERSION='2026-12-01-v1'
SKILLS=[('Words in Context',4),('Text Structure and Purpose',2),('Cross-Text Connections',1),
        ('Central Ideas and Details',2),('Command of Evidence',3),('Inferences',2),
        ('Boundaries',4),('Form, Structure, and Sense',3),('Transitions',3),('Rhetorical Synthesis',3)]
DOMAINS=['Algebra','Advanced Math','Problem-Solving and Data Analysis','Geometry and Trigonometry']
LEVEL={'Foundation':0,'Medium':1,'Advanced':2}


def link_equivalent_sources(questions):
    """Keep reordered copies and numerical variants out of the same paper."""
    parents={q['sourceQuestionId']:q['sourceQuestionId'] for q in questions}
    def find(key):
        parents.setdefault(key,key)
        if parents[key]!=key:parents[key]=find(parents[key])
        return parents[key]
    def union(a,b):
        a,b=find(a),find(b)
        if a!=b:parents[max(a,b)]=min(a,b)
    exact={};passages=[]
    for q in questions:
        key=q['sourceQuestionId']
        if q.get('sourceFamily'):union(key,q['sourceFamily'])
        text=html.unescape(re.sub(r'<[^>]+>',' ',q.get('sourceContent',{}).get('context','')))
        # Images carry meaning and must not be merged on their generic captions.
        if len(re.findall(r'[A-Za-z]+',text))<35:continue
        words=re.findall(r'[a-z]+',text.lower())
        signature=' '.join(words)
        if signature in exact:union(key,exact[signature])
        else:exact[signature]=key
        counts=Counter(words)
        for old_key,old_skill,old in passages:
            if q['skill']!=old_skill:continue
            overlap=sum((counts&old).values())
            if overlap/max(sum(counts.values()),sum(old.values()))>=.96:union(key,old_key)
        passages.append((key,q['skill'],counts))
    for q in questions:q['sourceFamily']=find(q['sourceQuestionId'])


class Allocator:
    def __init__(self,questions):
        self.questions=questions
        self.by_id={q['sourceQuestionId']:q for q in questions}
        assert len(self.by_id)==len(questions)
        self.regular=Counter();self.prediction=Counter();self.used=set();self.reserved=set();self.families=set()
        self.solutions=json.loads((DATA/'decemberHardMathSolutions.json').read_text(encoding='utf-8'))

    def score(self,q):
        return self.solutions.get(q['sourceQuestionId'],{}).get('score',{'Foundation':2,'Medium':5,'Advanced':8}[q['difficulty']])

    def rank(self,q,prediction):
        key=q['sourceQuestionId']
        if prediction:
            return (self.prediction[key]//2,-LEVEL[q['difficulty']],self.prediction[key],-self.score(q),key)
        return (self.regular[key],-LEVEL[q['difficulty']],-self.score(q),key)

    def choose(self,rows,count,prediction):
        available=sorted((q for q in rows if q['sourceQuestionId'] not in self.used and q['sourceQuestionId'] not in self.reserved),key=lambda q:self.rank(q,prediction))
        selected=[];families=set(self.families)
        for q in available:
            family=q.get('sourceFamily',q['sourceQuestionId'])
            if family in families:continue
            selected.append(q);families.add(family)
            if len(selected)==count:break
        if len(selected)<count:raise ValueError(f'Insufficient distinct reviewed sources: need {count}, have {len(selected)}')
        for q in selected:
            key=q['sourceQuestionId'];self.used.add(key)
            self.families.add(q.get('sourceFamily',key))
            (self.prediction if prediction else self.regular)[key]+=1
        return selected

    def english(self,prediction):
        selected=[]
        for skill,count in SKILLS:
            rows=[q for q in self.questions if q['section']=='reading-writing' and q['skill']==skill]
            group=self.choose(rows,count,prediction)
            selected.extend(sorted(group,key=lambda q:(LEVEL[q['difficulty']],self.score(q),q['sourceQuestionId'])))
        assert len(selected)==27
        return [q['sourceQuestionId'] for q in selected]

    def math(self,second,prediction,tail_ids=None):
        tail=[]
        if second:
            if tail_ids:
                tail=[self.by_id[key] for key in tail_ids]
                assert not self.used.intersection(tail_ids)
                for key in tail_ids:
                    self.used.add(key);(self.prediction if prediction else self.regular)[key]+=1
                    family=self.by_id[key].get('sourceFamily',key)
                    assert family not in self.families
                    self.families.add(family)
            else:
                eligible=[q for q in self.questions if q['sourceQuestionId'].startswith('hard-math-') and self.score(q)>=8]
                # Include the supplied Part 2 collection as well as Part 1.
                part2=[q for q in eligible if int(q['sourceQuestionId'].split('-')[-1])>=106]
                tail=self.choose(part2,1,prediction)
                tail+=self.choose(eligible,3,prediction)
            tail.sort(key=lambda q:(LEVEL[q['difficulty']],self.score(q),q['sourceQuestionId']))
        quotas=dict(zip(DOMAINS,[8,7,3,4] if second else [7,8,4,3]))
        for q in tail:quotas[q['domain']]-=1
        required_spr=5-sum(q['kind']=='student-response' for q in tail)
        assert required_spr>=0
        candidates={}
        for domain in DOMAINS:
            for kind in ['student-response','multiple-choice']:
                rows=[q for q in self.questions if q['section']=='math' and q['domain']==domain and q['kind']==kind and q['sourceQuestionId'] not in self.used and q['sourceQuestionId'] not in self.reserved
                      and (not second or not tail or self.score(q)<=self.score(tail[0]))]
                candidates[domain,kind]=sorted(rows,key=lambda q:self.rank(q,prediction))
        options=[]
        for distribution in product(range(required_spr+1),repeat=4):
            if sum(distribution)!=required_spr:continue
            selected=[]
            selected_families=set(self.families)
            for domain,spr in zip(DOMAINS,distribution):
                mc=quotas[domain]-spr
                if mc<0 or len(candidates[domain,'student-response'])<spr or len(candidates[domain,'multiple-choice'])<mc:break
                complete=True
                for kind,count in [('student-response',spr),('multiple-choice',mc)]:
                    picked=[]
                    for q in candidates[domain,kind]:
                        family=q.get('sourceFamily',q['sourceQuestionId'])
                        if family in selected_families:continue
                        if len(picked)==count:break
                        picked.append(q);selected_families.add(family)
                    if len(picked)!=count:complete=False;break
                    selected+=picked
                if not complete:break
            else:
                if len(selected)==22-len(tail):
                    if prediction:
                        cost=sum(self.prediction[q['sourceQuestionId']]//2*1000-LEVEL[q['difficulty']]*100+self.prediction[q['sourceQuestionId']]*5-self.score(q) for q in selected)
                    else:
                        cost=sum(self.regular[q['sourceQuestionId']]*1000-LEVEL[q['difficulty']]*10-self.score(q) for q in selected)
                    options.append((cost,tuple(q['sourceQuestionId'] for q in selected),selected))
        if not options:raise ValueError('Math domain/response-format blueprint cannot be filled from the reviewed pool.')
        selected=min(options,key=lambda row:row[:2])[2]
        for q in selected:
            key=q['sourceQuestionId'];self.used.add(key);(self.prediction if prediction else self.regular)[key]+=1
            self.families.add(q.get('sourceFamily',key))
        selected.sort(key=lambda q:(LEVEL[q['difficulty']],self.score(q),q['sourceQuestionId']))
        selected+=tail
        assert len(selected)==22 and sum(q['kind']=='student-response' for q in selected)==5
        assert all(LEVEL[a['difficulty']]<=LEVEL[b['difficulty']] for a,b in zip(selected,selected[1:]))
        return [q['sourceQuestionId'] for q in selected]

    def paper(self,mock_id,prediction,number,tail=None):
        self.used=set();self.families=set()
        if not tail:
            eligible=sorted((q for q in self.questions if q['sourceQuestionId'].startswith('hard-math-') and self.score(q)>=9),key=lambda q:self.rank(q,prediction))
            part2=next(q for q in eligible if int(q['sourceQuestionId'].split('-')[-1])>=106)
            tail=[part2['sourceQuestionId']]+[q['sourceQuestionId'] for q in eligible if q is not part2][:3]
        self.reserved=set(tail)
        form={'mockId':mock_id,'title':f'December Prediction {number}' if prediction else f'Digital SAT Challenge {number}',
              'collection':'december-prediction' if prediction else 'dsatuz-challenge'}
        form['rw1']=self.english(prediction);form['rw2']=self.english(prediction)
        form['math1']=self.math(False,prediction)
        self.reserved.clear()
        form['math2']=self.math(True,prediction,tail)
        assert len(self.used)==98
        return form


if __name__=='__main__':
    questions=json.loads((CACHE/'verified-questions.json').read_text(encoding='utf-8'))
    link_equivalent_sources(questions)
    allocator=Allocator(questions)
    tails=[['hard-math-137','hard-math-27','hard-math-148','hard-math-159'],
           ['hard-math-136','hard-math-189','hard-math-134','hard-math-65'],
           ['hard-math-59','hard-math-190','hard-math-152','hard-math-63']]
    forms=[allocator.paper(40+n,True,n,tail) for n,tail in enumerate(tails,1)]
    # Continue until every reviewed item has a place in a full blueprint.
    for n in range(1,201):
        forms.append(allocator.paper(43+n,False,n))
        missing=[q['sourceQuestionId'] for q in questions if allocator.regular[q['sourceQuestionId']]==0]
        if not missing:break
    else:raise ValueError(f'Unallocated reviewed sources: {missing}')
    (DATA/'december2026Questions.json').write_text(json.dumps(questions,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    (DATA/'december2026Forms.json').write_text(json.dumps({'version':VERSION,'forms':forms},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('Frozen',len(forms),'full mocks,',len(questions),'reviewed sources; all reviewed sources covered.',flush=True)
