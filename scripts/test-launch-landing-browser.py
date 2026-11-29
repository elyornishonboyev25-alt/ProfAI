"""Browser regressions for catalog -> mode -> setup, save/exit and landing previews."""
import ast,json,re
from pathlib import Path
from playwright.sync_api import sync_playwright

source=ast.parse(Path('scripts/test-midnight-navy-browser.py').read_text(encoding='utf8'));nodes=[]
for node in source.body:
 if isinstance(node,ast.With):break
 nodes.append(node)
exec(compile(ast.Module(body=nodes,type_ignores=[]),'fixtures','exec'))
OUT=Path('tmp/launch-landing-fix/browser');OUT.mkdir(parents=True,exist_ok=True)
AUTH="localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'qa',refreshToken:'qa'},version:0}));localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}))".replace('USER',json.dumps(user))

with sync_playwright() as p:
 browser=p.chromium.launch(channel='msedge',headless=True)
 try:
  for track in ['listening','reading']:
   ctx=browser.new_context(viewport={'width':1702,'height':1026},reduced_motion='reduce');ctx.route('**/api/**',api);ctx.add_init_script(AUTH)
   page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(BASE+f'/ielts/{track}/tests',wait_until='networkidle',timeout=180000)
   card=page.locator('.exam-catalog-card, .tl-card').nth(4);card.wait_for(timeout=120000)
   if card.evaluate('e=>e.tagName')=='BUTTON':card.click()
   else:card.locator('button.tl-launch').click()
   page.locator('.ielts-start-screen').wait_for(timeout=60000)
   assert page.locator('.ip-dialog:visible').count()==0
   assert page.locator('.reading-toolbar').count()==0
   page.screenshot(path=str(OUT/f'{track}-mode-choice.png'))
   page.get_by_role('button',name='Enter Practice Library',exact=True).click();page.locator('.ip-dialog').wait_for()
   for width,height in [(1702,1026),(768,1024),(390,844),(320,740)]:
    page.set_viewport_size({'width':width,'height':height})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(track,width)
    box=page.locator('.ip-dialog').bounding_box();assert box and box['width']<=width,(track,width,box)
    page.screenshot(path=str(OUT/f'{track}-practice-{width}.png'))
   page.set_viewport_size({'width':1702,'height':1026})
   page.get_by_role('button',name='Close test setup',exact=True).click();page.locator('.ip-dialog').wait_for(state='hidden')
   page.get_by_role('button',name='Enter Practice Library',exact=True).click()
   if track=='reading':page.get_by_role('spinbutton',name='Reading practice time in minutes').fill('23')
   page.get_by_role('button',name='Start Training Session',exact=True).click();page.locator('.reading-toolbar').first.wait_for()
   if page.get_by_role('button',name='Play',exact=True).count():page.get_by_role('button',name='Play',exact=True).click()
   page.locator('.reading-toolbar button[title="Exit"]').click()
   dialog=page.get_by_role('alertdialog');dialog.wait_for();assert 'Save and exit?' in dialog.inner_text()
   primary=dialog.get_by_role('button',name='Save & exit',exact=True)
   material=primary.evaluate('e=>getComputedStyle(e).backgroundImage');assert 'linear-gradient' in material
   for red,green,blue in re.findall(r'rgb\((\d+), (\d+), (\d+)\)',material):assert int(red)<=int(blue),material
   shadow=dialog.evaluate('e=>getComputedStyle(e).boxShadow');assert 'rgb(255, 255, 255) 0px 0px' not in shadow,shadow
   page.screenshot(path=str(OUT/f'{track}-save-exit.png'))
   dialog.get_by_role('button',name='Continue test',exact=True).click();dialog.wait_for(state='hidden');page.locator('.reading-toolbar').first.wait_for()
   page.locator('.reading-toolbar button[title="Exit"]').click();page.get_by_role('button',name='Save & exit',exact=True).click();page.wait_for_url('**/ielts/**')
   assert not errors,errors
   ctx.close()
  # An explicit Simulation choice keeps the existing direct launch.
  ctx=browser.new_context(viewport={'width':1702,'height':1026},reduced_motion='reduce');ctx.route('**/api/**',api);ctx.add_init_script(AUTH);page=ctx.new_page()
  page.goto(BASE+'/ielts/listening/tests',wait_until='networkidle');card=page.locator('.exam-catalog-card, .tl-card').first;card.wait_for()
  if card.evaluate('e=>e.tagName')=='BUTTON':card.click()
  else:card.locator('button.tl-launch').click()
  page.locator('.ielts-start-screen').wait_for()
  page.get_by_role('button',name='Launch Final Simulation',exact=True).click();page.locator('.reading-toolbar').first.wait_for();assert page.locator('.ip-dialog').count()==0;ctx.close()
  guest=browser.new_context(viewport={'width':1632,'height':964},reduced_motion='reduce');guest.route('**/api/**',api)
  guest.add_init_script("localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');sessionStorage.setItem('smarttest-launch-gift-guest-seen','1')")
  public=guest.new_page();public.goto(BASE+'/',wait_until='networkidle',timeout=180000)
  public.locator('.lx-hero .lx-browser-view img').wait_for()
  images=public.locator('.lx-browser-view img')
  for index in range(images.count()):
   img=images.nth(index);img.scroll_into_view_if_needed();img.evaluate('e=>e.decode()')
   assert 'v=20261129-arctic' in img.get_attribute('src')
   assert img.evaluate('e=>e.naturalWidth===1800&&e.naturalHeight===1125')
  for width,height in [(1632,964),(768,1024),(390,844)]:
   public.set_viewport_size({'width':width,'height':height});public.evaluate('scrollTo(0,0)')
   assert public.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
   public.screenshot(path=str(OUT/f'landing-{width}.png'))
  media=browser.new_context(viewport={'width':1632,'height':964},reduced_motion='reduce');media.route('**/api/**',api);media.add_init_script(AUTH)
  media.route('https://i.ytimg.com/**',lambda route:route.abort());media.route('https://img.youtube.com/**',lambda route:route.abort())
  podcast=media.new_page();podcast.goto(BASE+'/podcast',wait_until='networkidle',timeout=180000)
  cover=podcast.locator('.podcast-episode-card img').first;cover.scroll_into_view_if_needed()
  cover.evaluate('e=>e.decode()')
  assert cover.evaluate("e=>e.currentSrc.endsWith('/assets/podcast/episode-fallback.svg')&&e.naturalWidth===960"),cover.get_attribute('src')
  media.close()
  print('PASS: Listening/Reading real catalog entry -> mode choice -> Practice settings; four setup widths; close/reopen; explicit start; navy Save & exit and cancel/confirm; direct Simulation; versioned 1800x1125 landing previews and three landing widths.')
 finally:browser.close()
