"""Responsive page capture with synthetic fixtures and completed-loading checks."""
import ast,json,os,re,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
source=ast.parse(Path('scripts/test-midnight-navy-browser.py').read_text(encoding='utf8'))
nodes=[]
for node in source.body:
 if isinstance(node,ast.With):break
 nodes.append(node)
exec(compile(ast.Module(body=nodes,type_ignores=[]),'fixtures','exec'))
phase=sys.argv[1] if len(sys.argv)>1 else 'after';OUT=Path(os.environ.get('ARCTIC_QA_OUT',str(Path('tmp/arctic-brand')/phase)));OUT.mkdir(exist_ok=True,parents=True)
selectors=['.liquid-sidebar','.liquid-sidebar-heading','.brand-logo','.workspace-main','.dashboard-target-card','.dashboard-stat-card','.dashboard-glass-card','.tl-card','.ss-mock-card','.auth-cinema-shell','.auth-cinema-tabs']
with sync_playwright() as p:
 browser=p.chromium.launch(channel='msedge',headless=True);context=browser.new_context(viewport={'width':1600,'height':945},reduced_motion='reduce')
 context.route('**/api/**',api)
 context.add_init_script("localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'qa',refreshToken:'qa'},version:0}))".replace('USER',json.dumps(user)))
 context.add_init_script("localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}))")
 page=context.new_page();errors=[];rows=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(BASE+'/dashboard',wait_until='domcontentloaded',timeout=180000);page.wait_for_selector('.dashboard-target-card',timeout=180000)
 def visit(route,width,height):
  page.set_viewport_size({'width':width,'height':height});page.evaluate("r=>{history.pushState(null,'',r);dispatchEvent(new PopStateEvent('popstate'))}",route)
  try:page.wait_for_load_state('networkidle',timeout=6000)
  except Exception:pass
  page.wait_for_timeout(250)
  # Lazy catalogs can finish after the network becomes briefly idle. Wait for
  # their actual content so a loading screenshot cannot count as a page review.
  page.wait_for_function("[...document.querySelectorAll('.brand-page-loader')].every(e=>e.getClientRects().length===0)",timeout=180000)
  if route=='/ielts/tests':page.locator('.tl-card, .exam-catalog-card').first.wait_for(timeout=180000)
  if route=='/sat/mocks':page.locator('.ss-test-card').first.wait_for(timeout=180000)
  if page.locator('.companion-dialog').count():page.keyboard.press('Escape');page.wait_for_timeout(100)
  boxes=page.evaluate("selectors=>Object.fromEntries(selectors.map(s=>[s,[...document.querySelectorAll(s)].slice(0,8).map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})]))",selectors)
  state=inspect(page);state.update(route=route,height=height,boxes=boxes,errors=list(errors));errors.clear();rows.append(state)
  name=re.sub(r'[^a-zA-Z0-9]+','-',route).strip('-') or 'home';page.screenshot(path=str(OUT/f'{name}-{width}.png'))
  print(json.dumps({'phase':phase,'route':route,'width':width,'overflow':state['overflow'],'errors':state['errors']}),flush=True)
 try:
  routes=MAJOR if phase=='after' else ['/dashboard','/ielts/tests','/sat/mocks']
  if os.environ.get('ARCTIC_QA_QUICK')=='1':VIEWPORTS=[(1600,945),(390,844)];ROUTES=[]
  for route in routes:
   for width,height in VIEWPORTS:visit(route,width,height)
  if phase=='after':
   for route in ROUTES:visit(route,1600,945)
  guest=browser.new_context(viewport={'width':1600,'height':945},reduced_motion='reduce');guest.route('**/api/**',api);public=guest.new_page()
  for route in ['/','/login','/register']:
   for width,height in [(1600,945),(390,844)]:
    public.set_viewport_size({'width':width,'height':height});public.goto(BASE+route,wait_until='networkidle',timeout=90000)
    row=inspect(public);row.update(route=route,public=True,height=height,boxes={});rows.append(row);public.screenshot(path=str(OUT/f'public-{route.strip("/") or "home"}-{width}.png'))
 finally:
  (OUT/'results.json').write_text(json.dumps(rows,indent=2),encoding='utf8');browser.close()
 failures=[r for r in rows if r['overflow'] or r.get('errors')];print(f'{phase}: {len(rows)} states; {len(failures)} failures',flush=True)
 if failures:sys.exit(1)
