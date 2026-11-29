"""Local visual QA: synthetic account and intercepted API, never production writes."""
import json, os, re
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
BASE=os.environ.get('NAVY_QA_URL','http://127.0.0.1:5198')
OUT=Path(os.environ.get('NAVY_QA_OUTPUT','tmp/navy-transformation/browser'));OUT.mkdir(parents=True,exist_ok=True)
access={'active':True,'kind':'UNLIMITED','tier':'ELITE','expiresAt':None,'daysRemaining':None}
user={'id':'navy-visual-qa','email':'navy-qa@example.invalid','fullName':'Visual QA','nickname':'navyqa','role':'ADMIN','premium':True,'xp':340,'level':3,'currentStreak':4,'onboardingCompleted':True,'canJoinClass':True,'canCreateClass':True,'access':access}
requests=[]
def api(route):
 path=urlparse(route.request.url).path.split('/api/v1')[-1]
 requests.append(path)
 payload={}
 if path=='/auth/me':payload={'user':user}
 elif path=='/auth/refresh':payload={'user':user,'accessToken':'local-qa','refreshToken':'local-qa-refresh'}
 elif path=='/account-data':
  body=route.request.post_data_json if route.request.method=='PUT' else None
  payload={'key':body['key'],'value':body['value']} if body else {'entries':[]}
 elif path=='/billing/account':payload={'canJoinClass':True,'canCreateClass':True,'tier':'ELITE','access':access,'subscriptions':[],'orders':[]}
 elif path=='/billing/access':payload={'unlocked':True,'tier':'ELITE'}
 elif path=='/dashboard/overview':payload={'metrics':{'totalTests':0,'averageScore':0,'weeklyStudySeconds':0,'currentRank':None,'currentStreak':4},'weeklyProgress':[{'date':f'2026-11-{22+i}','label':d,'testsCompleted':0,'questionsAnswered':0,'studyTimeSec':0,'active':False} for i,d in enumerate(['Sun','Mon','Tue','Wed','Thu','Fri','Sat'])],'recommendedTests':[],'activityTimeline':[],'miniLeaderboard':[]}
 elif path=='/launch-gift':payload={'eligible':False,'active':False,'claimed':True}
 elif path=='/releases/nova-studio':payload={'releaseId':'nova-studio','eligible':False}
 elif path=='/telegram/status':payload={'linked':True,'notificationsEnabled':True}
 elif 'notifications' in path:payload={'notifications':[],'items':[],'unreadCount':0}
 elif 'attempts' in path or path=='/tests':payload={'attempts':[],'tests':[],'items':[],'total':0}
 elif 'learning-center' in path:payload={'workspaces':[],'classes':[],'items':[],'students':[],'groups':[],'notes':[]}
 elif 'leaderboard' in path:payload={'rows':[],'entries':[],'items':[],'total':0,'podium':[],'currentUser':None}
 elif 'community' in path:payload={'users':[],'rooms':[],'items':[],'posts':[],'total':0,'online':[]}
 elif 'billing/catalog' in path:payload={'products':[],'plans':[]}
 elif 'review' in path:payload={'reviews':[],'items':[],'stats':{'count':0,'average':0},'total':0}
 elif 'articles' in path:payload={'items':[],'articles':[],'total':0}
 route.fulfill(status=200,content_type='application/json',body=json.dumps(payload))

VIEWPORTS=[(1920,1080),(1600,945),(1440,900),(1280,800),(768,1024),(390,844)]
MAJOR=['/dashboard','/ielts/tests','/sat/mocks','/account','/profile','/premium',
       '/learning-center','/admission','/vocabulary','/community','/ai-tutor']
ROUTES=['/','/about','/academic-skills','/leaderboard','/mock/ielts','/mock/ielts/full-mock-1',
        '/sat','/sat/question-bank','/sat/hard-questions','/sat/in-process','/sat/calculator',
        '/ielts','/ielts/listening/tests','/ielts/reading/tests','/ielts/writing/tests','/ielts/speaking/tests',
        '/ielts/listening','/ielts/reading','/ielts/writing','/ielts/speaking',
        '/vocabulary/ielts','/vocabulary/sat','/vocabulary/articles','/vocabulary/my-words',
        '/writing-lab','/speaking-lab','/speaking-community','/articles','/shadowing-lab','/podcast',
        '/admission/lessons','/admission/matches','/admission/universities','/admission/shortlist',
        '/test/reading/reading-roadmap-full-2','/test/listening/ielts-listening-1',
        '/learning-center/join/visual-qa','/owner','/does-not-exist']

def inspect(page):
 return page.evaluate('''() => {
  const visible=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight};
  const offenders=[...document.querySelectorAll('button,a,h1,h2,h3,svg')].filter(visible).filter(e=>{
    if(e.closest('[class*="brand"],[class*="incorrect"],[class*="wrong"],[class*="error"],[class*="danger"],[class*="urgent"],[role="alert"]'))return false;
    const m=getComputedStyle(e).color.match(/rgb\\((\\d+)[, ]+(\\d+)[, ]+(\\d+)/);
    return m&&+m[1]>+m[2]*1.3&&+m[1]>+m[3]*1.15&&Math.abs(+m[2]-+m[3])<65;
  }).map(e=>({tag:e.tagName,text:(e.textContent||e.getAttribute('aria-label')||'').slice(0,70),classes:e.getAttribute('class')}));
  return {overflow:document.documentElement.scrollWidth>innerWidth+1,
    width:document.documentElement.scrollWidth,viewport:innerWidth,
    title:document.querySelector('h1')?.textContent||'',red:offenders,
    body:document.body.innerText.slice(0,180),
    primary:getComputedStyle(document.documentElement).getPropertyValue('--ivy-navy-850').trim()};
 }''')

with sync_playwright() as p:
 browser=p.chromium.launch(channel=os.environ.get('NAVY_QA_BROWSER','msedge'),headless=True)
 context=browser.new_context(viewport={'width':1600,'height':945},reduced_motion='reduce')
 context.route('**/api/**',api)
 # A fresh browser context confines all writes and saved attempts to this run.
 context.add_init_script("""localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');sessionStorage.setItem('smarttest-launch-gift-guest-seen','1');localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'local-qa',refreshToken:'local-qa-refresh'},version:0}));""".replace('USER',json.dumps(user)))
 page=context.new_page();errors=[];results=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('dialog',lambda dialog:dialog.dismiss())
 try:
  page.goto(BASE+'/dashboard',wait_until='domcontentloaded',timeout=180000)
  page.wait_for_selector('.dashboard-target-card',timeout=180000)
  if os.environ.get('NAVY_QA_PREVIEW_CSS')=='1':
   page.add_style_tag(content=Path('src/styles/midnight-navy.css').read_text(encoding='utf8'))
  try:page.wait_for_load_state('networkidle',timeout=15000)
  except Exception:pass
  def visit(route,width=1600,height=945,capture=True):
   page.set_viewport_size({'width':width,'height':height})
   page.evaluate("route=>{history.pushState(null,'',route);window.dispatchEvent(new PopStateEvent('popstate'));}",route)
   page.wait_for_timeout(600)
   try:page.wait_for_load_state('networkidle',timeout=4000)
   except Exception:pass
   page.wait_for_timeout(150)

   if page.locator('.companion-dialog').count():page.keyboard.press('Escape');page.wait_for_timeout(100)
   data=inspect(page);data.update(route=route,url=page.url,errors=list(errors),height=height)
   results.append(data);errors.clear()
   name=re.sub(r'[^a-zA-Z0-9]+','-',route).strip('-') or 'home'
   if capture:page.screenshot(path=str(OUT/f'{name}-{width}.png'),full_page=False)
   print(json.dumps({'route':route,'width':width,'overflow':data['overflow'],'red':len(data['red']),'errors':data['errors']}),flush=True)
  if os.environ.get('NAVY_QA_QUICK')=='1':
   MAJOR=['/dashboard','/ielts/tests','/sat/mocks','/account'];VIEWPORTS=[(1600,945),(390,844)];ROUTES=[]
  for route in MAJOR:
   for width,height in VIEWPORTS:visit(route,width,height)
  for route in ROUTES:visit(route)
  visit('/dashboard')
  current=page.locator('.liquid-sidebar .liquid-nav-item.is-current')
  assert current.count()==1
  assert '16, 26, 43' in current.evaluate('(e)=>getComputedStyle(e).backgroundImage')
  toggle=page.get_by_role('button',name='Collapse sidebar',exact=True)
  toggle.click();page.get_by_role('button',name='Expand sidebar',exact=True).wait_for()
  page.get_by_role('button',name='Expand sidebar',exact=True).click()
  page.keyboard.press('Tab')
  assert page.evaluate("getComputedStyle(document.activeElement).outlineStyle!=='none'")
  # Theme preferences, reduced effects, and transparency fallback use the same controls.
  page.evaluate("document.documentElement.classList.add('dark')")
  page.screenshot(path=str(OUT/'dashboard-dark-1600.png'),full_page=False)
  assert page.evaluate("getComputedStyle(document.body).backgroundColor")=='rgb(11, 20, 36)'
  page.evaluate("document.documentElement.classList.remove('dark');document.documentElement.dataset.effects='reduced'")
  page.screenshot(path=str(OUT/'dashboard-reduced-1600.png'),full_page=False)
  guest=browser.new_context(viewport={'width':1600,'height':945},reduced_motion='reduce')
  guest.route('**/api/**',api)
  guest.add_init_script("localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');sessionStorage.setItem('smarttest-launch-gift-guest-seen','1')")
  public=guest.new_page()
  for route in ['/','/login','/register']:
   for width,height in [(1600,945),(390,844)]:
    public.set_viewport_size({'width':width,'height':height});public.goto(BASE+route,wait_until='networkidle',timeout=60000)
    data=inspect(public);data.update(route=route,public=True,height=height);results.append(data)
    public.screenshot(path=str(OUT/f'public-{route.strip("/") or "landing"}-{width}.png'),full_page=False)
  guest.close()
 finally:
  (OUT/'results.json').write_text(json.dumps({'results':results,'requests':sorted(set(requests))},indent=2),encoding='utf8')
  browser.close()
 failures=[r for r in results if r['overflow'] or r.get('errors')]
 print(f'Checked {len(results)} route/viewport states; {len(failures)} states need review.')
 if failures:raise SystemExit(1)
