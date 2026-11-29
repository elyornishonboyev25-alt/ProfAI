"""Real-layout regression: Study tools never displaces the sidebar chrome."""
import ast,json
from pathlib import Path
from playwright.sync_api import sync_playwright

tree=ast.parse(Path('scripts/test-midnight-navy-browser.py').read_text(encoding='utf8'));nodes=[]
for n in tree.body:
 if isinstance(n,ast.With):break
 nodes.append(n)
exec(compile(ast.Module(body=nodes,type_ignores=[]),'fixtures','exec'))
OUT=Path('tmp/sidebar-tools/browser');OUT.mkdir(parents=True,exist_ok=True)
AUTH="localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'qa',refreshToken:'qa'},version:0}));localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}))".replace('USER',json.dumps(user))
MEASURE="""()=>{const nav=document.querySelector('.liquid-nav');return {scroll:nav.scrollTop,boxes:[...document.querySelectorAll('.liquid-sidebar-heading,.liquid-nav-item,.liquid-secondary-nav summary,.liquid-sidebar-footer')].map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})}}"""
def unchanged(before,after):
 assert abs(before['scroll']-after['scroll'])<1,(before,after)
 assert len(before['boxes'])==len(after['boxes'])
 assert all(abs(a-b)<1 for one,two in zip(before['boxes'],after['boxes']) for a,b in zip(one,two)),(before,after)

with sync_playwright() as p:
 browser=p.chromium.launch(channel='msedge',headless=True)
 try:
  ctx=browser.new_context(viewport={'width':1632,'height':964},reduced_motion='reduce');ctx.route('**/api/**',api);ctx.add_init_script(AUTH)
  page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  for route in ['/dashboard','/ielts/tests','/sat/mocks']:
   page.goto(BASE+route,wait_until='networkidle',timeout=120000);page.locator('.liquid-secondary-nav summary').wait_for()
   for width,height in [(1632,964),(1280,1248),(1280,800),(1024,640),(1440,600)]:
    page.set_viewport_size({'width':width,'height':height})
    details=page.locator('.liquid-secondary-nav');summary=details.locator('summary')
    if details.get_attribute('open') is not None:summary.click()
    summary.scroll_into_view_if_needed();before=page.evaluate(MEASURE)
    summary.click();assert details.get_attribute('open') is not None
    unchanged(before,page.evaluate(MEASURE))
    page.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    unchanged(before,page.evaluate(MEASURE))
    links=details.locator('a')
    assert links.count()==4
    assert links.evaluate_all('es=>es.every(e=>e.clientHeight>=44&&parseFloat(getComputedStyle(e).fontSize)>=14)')
    assert links.evaluate_all('es=>es.every(e=>e.scrollWidth<=e.clientWidth+1)')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    page.screenshot(path=str(OUT/f'{route.strip("/").replace("/","-")}-{width}-{height}.png'))
    summary.press('Space');assert details.get_attribute('open') is None
    unchanged(before,page.evaluate(MEASURE))
   page.get_by_role('button',name='Collapse sidebar',exact=True).click()
   assert page.locator('.liquid-sidebar-collapsed').count()==1
   page.get_by_role('button',name='Expand sidebar',exact=True).click()
   assert page.locator('.liquid-sidebar-collapsed').count()==0
  summary=page.locator('.liquid-secondary-nav summary');summary.scroll_into_view_if_needed();summary.press('Enter')
  page.locator('.liquid-secondary-nav a[href="/academic-skills"]').click();page.wait_for_url('**/academic-skills')
  assert not errors,errors
  print('PASS: Study tools opens/closes by mouse/keyboard without moving brand, primary links, summary or account footer; 44px tools with readable type; five screen sizes across Dashboard/IELTS/SAT; inner scrolling, link navigation and rail collapse remain usable.')
 finally:browser.close()
