"""Render every reviewed December source through the real SAT components, offline."""
import json,os,sys
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding='utf-8')
BASE=os.environ.get('SAT_DECEMBER_QA_URL','http://127.0.0.1:5284')
OUT=Path('tmp/sat-dsatuz/browser');OUT.mkdir(parents=True,exist_ok=True)
fixture=r'''
import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';
import {MemoryRouter} from 'react-router-dom';
import '../../src/i18n/index.ts';
import '../../src/index.css';import '../../src/components/sat/sat-exam-layout.css';
import Canvas from '../../src/components/sat/SATQuestionCanvas';
import Explanation from '../../src/components/sat/SATExplanation';
import Review from '../../src/components/sat/SATReview';
import content from '../../src/data/sat/december2026Questions.json';
import {createSATAttempt} from '../../src/features/sat/practiceTest4';
import {useAuthStore} from '../../src/store/authStore';
useAuthStore.setState({user:null});
const root=createRoot(document.getElementById('root'));
window.questions=content;
window.show=(indices,explain=false)=>flushSync(()=>root.render(<>{indices.map(i=><article key={i} data-source={content[i].sourceQuestionId} style={{marginBottom:40}}>{explain?<Explanation question={content[i]}/>:<Canvas question={content[i]} answer='' strokes={[]} onAnswer={()=>{}} onChange={()=>{}} flagged={false} onToggleFlag={()=>{}}/>}</article>)}</>));
window.review=(index)=>{const q={...content[index],id:'math1-1',number:1};const module={id:'math1',section:q.section,title:'Source review',shortTitle:'Source',durationSeconds:2100,questions:[q]};const test={mockId:41,id:'qa',title:'December Prediction 1',subtitle:'',badge:'',difficulty:'Hard',questionCount:1,totalDurationSeconds:2100,modules:[module]};const attempt=createSATAttempt('qa',test.modules,'practice');attempt.status='submitted';attempt.submittedAt=Date.now();flushSync(()=>root.render(<MemoryRouter key={index}><Review test={test} attempt={attempt} historyReview/></MemoryRouter>));};
'''
Path('tmp/sat-dsatuz/content-qa.tsx').write_text(fixture,encoding='utf-8')
Path('tmp/sat-dsatuz/content-qa.html').write_text('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="./content-qa.tsx"></script></body></html>',encoding='utf-8')
issues_js=r'''()=>{
 const issues=[];
 for(const image of document.images){const r=image.getBoundingClientRect();if(!image.complete||!image.naturalWidth||r.width<4||r.height<4)issues.push('Invisible image '+image.src)}
 for(const el of document.querySelectorAll('.sat-choice-content'))if(el.scrollWidth>el.clientWidth+3)issues.push('Answer overflow '+el.textContent.slice(0,90));
 if(document.documentElement.scrollWidth>innerWidth+1)issues.push('Page overflows viewport');
 for(const el of document.querySelectorAll('.sat-source-content math,.sat-choice-content math'))if(/begin|end|cases/.test(el.textContent))issues.push('Unrendered equation '+el.textContent);
 for(const el of document.querySelectorAll('math')){
   const style=getComputedStyle(el);
   if(/auto|scroll/.test(style.overflowX+' '+style.overflowY))issues.push('Formula has a nested scroller '+el.textContent);
   if(!style.display.includes('math'))issues.push('Formula lost its MathML formatting context '+el.textContent);
   for(const fraction of el.querySelectorAll('mfrac')){
     if(fraction.children.length!==2)issues.push('Incomplete fraction '+fraction.textContent);
     else if(fraction.children[0].getBoundingClientRect().top>=fraction.children[1].getBoundingClientRect().top)issues.push('Collapsed fraction '+fraction.textContent);
   }
 }

 return issues;
}'''
with sync_playwright() as p:
 browser=p.chromium.launch(channel='msedge',headless=True)
 page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce');errors=[]
 page.add_init_script("localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user')")
 page.on('pageerror',lambda error:errors.append(str(error)))
 page.route('**/*',lambda route:route.continue_() if urlparse(route.request.url).hostname in ['localhost','127.0.0.1'] else route.abort())
 try:
  page.goto(BASE+'/tmp/sat-dsatuz/content-qa.html',wait_until='networkidle',timeout=180000)
  page.wait_for_function('window.show && window.questions',timeout=120000)
  count=page.evaluate('questions.length');assert count>2400
  scope=page.evaluate('questions.flatMap((q,i)=>q.visual || /<img/.test(JSON.stringify(q.sourceContent)) || q.choices.some(c=>/<img/.test(c.html)) ? [i] : [])') if os.environ.get('SAT_CONTENT_QA_IMAGES_ONLY') else list(range(count))
  for explain in ([] if os.environ.get('SAT_CONTENT_QA_REVIEW_ONLY') else [False,True]):
   for width in [1440,390]:
    page.set_viewport_size({'width':width,'height':1000})
    for start in range(0,len(scope),20):
     ids=scope[start:start+20]
     page.evaluate('([ids,explain])=>window.show(ids,explain)',[ids,explain])
     page.evaluate('Promise.all([...document.images].map(image=>image.decode().catch(()=>{})))')
     page.wait_for_timeout(30)
     issues=page.evaluate(issues_js)
     assert not issues,(explain,width,start,issues)
    print(f'PASS {width}px: {len(scope)} '+('explanations' if explain else 'questions')+', images decoded and no horizontal overflow',flush=True)
  page.set_viewport_size({'width':1440,'height':1000})
  for key in ['dsatuz-hard-grammar-10','dsatuz-hard-grammar-101','dsatuz-june-rw-54','00f411df','0ca5a331','hard-math-1','hard-math-27','hard-math-101','hard-math-137','dsatuz-march-intl-27','dsatuz-june-math-168','dsatuz-november-3-1-2-hard-11']:
   index=page.evaluate('(key)=>questions.findIndex(q=>q.sourceQuestionId===key)',key);assert index>=0
   page.evaluate('(i)=>window.show([i])',index)
   page.evaluate('Promise.all([...document.images].map(image=>image.decode().catch(()=>{})))')
   page.screenshot(path=str(OUT/(key+'.png')),full_page=True)
   page.evaluate('(i)=>window.review(i)',index)
   page.locator('#sat-result-tab-questions').click()
   page.locator('.srx-review-button').first.click()
   page.locator('.sqm-explanation .sat-explanation-steps').wait_for()
   page.evaluate('Promise.all([...document.images].map(image=>image.decode().catch(()=>{})))')
   assert not page.evaluate(issues_js)
   page.screenshot(path=str(OUT/(key+'-review.png')),full_page=True)
   page.locator('.sqm-header-actions button').last.click()
   page.set_viewport_size({'width':390,'height':1000})
   page.evaluate('(i)=>window.show([i])',index)
   page.evaluate('Promise.all([...document.images].map(image=>image.decode().catch(()=>{})))')
   page.wait_for_timeout(100)
   assert not page.evaluate(issues_js)
   page.screenshot(path=str(OUT/(key+'-mobile.png')),full_page=True)
   page.set_viewport_size({'width':1440,'height':1000})
  assert not errors,errors
  print('PASS original figures, semantic blanks, restored math choices and worked solutions in saved-review components.',flush=True)
 except Exception:
  page.screenshot(path=str(OUT/'content-failure.png'),full_page=True)
  raise
 finally:browser.close()
