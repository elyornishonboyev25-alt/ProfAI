"""Verify the published mock catalog with a synthetic account and intercepted API."""
import ast,json,os
from pathlib import Path
from playwright.sync_api import sync_playwright

tree=ast.parse(Path('scripts/test-midnight-navy-browser.py').read_text(encoding='utf8'))
nodes=[]
for node in tree.body:
 if isinstance(node,ast.With):break
 nodes.append(node)
exec(compile(ast.Module(body=nodes,type_ignores=[]),'catalog-fixtures','exec'))
OUT=Path('tmp/mock-catalog-browser');OUT.mkdir(parents=True,exist_ok=True)
AUTH="localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'qa',refreshToken:'qa'},version:0}));localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}))".replace('USER',json.dumps(user))
with sync_playwright() as p:
 browser=p.chromium.launch(channel='msedge',headless=True)
 try:
  ctx=browser.new_context(viewport={'width':1600,'height':1000},reduced_motion='reduce');ctx.route('**/api/**',api);ctx.add_init_script(AUTH)
  page=ctx.new_page();errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
  page.goto(BASE+'/ielts/tests#mocks',wait_until='networkidle',timeout=180000)
  page.locator('.tl-fullmock-card').first.wait_for(timeout=120000)
  assert page.locator('.tl-stats strong').first.inner_text()=='71'
  assert '44 Cambridge mocks and 27 independent' in page.locator('.tl-mock-collections p').inner_text()
  assert page.locator('.tl-mock-source').first.inner_text()=='Cambridge IELTS 11 · Test 1'
  page.screenshot(path=str(OUT/'catalog-desktop.png'))
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  page.get_by_role('button',name='Cambridge IELTS 11–21').click()
  page.get_by_label('Cambridge books',exact=True).select_option('21')
  assert page.locator('.tl-fullmock-card').count()==4
  assert all('Cambridge IELTS 21' in x for x in page.locator('.tl-mock-source').all_text_contents())
  page.screenshot(path=str(OUT/'cambridge21-desktop.png'))
  # Covers remain within the existing 30-image library even for mock 71.
  for image in page.locator('.tl-card-landscape').all():
   assert image.evaluate('(img)=>img.complete&&img.naturalWidth>0')
  page.get_by_role('button',name='Independent',exact=False).filter(has=page.locator('b')).click()
  assert page.locator('.tl-status-bar button').first.locator('b').inner_text()=='27'
  page.get_by_role('button',name='All mocks',exact=False).click()
  page.get_by_role('button',name='Free',exact=False).filter(has=page.locator('b')).click()
  assert page.locator('.tl-fullmock-card').count()==5
  # Source filters compose with search and reset their book selection.
  page.get_by_role('button',name='All Practices',exact=False).click()
  search=page.get_by_role('searchbox',name='Search tests',exact=True)
  search.fill('Cambridge IELTS 21');page.wait_for_timeout(400)
  assert page.locator('.tl-fullmock-card').count()==4
  search.fill('no-such-mock');page.wait_for_timeout(400)
  assert page.locator('.tl-empty').is_visible()
  page.locator('.tl-empty').get_by_role('button',name='Reset filters').click()
  for width,height in [(390,844),(768,1024)]:
   page.set_viewport_size({'width':width,'height':height});page.wait_for_timeout(300)
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   page.screenshot(path=str(OUT/f'catalog-{width}.png'))
  page.set_viewport_size({'width':1600,'height':1000})
  page.get_by_role('button',name='Start Full Mock 1',exact=True).click()
  page.locator('.mock-run-page').wait_for(timeout=60000)
  assert 'Cambridge IELTS 11' in page.locator('.mock-run-page').inner_text()
  page.screenshot(path=str(OUT/'mock-detail.png'))
  # The real first runner opens the Cambridge source, with full mock identity retained.
  assert not errors,errors
  print(json.dumps({'available':71,'cambridge':44,'independent':27,'free':5,'desktop_mobile_overflow':False,'errors':errors}))
 finally:browser.close()
