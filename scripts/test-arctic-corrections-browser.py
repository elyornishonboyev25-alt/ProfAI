"""Regressions for original-art favicon, direct results and unobtrusive exam chrome.

Uses a disposable synthetic account and intercepted APIs; no production writes.
Run against Vite with NAVY_QA_URL pointing at its local address.
"""
import ast,json,re
from pathlib import Path
from playwright.sync_api import sync_playwright

tree=ast.parse(Path('scripts/test-midnight-navy-browser.py').read_text(encoding='utf8'));nodes=[]
for node in tree.body:
 if isinstance(node,ast.With):break
 nodes.append(node)
exec(compile(ast.Module(body=nodes,type_ignores=[]),'fixtures','exec'))
OUT=Path('tmp/dashboard-correction/browser');OUT.mkdir(parents=True,exist_ok=True)

with sync_playwright() as p:
 browser=p.chromium.launch(channel='msedge',headless=True)
 ctx=browser.new_context(viewport={'width':1632,'height':964},reduced_motion='reduce');ctx.route('**/api/**',api)
 ctx.add_init_script("localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'qa',refreshToken:'qa'},version:0}));localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}))".replace('USER',json.dumps(user)))
 page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 try:
  page.goto(BASE+'/dashboard',wait_until='networkidle',timeout=180000);page.wait_for_selector('.dashboard-target-card',timeout=180000)
  icon=page.locator('link[rel=icon]');assert icon.count()==1
  response=ctx.request.get(BASE+icon.get_attribute('href'))
  assert response.body()==Path('public/brand/ivygoo-app-icon-master.png').read_bytes()
  # Exercise an existing saved short attempt with the old unacknowledged flag.
  # The result must open directly, retain eligibility and survive a reload.
  page.evaluate('''async()=>{
   const {resolveIeltsTestById}=await import('/src/utils/ieltsTestCatalog.ts');
   const {saveReviewState}=await import('/src/utils/resultsReviewState.ts');
   const test=resolveIeltsTestById('ielts-listening-1');
   if(!test)throw Error('Listening fixture missing');
   const result={testId:test.id,date:new Date().toISOString(),score:0,correctAnswers:0,totalQuestions:40,timeSpent:37,answers:{},leaderboardEligible:false,eligibilityNoticeAcknowledged:false};
   saveReviewState(test.id,{test,result});
   history.pushState({usr:{test,result},key:'result-qa'},'',`/results/${test.id}`);dispatchEvent(new PopStateEvent('popstate'));
  }''')
  page.wait_for_selector('.ir-answers',timeout=180000)
  assert page.get_by_role('alertdialog').count()==0
  assert '0m 37s' in page.locator('.ir-metric.is-time').inner_text()
  assert page.locator('.ir-answer').count()==40
  for selector in ['.ir-topbar','.ir-section-heading']:
   shadow=page.locator(selector).evaluate('e=>getComputedStyle(e).boxShadow')
   for alpha in re.findall(r'rgba\([^)]*,\s*([.\d]+)\)',shadow):assert float(alpha)<.2,(selector,shadow)
   assert not re.search(r'(?<!a)rgb\(',shadow),(selector,shadow)
  count=page.locator('.ir-answer').count()
  page.get_by_role('button',name='Show Correct Answers',exact=True).click()
  assert page.locator('.ir-answer-correct').count()==count
  page.get_by_role('button',name='Hide Correct Answers',exact=True).click()
  assert page.locator('.ir-answer-correct').count()==0
  page.locator('.ir-outcomes button').nth(3).click();assert page.locator('.ir-answer').count()==40
  page.locator('.ir-outcomes button').nth(1).click();assert page.locator('.ir-answer').count()==0
  page.locator('.ir-outcomes button').first.click()
  for width,height in [(2253,1317),(1632,964),(1280,800),(768,1024),(390,844),(320,740)]:
   page.set_viewport_size({'width':width,'height':height})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
   assert page.locator('.ir-answer').count()==40
   page.screenshot(path=str(OUT/f'results-{width}.png'))
  page.reload(wait_until='networkidle');page.locator('.ir-answers').wait_for(timeout=60000)
  assert page.get_by_role('alertdialog').count()==0
  assert '0m 37s' in page.locator('.ir-metric.is-time').inner_text()
  # Portal buttons inherit the same primary material outside the app shell.
  color=page.evaluate('''()=>{let e=document.createElement('button');e.className='flow-button is-primary';document.body.append(e);let c=getComputedStyle(e).backgroundImage;e.remove();return c}''')
  assert '#ad1930' not in color and '173, 25, 48' not in color and '221, 48, 72' not in color,color
  assert 'linear-gradient' in color,color
  assert not errors,errors
  print('PASS: unchanged original PNG; direct short-attempt results and reload; retained duration; 40 answers, filters and correct-answer toggle; translucent header shadow; portal primary button; six viewport widths; no page errors.')
 finally:browser.close()
