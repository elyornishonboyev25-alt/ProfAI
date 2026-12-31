"""Check real study routes against the local synthetic-account fixture."""
import ast
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

fixture = Path('scripts/test-midnight-navy-browser.py')
nodes = []
for node in ast.parse(fixture.read_text(encoding='utf8')).body:
    if isinstance(node, ast.With):
        break
    nodes.append(node)
exec(compile(ast.Module(body=nodes, type_ignores=[]), 'fixtures', 'exec'))
user.update(role='USER')
auth = {'state': {'user': user, 'accessToken': 'qa', 'refreshToken': 'qa'}, 'version': 0}
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROME_BIN'))
    context = browser.new_context(reduced_motion='reduce')
    context.route('**/api/**', api)
    context.route_web_socket('**', lambda socket: None)
    context.add_init_script("""
        localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify(AUTH))
        localStorage.setItem('profai-language','en')
        localStorage.setItem('profai-language-source','user')
        localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}))
    """.replace('AUTH', json.dumps(auth)))
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(BASE+'/dashboard', wait_until='domcontentloaded', timeout=90000)
    page.locator('.sn-side').wait_for(timeout=90000)
    page.set_default_timeout(12000)
    nav = page.locator('.sn-side nav')
    for width,height in [(1632,964),(1280,720),(1280,568),(1024,640),(768,1024)]:
        page.set_viewport_size(dict(width=width, height=height))
        page.locator('.sn-side[data-compact='+str(width<1100).lower()+']').wait_for()
        size = nav.evaluate('el => [el.clientHeight,el.scrollHeight,el.scrollWidth,el.clientWidth]')
        print(width, height, size)
        assert size[0]+1 >= size[1] and size[2] <= size[3]+1
        for path in ['community','learning-center','leaderboard']:
            nav.locator('a[href="/'+path+'"]').wait_for()
        assert not nav.locator('a[href="/account"]').count()
    page.set_viewport_size(dict(width=1366,height=768))
    page.locator('.sn-side[data-compact=false]').wait_for()
    classes = nav.locator('a[href="/learning-center"]')
    for group, count in [('skills',4),('admission',4),('calculators',4),('ielts',2),('sat',4)]:
        before = classes.bounding_box()
        nav.locator('[aria-controls="rail-'+group+'"]').press('Enter')
        links = nav.locator('#rail-'+group+' a')
        links.first.wait_for()
        assert links.count() == count and before == classes.bounding_box()
        page.keyboard.press('Escape')
        links.first.wait_for(state='hidden')
    page.keyboard.press('Control+k')
    page.keyboard.type('Reading')
    nav.locator('a[href="/tools/reading-band"]').wait_for()
    page.keyboard.press('Escape')
    classes.click()
    page.locator('.lc-portal-main').wait_for()
    nav.locator('a[href="/leaderboard"]').click()
    page.locator('.leaderboard-studio').wait_for()
    page.set_viewport_size(dict(width=390,height=844))
    page.locator('.sn-mobile>button').click()
    page.locator('.sn-drawer [aria-controls=drawer-skills]').click()
    page.locator('#drawer-skills a[href="/vocabulary"]').click()
    page.locator('.vocabulary-arena').wait_for()
    assert not page.locator('.sn-drawer[open], .ic-head').count()
    assert not page.locator('nav a[href="/owner"]').count()
    page.goto(BASE+'/owner', wait_until='domcontentloaded')
    page.wait_for_url(BASE+'/dashboard')
    assert not page.locator('.owner-dashboard').count()

    # The server grants access based on the saved identity, not the role label.
    user.update(nickname='erkinov')
    context.route('**/api/**/owner/**', lambda route: route.fulfill(status=503, json={'message':'Offline'}))
    page.reload(wait_until='domcontentloaded')
    page.locator('.sn-mobile>button').click()
    page.locator('.sn-drawer nav a[href="/owner"]').click()
    page.locator('.owner-dashboard h1').wait_for()
    page.set_viewport_size(dict(width=1366, height=768))
    nav.locator('a[href="/owner"][aria-current="page"]').wait_for()
    for width,height in [(1440,920),(1280,720),(1280,568),(1024,640),(768,1024)]:
        page.set_viewport_size(dict(width=width,height=height))
        page.locator('.sn-side[data-compact='+str(width<1100).lower()+']').wait_for()
        size = nav.evaluate('el => [el.clientHeight,el.scrollHeight]')
        print('Owner',width, height, size)
        assert size[0]+1 >= size[1]
    page.set_viewport_size(dict(width=1366, height=768))
    page.locator('.sn-side[data-compact=false]').wait_for()
    nav.locator('a[href="/dashboard"]').click()
    nav.locator('a[href="/dashboard"][aria-current="page"]').wait_for()
    page.keyboard.press('Control+k')
    page.keyboard.type('Owner')
    page.locator('.sn-side .sn-found a[href="/owner"]').click()
    page.locator('.owner-dashboard h1').wait_for()
    assert not errors, errors
    browser.close()
    print('PASS: compact sidebar, direct community links, keyboard search and mobile drawer')
