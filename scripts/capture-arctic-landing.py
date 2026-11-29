"""Capture current product screens for landing previews using synthetic local data.

Run against a local Vite server; no production account or API writes are used.
"""
import ast,io,json,os
from pathlib import Path
from urllib.parse import urlparse
from datetime import datetime,timedelta,timezone
from PIL import Image
from playwright.sync_api import sync_playwright

source=ast.parse(Path('scripts/test-midnight-navy-browser.py').read_text(encoding='utf8'));nodes=[]
for n in source.body:
 if isinstance(n,ast.With):break
 nodes.append(n)
exec(compile(ast.Module(body=nodes,type_ignores=[]),'fixtures','exec'))
user.update(fullName='Alex Morgan',nickname='alexm',role='STUDENT')
today=datetime.now(timezone(timedelta(hours=5))).date()
week=[{'date':(today-timedelta(days=6-i)).isoformat(),'label':(today-timedelta(days=6-i)).strftime('%a'),'testsCompleted':i%3,'questionsAnswered':i*4,'studyTimeSec':[960,240,60,120,660,180,480][i],'active':True} for i in range(7)]
base_api=api
def demo_api(route):
 if urlparse(route.request.url).path.endswith('/dashboard/overview'):
  route.fulfill(status=200,content_type='application/json',body=json.dumps({'metrics':{'totalTests':19,'averageScore':74,'weeklyStudySeconds':6240,'currentRank':2,'currentStreak':7},'targets':{'targetExam':'BOTH','currentIeltsScore':6.5,'targetIeltsScore':7.5,'currentSatScore':1300,'targetSatScore':1550},'weeklyProgress':week,'recommendedTests':[],'activityTimeline':[],'miniLeaderboard':[{'rank':i+1,'fullName':name,'avatarUrl':None,'totalXp':xp,'accuracy':74,'rankTrend':'same','premium':True,'isCurrentUser':i==1} for i,(name,xp) in enumerate([('Jamie Lee',1355),('Alex Morgan',1127),('Sam Taylor',1016)])]}))
 else:base_api(route)

SCREENS=[
 ('dashboard-ivygoo-v2.jpg','/dashboard','.dashboard-target-card'),
 ('reading.webp','/test/reading/reading-roadmap-full-2?mode=simulation','.reading-toolbar'),
 ('listening.webp','/test/listening/ielts-listening-5?mode=practice','.reading-toolbar'),
 ('writing.webp','/ielts/writing/test/writing-full-1','textarea'),
 ('speaking.webp','/ielts/speaking/test/speaking-day-1','.ielts-speaking-workspace'),
 ('mock-ivygoo.jpg','/mock/ielts','.mock-ielts-glass-card, .tl-card, .exam-catalog-card'),
 ('sat-run.webp','/mock/sat/1','.ss-setup'),
 ('sat-arena-ivygoo.jpg','/sat/mocks','.ss-test-card'),
 ('vocab-ivygoo.jpg','/vocabulary','.workspace-main'),
 ('aitutor-ivygoo.jpg','/ai-tutor','main'),
 ('podcast-ivygoo.jpg','/podcast','.workspace-main'),
 ('shadowing-ivygoo.jpg','/shadowing-lab','.workspace-main'),
 ('universities-ivygoo.jpg','/admission/universities','h1'),
]
OUT=Path(os.environ.get('LANDING_CAPTURE_OUT','public/assets/landing'));OUT.mkdir(parents=True,exist_ok=True)
REPORT=Path('tmp/launch-landing-fix/capture');REPORT.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 browser=p.chromium.launch(channel='msedge',headless=True);report=[]
 try:
  for filename,route,ready in SCREENS:
   if os.environ.get('LANDING_CAPTURE_ONLY') and filename not in os.environ['LANDING_CAPTURE_ONLY'].split(','):continue
   ctx=browser.new_context(viewport={'width':1800,'height':1125},reduced_motion='reduce');ctx.route('**/api/**',demo_api)
   if filename=='podcast-ivygoo.jpg':
    ctx.route('https://i.ytimg.com/**',lambda route:route.abort())
    ctx.route('https://img.youtube.com/**',lambda route:route.abort())
   ctx.add_init_script("localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'qa',refreshToken:'qa'},version:0}));localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}));localStorage.setItem('profai:account-data:v1:navy-visual-qa:smarttest-site-time-v1:navy-visual-qa',JSON.stringify(Object.fromEntries(Array.from({length:7},(_,i)=>{let d=new Date();d.setDate(d.getDate()-i);return [d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),[480,180,660,120,60,240,960][i]]}))));".replace('USER',json.dumps(user)))
   page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   if filename=='writing.webp':ctx.add_init_script("history.replaceState({...history.state,usr:{autoStart:true,timerEnabled:true}},'',location.href)")
   page.goto(BASE+route,wait_until='networkidle',timeout=180000)
   if filename=='sat-run.webp':
    page.get_by_role('button',name='Start Practice Mode',exact=True).click();page.wait_for_url('**/run*');page.locator('.sat-exam-viewport').wait_for(timeout=60000);ready='.sat-exam-viewport'
   if filename=='speaking.webp':
    practice=page.get_by_role('button',name='Start Practice',exact=True)
    if practice.count():practice.click()
    else:print('Speaking screen: '+page.locator('body').inner_text()[-1200:],flush=True)
   if filename=='writing.webp' and page.get_by_role('button',name='Start Practice',exact=True).count():
    page.get_by_role('button',name='Start Practice',exact=True).click()
   if filename=='listening.webp' and page.get_by_role('button',name='Play',exact=True).count():page.get_by_role('button',name='Play',exact=True).click()
   page.wait_for_function("[...document.querySelectorAll('.arctic-penguin')].every(e=>e.getClientRects().length===0)",timeout=120000)
   try:page.locator(ready).first.wait_for(timeout=30000)
   except Exception:
    print(page.locator('body').inner_text()[:1800],flush=True);page.screenshot(path=str(REPORT/'capture-failure.png'));raise
   page.evaluate('()=>document.fonts.ready');page.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
   if filename=='podcast-ivygoo.jpg':
    # The real library is useful without depending on a third-party video player
    # or embedding an offline playback failure in a product preview.
    page.locator('#podcast-library').scroll_into_view_if_needed()
    page.evaluate("()=>scrollTo(0,document.querySelector('#podcast-library').getBoundingClientRect().top+scrollY-32)")
    page.wait_for_load_state('networkidle')
    page.locator('.podcast-episode-card img').first.evaluate('e=>e.decode()')
   if page.locator('.companion-dialog').count():page.keyboard.press('Escape')
   assert not errors,(route,errors)
   assert len(page.locator('body').inner_text())>120,route
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),route
   png=page.screenshot();im=Image.open(io.BytesIO(png)).convert('RGB')
   if filename.endswith('.webp'):im.save(OUT/filename,'WEBP',quality=88,method=6)
   else:im.save(OUT/filename,'JPEG',quality=88,optimize=True,progressive=True)
   row={'file':filename,'route':route,'title':page.title(),'heading':page.locator('h1').first.inner_text() if page.locator('h1').count() else '', 'bytes':(OUT/filename).stat().st_size};report.append(row);print(json.dumps(row),flush=True)
   ctx.close()
 finally:
  (REPORT/'screens.json').write_text(json.dumps(report,indent=2),encoding='utf8');browser.close()
