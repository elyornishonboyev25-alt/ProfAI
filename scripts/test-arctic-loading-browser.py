"""Exercise genuine pending requests, reduced motion, failures and icon wiring.

Run against the local Vite app with the isolated Playwright/Edge Python toolchain.
API fixtures and account state are confined to disposable browser contexts.
"""
import ast,asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright

# Reuse the existing synthetic-account fixtures without executing its test run.
tree=ast.parse(Path('scripts/test-midnight-navy-browser.py').read_text(encoding='utf8'));fixture_nodes=[]
for node in tree.body:
 if isinstance(node,ast.With):break
 fixture_nodes.append(node)
fixture={};exec(compile(ast.Module(body=fixture_nodes,type_ignores=[]),'navy-fixtures','exec'),fixture)
BASE=fixture['BASE'];USER=fixture['user'];OUT=Path('tmp/arctic-brand/loading');OUT.mkdir(parents=True,exist_ok=True)
AUTH="localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'qa',refreshToken:'qa'},version:0}))".replace('USER',json.dumps(USER))

class Payload:
 def __init__(self,request):self.request=request;self.arguments={}
 def fulfill(self,**arguments):self.arguments=arguments

async def fixtures(route):
 captured=Payload(route.request);fixture['api'](captured);await route.fulfill(**captured.arguments)

async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(channel='msedge',headless=True)
  async def context():
   ctx=await browser.new_context(viewport={'width':1600,'height':945},reduced_motion='reduce');await ctx.route('**/api/**',fixtures);await ctx.add_init_script(AUTH);return ctx
  try:
   ctx=await context();page=await ctx.new_page();release=asyncio.Event();started=asyncio.Event()
   async def hold_main(route):started.set();await release.wait();await route.continue_()
   await page.route('**/src/main.tsx*',hold_main)
   await page.goto(BASE+'/dashboard',wait_until='commit',timeout=180000);await asyncio.wait_for(started.wait(),60)
   await page.locator('#profai-boot').wait_for();await page.screenshot(path=str(OUT/'startup.png'))
   assert (await page.locator('.profai-boot-logo').get_attribute('src')).startswith('/brand/ivygoo-loader.svg')
   assert await page.locator('[role=progressbar]').count()==0
   release.set();await page.wait_for_selector('.dashboard-target-card',timeout=180000)
   assert await page.locator('#profai-boot').count()==0
   await ctx.close()
   ctx=await context();page=await ctx.new_page();release=asyncio.Event();started=asyncio.Event()
   async def hold_dashboard(route):started.set();await release.wait();await route.continue_()
   await page.route('**/src/pages/Dashboard.tsx*',hold_dashboard)
   await page.goto(BASE+'/dashboard',wait_until='domcontentloaded',timeout=180000);await asyncio.wait_for(started.wait(),120)
   await page.locator('.arctic-penguin:visible').first.wait_for(timeout=120000)
   visible=page.locator('.arctic-penguin:visible')
   assert await visible.count()==1
   assert await visible.first.locator('.arctic-penguin-body').evaluate('e=>getComputedStyle(e).animationName')=='none'
   assert await page.locator('[role=progressbar]').count()==0
   await page.screenshot(path=str(OUT/'route-pending-reduced.png'))
   await page.emulate_media(reduced_motion='no-preference')
   assert await visible.first.locator('.arctic-penguin-body').evaluate('e=>getComputedStyle(e).animationDuration')=='1.6s'
   await page.screenshot(path=str(OUT/'route-pending-motion.png'))
   release.set();await page.wait_for_selector('.dashboard-target-card',timeout=120000)
   assert await page.locator('.arctic-penguin:visible').count()==0
   if await page.locator('.companion-dialog').count():await page.keyboard.press('Escape')
   icon=await page.locator('link[rel=icon][type="image/png"]').get_attribute('href');response=await ctx.request.get(BASE+icon)
   assert response.status==200 and await response.body()==Path('public/brand/ivygoo-app-icon-master.png').read_bytes()
   await page.evaluate("document.documentElement.classList.add('dark')")
   assert await page.locator('.liquid-sidebar .brand-logo-artwork--light').is_visible()
   assert not await page.locator('.liquid-sidebar .brand-logo-artwork:not(.brand-logo-artwork--light)').is_visible()
   await page.screenshot(path=str(OUT/'dashboard-dark.png'));await ctx.close()
   ctx=await context();page=await ctx.new_page();failing=True
   async def dashboard_api(route):
    if failing:await route.fulfill(status=500,content_type='application/json',body=json.dumps({'message':'Local QA unavailable'}))
    else:await fixtures(route)
   await ctx.route('**/api/v1/dashboard/overview*',dashboard_api)
   await page.goto(BASE+'/dashboard',wait_until='domcontentloaded',timeout=180000)
   await page.get_by_role('alert').filter(has_text='Dashboard data could not refresh').wait_for(timeout=120000)
   if await page.locator('.companion-dialog').count():await page.keyboard.press('Escape')
   assert await page.locator('.arctic-penguin').count()==0
   await page.screenshot(path=str(OUT/'data-error.png'))
   # The existing install offer may appear five seconds into a new visit.
   # Dismiss its modal before exercising the underlying retry action.
   try:
    await page.locator('.companion-dialog').wait_for(timeout=6500)
    await page.keyboard.press('Escape')
   except Exception:pass
   failing=False
   await page.get_by_role('button',name='Try again',exact=True).click()
   await page.get_by_role('alert').filter(has_text='Dashboard data could not refresh').wait_for(state='detached',timeout=30000)
   print('PASS: genuine startup and lazy-route loading; immediate release; one accessible status; no fake progress; reduced motion and 1.6s gait; favicon response; dark logo; data failure and retry.')
  finally:await browser.close()

if __name__=='__main__':asyncio.run(main())
