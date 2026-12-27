"""Exercise the new public and signed-in welcome routes with an isolated account/API."""
import ast
import json
import os
from datetime import datetime, timezone, timedelta
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

nodes=[]
for node in ast.parse(Path('scripts/test-midnight-navy-browser.py').read_text(encoding='utf8')).body:
    if isinstance(node,ast.With): break
    nodes.append(node)
exec(compile(ast.Module(body=nodes,type_ignores=[]),'fixtures','exec'))
BASE=os.environ.get('WELCOME_QA_URL','http://127.0.0.1:5189')
OUT=Path('tmp/welcome-launch-qa'); OUT.mkdir(parents=True,exist_ok=True)
access.update(active=False,kind='FREE',tier='FREE')
user.update(role='USER',premium=False,canJoinClass=False,canCreateClass=False)
state={'bonusClaimedAt':None,'freeResource':None,'freeCompletedAt':None,'targetExam':'IELTS','feedback':None,'shown':False}
def now(): return datetime.now(timezone.utc).isoformat()
def mocked(route):
    path=urlparse(route.request.url).path.split('/api/v1')[-1]
    if path=='/billing/welcome': payload={**state,'serverNow':now()}
    elif path=='/billing/welcome/claim':
        state['bonusClaimedAt']=state['bonusClaimedAt'] or now(); payload={'bonusClaimedAt':state['bonusClaimedAt'],'percent':50,'serverNow':now()}
    elif path=='/billing/plans': payload={'providers':[{'code':'CLICK','enabled':True}]}
    elif path=='/billing/welcome/feedback/prompt':
        payload={'show':not state['shown']};state['shown']=True
    elif path=='/billing/welcome/feedback':
        state['feedback']=route.request.post_data_json;payload={'saved':True}
    elif path=='/billing/account': payload={'canJoinClass':False,'canCreateClass':False,'tier':'FREE','access':access,'subscriptions':[],'orders':[],'welcome':state}
    elif path=='/auth/activity/heartbeat': payload={'ok':True,'status':'active'}
    elif path=='/billing/access': payload={'unlocked':False,'tier':'FREE'}
    else: return api(route)
    route.fulfill(status=200,content_type='application/json',body=json.dumps(payload))

with sync_playwright() as p:
    browser=p.chromium.launch(channel='msedge',headless=True)
    context=browser.new_context(viewport={'width':1280,'height':800},reduced_motion='reduce')
    context.route('**/api/**',mocked)
    context.route('https://www.googletagmanager.com/**',lambda r:r.abort())
    context.route_web_socket('**',lambda s:None)
    context.add_init_script("""localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}));localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'qa',refreshToken:'qa'},version:0}));""".replace('USER',json.dumps(user)))
    page=context.new_page(); errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    try:
        page.goto(BASE+'/welcome',wait_until='domcontentloaded',timeout=120000)
        page.get_by_role('button',name='Spin',exact=True).click(timeout=120000)
        page.get_by_text('50% OFF',exact=True).wait_for()
        page.screenshot(path=str(OUT/'bonus-desktop.png'))
        page.get_by_role('button',name='Claim my discount').click()
        page.wait_for_url('**/premium?welcome=1')
        page.locator('.launch-countdown').wait_for()
        assert page.locator('.launch-price-card').count()==4
        for amount in ['105 000','180 000','480 000']:
            assert amount in page.locator('.launch-price-grid').inner_text()
        original_claim=state['bonusClaimedAt']
        page.reload(wait_until='domcontentloaded');page.locator('.launch-countdown').wait_for(timeout=120000)
        assert state['bonusClaimedAt']==original_claim
        page.screenshot(path=str(OUT/'plans-desktop.png'))
        # After ten minutes every new cycle has an eight-minute duration.
        state['bonusClaimedAt']=(datetime.now(timezone.utc)-timedelta(seconds=600+480+3)).isoformat()
        page.reload(wait_until='domcontentloaded')
        page.locator('.launch-countdown').wait_for(timeout=120000)
        minutes,seconds=map(int,page.locator('.launch-countdown').inner_text().split(':'))
        assert 450 <= minutes*60+seconds <= 477, (minutes,seconds)
        page.set_viewport_size({'width':390,'height':844})
        page.screenshot(path=str(OUT/'plans-mobile.png'))
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
        page.get_by_role('link',name='Continue free').click()
        page.locator('.launch-trial-grid button').first.wait_for()
        assert page.locator('.launch-trial-grid button').count()==4
        page.screenshot(path=str(OUT/'free-mobile.png'))
        page.evaluate("window.dispatchEvent(new CustomEvent('ivygoo:exam-completed',{detail:{resource:'test:reading:reading-roadmap-full-1',title:'IELTS Reading'}}))")
        page.get_by_role('dialog',name='How was your IvyGoo experience?').wait_for()
        page.get_by_role('button',name='5 stars',exact=True).click()
        page.locator('.launch-rating-comment textarea').fill('Clear test interface.')
        page.screenshot(path=str(OUT/'rating-mobile.png'))
        page.get_by_role('button',name='Send feedback').click()
        page.locator('.launch-rating-card').wait_for(state='hidden')
        assert state['feedback']=={'rating':5,'comment':'Clear test interface.'}
        page.evaluate("window.dispatchEvent(new CustomEvent('ivygoo:exam-completed',{detail:{resource:'test:writing:writing-full-1',title:'IELTS Writing'}}))")
        page.wait_for_timeout(500)
        assert not page.locator('.launch-rating-card').count()
        assert not errors,errors
        print('PASS: bonus > claim > plans > reload > IELTS free trial > one-time rating; desktop/mobile screenshots saved')
    finally: browser.close()
