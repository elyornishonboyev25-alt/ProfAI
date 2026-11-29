"""Disposable-account checks for dashboard-only controls and shared library states."""
import ast,json,re
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

tree=ast.parse(Path('scripts/test-midnight-navy-browser.py').read_text(encoding='utf8'));nodes=[]
for n in tree.body:
 if isinstance(n,ast.With):break
 nodes.append(n)
exec(compile(ast.Module(body=nodes,type_ignores=[]),'fixtures','exec'))
OUT=Path('tmp/dashboard-library-fix/browser');OUT.mkdir(parents=True,exist_ok=True)
original_api=api
owner_calls=[]
def fixture(route):
 path=urlparse(route.request.url).path
 if '/owner/' in path:
  owner_calls.append(path)
  # Access decisions are tested against the actual server middleware separately.
  # No real administrative data is needed to verify the route boundary.
  route.fulfill(status=503,content_type='application/json',body=json.dumps({'message':'Local owner data fixture unavailable'}))
 else:original_api(route)

def auth(who):
 return "localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'qa',refreshToken:'qa'},version:0}));localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}))".replace('USER',json.dumps(who))

with sync_playwright() as p:
 browser=p.chromium.launch(channel='msedge',headless=True);errors=[]
 try:
  identities=[('primary','elyornishonboyev000@gmail.com','elyornishonboyev000','USER',True),('firdavs','firdavsalimqulov998@gmail.com','firdavs','USER',True),('erkinov','erkinov@example.invalid','erkinov','USER',True),('learner','learner@example.invalid','learner','USER',False),('unlisted-admin','admin@example.invalid','admin','ADMIN',False)]
  for name,email,nickname,role,allowed in identities:
   user.update(email=email,nickname=nickname,role=role)
   ctx=browser.new_context(viewport={'width':1632,'height':964},reduced_motion='reduce');ctx.route('**/api/**',fixture);ctx.add_init_script(auth(user));page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(BASE+'/dashboard',wait_until='networkidle',timeout=180000);page.locator('.dashboard-target-card').wait_for(timeout=120000)
   assert page.locator('.workspace-toolbar').count()==0
   assert page.get_by_role('button',name='Owner dashboard',exact=True).count()==int(allowed),name
   assert page.get_by_role('button',name='Profile settings',exact=True).count()==1
   assert page.get_by_role('button',name=re.compile('notifications',re.I)).count()==1
   if name in ['primary','learner']:page.screenshot(path=str(OUT/f'dashboard-{name}.png'))
   if allowed:
    page.get_by_role('button',name='Owner dashboard',exact=True).click();page.locator('.owner-dashboard').wait_for(timeout=60000);assert page.url.endswith('/owner')
   else:
    owner_calls.clear();page.goto(BASE+'/owner',wait_until='networkidle',timeout=90000);page.wait_for_url('**/dashboard');page.locator('.dashboard-target-card').wait_for()
    assert page.locator('.owner-dashboard').count()==0 and not owner_calls,(name,owner_calls)
   for route in ['/ielts/tests','/sat/mocks','/profile','/account']:
    page.evaluate("r=>{history.pushState(null,'',r);dispatchEvent(new PopStateEvent('popstate'))}",route)
    page.wait_for_function("[...document.querySelectorAll('.arctic-penguin')].every(e=>!e.getClientRects().length)",timeout=120000)
    assert page.locator('.workspace-toolbar').count()==0
    assert page.get_by_role('button',name='Owner dashboard',exact=True).count()==0
   ctx.close()
  user.update(email='learner@example.invalid',nickname='learner',role='USER')
  ctx=browser.new_context(viewport={'width':1632,'height':964},reduced_motion='reduce');ctx.route('**/api/**',fixture);ctx.add_init_script(auth(user));page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(BASE+'/dashboard',wait_until='networkidle',timeout=120000)
  page.evaluate('''async()=>{
   const {resolveIeltsTestById}=await import('/src/utils/ieltsTestCatalog.ts');
   const {saveReadingAnalysisHistory}=await import('/src/utils/readingAnalysisStorage.ts');
   const test=resolveIeltsTestById('ielts-listening-1');const date=new Date().toISOString();
   const result={testId:test.id,date,score:6,correctAnswers:25,totalQuestions:40,timeSpent:1800,answers:{},isPartial:false};
   saveReadingAnalysisHistory({userId:'navy-visual-qa',attemptKey:'qa-completed-listening',savedAt:date,testId:test.id,testTitle:test.title,score:6,bandScore:6,isPartial:false,accuracy:63,correctAnswers:25,totalQuestions:40,incorrectAnswers:15,skippedAnswers:0,timeSpent:1800,sectionSummaries:[],focusAreas:[],incorrectQuestions:[],questionResults:[],resultPayload:result});
  }''')
  for route in ['/ielts/tests#listening','/ielts/tests#reading','/ielts/tests#writing','/ielts/tests#speaking','/sat/mocks']:
   page.goto(BASE+route,wait_until='networkidle',timeout=120000)
   page.locator('.tl-card, .ss-test-card').first.wait_for(timeout=120000)
   if '#listening' in route:
    assert page.locator('.tl-status.is-completed').count()>=1
    assert '6.0' in page.locator('.tl-card').first.inner_text()
    assert page.locator('.tl-card-access .study-access-chip').count()==page.locator('.tl-card').count()
   free=page.locator('.tl-card-top .study-access-chip.is-free, .ss-badge.is-free').first
   assert free.count() and free.evaluate('e=>getComputedStyle(e).color')=='rgb(8, 119, 71)',route
   if route.startswith('/ielts'):assert page.locator('.tl-card-top .study-access-chip.is-included').count()>0
   for width,height in [(1632,964),(1280,800),(768,1024),(390,844)]:
    page.set_viewport_size({'width':width,'height':height})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(route,width)
    page.screenshot(path=str(OUT/(re.sub('[^a-zA-Z0-9]+','-',route).strip('-')+f'-{width}.png')))
  page.goto(BASE+'/ielts/tests#mocks',wait_until='networkidle',timeout=120000)
  page.locator('.mock-ielts-glass .study-access-chip').first.wait_for()
  assert page.locator('.mock-ielts-glass .study-access-chip').first.evaluate('e=>getComputedStyle(e).color')=='rgb(8, 119, 71)'
  for width,height in [(1632,964),(390,844)]:
   page.set_viewport_size({'width':width,'height':height})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   page.screenshot(path=str(OUT/f'ielts-full-mocks-{width}.png'))
  assert not errors,errors
  print('PASS: only Dashboard retains notifications/settings; owner control and route limited to three existing identities; unlisted ADMIN/learner cannot mount owner page or request owner data; IELTS skills share SAT access/status treatment; completion score retained; four viewport widths.')
 finally:browser.close()
