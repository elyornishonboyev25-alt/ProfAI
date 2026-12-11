"""Exercise real startup/route requests, responsive geometry and recovery.

Local synthetic fixtures only. Screenshots are excluded from source commits.
"""
import ast
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright

tree = ast.parse(Path('scripts/test-midnight-navy-browser.py').read_text(encoding='utf8'))
nodes = []
for node in tree.body:
 if isinstance(node, ast.With): break
 nodes.append(node)
fixture = {}
exec(compile(ast.Module(body=nodes,type_ignores=[]),'fixtures','exec'),fixture)
BASE = fixture['BASE']
OUT = Path('output/playwright/brand-refresh/loading')
OUT.mkdir(parents=True, exist_ok=True)
AUTH = "localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'qa',refreshToken:'qa'},version:0}));localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}))".replace('USER',json.dumps(fixture['user']))

class Payload:
 def __init__(self,request): self.request=request; self.arguments={}
 def fulfill(self,**arguments): self.arguments=arguments

async def fixtures(route):
 captured=Payload(route.request)
 fixture['api'](captured)
 await route.fulfill(**captured.arguments)

async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(channel='msedge',headless=True)
  async def context():
   ctx=await browser.new_context(viewport={'width':1600,'height':945},reduced_motion='reduce')
   await ctx.route('**/api/**',fixtures)
   await ctx.add_init_script(AUTH)
   return ctx
  try:
   ctx=await context(); page=await ctx.new_page(); release=asyncio.Event()
   async def hold_main(route):
    await release.wait(); await route.continue_()
   await page.route('**/src/main.tsx*',hold_main)
   await page.goto(BASE+'/dashboard',wait_until='commit',timeout=180000)
   await page.locator('#profai-boot .brand-loading-icon').wait_for()
   await page.wait_for_function("[...document.querySelectorAll('#profai-boot img')].every(i=>i.complete&&i.naturalWidth>0)")
   geometry=[]
   for width,height in [(1920,1080),(1600,945),(1440,900),(1280,800),(768,1024),(390,844)]:
    await page.set_viewport_size({'width':width,'height':height})
    box=await page.locator('.brand-loading-composition').bounding_box()
    assert abs(box['x']+box['width']/2-width/2)<1
    assert abs(box['y']+box['height']/2-height/2)<1
    assert box['width']==(136 if width<=480 else 150)
    assert await page.locator('.brand-loading-icon').evaluate('e=>getComputedStyle(e).animationName')=='none'
    assert await page.locator('.brand-loading-fill').evaluate('e=>getComputedStyle(e).animationName')=='none'
    await page.screenshot(path=str(OUT/f'startup-{width}.png'))
    geometry.append({'width':width,'height':height,'composition':box})
   (OUT/'geometry.json').write_text(json.dumps(geometry,indent=2),encoding='utf8')
   print('PASS: six centered startup sizes and reduced motion',flush=True)
   release.set()
   await page.wait_for_selector('.dashboard-target-card',state='attached',timeout=180000)
   assert await page.locator('#profai-boot').count()==0
   print('PASS: real startup request release',flush=True)
   await ctx.close()

   ctx=await context(); page=await ctx.new_page(); release=asyncio.Event()
   async def hold_dashboard(route):
    await release.wait(); await route.continue_()
   await page.route('**/src/pages/Dashboard.tsx*',hold_dashboard)
   await page.goto(BASE+'/dashboard',wait_until='commit',timeout=180000)
   await page.locator('.brand-page-loader:visible').wait_for(timeout=120000)
   print('PASS: real route pending boundary',flush=True)
   assert await page.locator('[role=status]:visible').count()==1
   assert await page.locator('[aria-valuenow]').count()==0
   await page.screenshot(path=str(OUT/'route-pending.png'))
   await page.emulate_media(reduced_motion='no-preference')
   assert await page.locator('.brand-loading-fill:visible').evaluate('e=>getComputedStyle(e).animationDuration')=='1.4s'
   assert await page.locator('.brand-loading-icon:visible').evaluate('e=>getComputedStyle(e).animationName')=='none'
   release.set()
   await page.wait_for_selector('.dashboard-target-card',timeout=120000)
   assert await page.locator('.brand-page-loader:visible').count()==0
   await page.emulate_media(reduced_motion='reduce')
   await page.locator('.liquid-sidebar .brand-logo-artwork').evaluate('i=>i.decode()')
   await page.screenshot(path=str(OUT/'sidebar-expanded.png'))
   await page.get_by_role('button',name='Collapse sidebar',exact=True).click()
   assert await page.locator('.liquid-sidebar .brand-mark').is_visible()
   assert await page.locator('.liquid-sidebar .brand-logo:visible').count()==0
   mark=await page.locator('.liquid-sidebar .brand-mark').bounding_box()
   toggle=await page.get_by_role('button',name='Expand sidebar',exact=True).bounding_box()
   assert mark['y']>=toggle['y'] and mark['y']+mark['height']<=toggle['y']+toggle['height']
   await page.screenshot(path=str(OUT/'sidebar-collapsed.png'))
   await page.get_by_role('button',name='Expand sidebar',exact=True).click()
   await page.evaluate("document.documentElement.classList.add('dark')")
   assert await page.locator('.liquid-sidebar .brand-logo-artwork').is_visible()
   await page.screenshot(path=str(OUT/'dashboard-dark.png'))
   for size in (16,32,48):
    href=await page.locator(f'link[rel=icon][sizes="{size}x{size}"]').get_attribute('href')
    response=await ctx.request.get(BASE+href)
    assert response.status==200 and await response.body()==Path(f'public/favicon-{size}x{size}.png').read_bytes()
   await ctx.close()

   ctx=await context(); page=await ctx.new_page()
   await ctx.add_init_script("sessionStorage.setItem('profai:boot-recovery-attempt',String(Date.now()))")
   await page.route('**/src/main.tsx*',lambda route:route.abort())
   await page.goto(BASE+'/dashboard',wait_until='domcontentloaded',timeout=180000)
   await page.get_by_role('button',name='Try again',exact=True).wait_for(timeout=20000)
   assert await page.locator('#profai-boot').get_attribute('aria-busy')=='false'
   assert not await page.locator('.brand-loading-track').is_visible()
   await page.screenshot(path=str(OUT/'startup-error-retry.png'))
   await ctx.close()
   (OUT/'geometry.json').write_text(json.dumps(geometry,indent=2),encoding='utf8')
   print('PASS: six centered startup sizes, genuine lazy-route release, one status, stable logo, reduced motion, sidebar variants, PNG responses, startup failure/retry.')
  finally:
   await browser.close()

if __name__=='__main__': asyncio.run(main())
