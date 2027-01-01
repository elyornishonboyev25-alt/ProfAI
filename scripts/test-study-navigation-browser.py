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
    recent = [
        {'id': exam, 'test': {'category': exam, 'title': exam + ' Reading'}, 'percentage': score,
         'completedAt': '2026-11-26T10:00:00Z'}
        for exam, score in [('IELTS', 75), ('SAT', 90)]
    ]
    context.route('**/profile/overview', lambda route: route.fulfill(json={'recentAttempts': recent}))
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(BASE+'/dashboard', wait_until='domcontentloaded', timeout=90000)
    page.locator('.sn-side').wait_for(timeout=90000)
    page.set_default_timeout(12000)
    nav = page.locator('.sn-side nav')
    for width, height in [(1366, 768), (1024, 640)]:
        page.set_viewport_size(dict(width=width, height=height))
        page.locator('.sn-side .exam-switch a[href="/sat"]').click()
        page.locator('[data-exam-dashboard] h1', has_text='SAT').wait_for()
        assert nav.locator('a[href="/admission"]').count() == 1
        assert not nav.locator('a[href="/vocabulary/ielts"]').count()
        page.locator('.ic-result[title="SAT Reading"]').wait_for()
        assert not page.locator('.ic-result[title="IELTS Reading"]').count()
        for path in ['/sat/question-bank', '/sat/hard-questions', '/profile?exam=sat', '/vocabulary/sat']:
            assert nav.locator(f'a[href="{path}"]').count() == 1
        page.locator('.sn-side .exam-switch a[href="/ielts"]').click()
        page.locator('[data-exam-dashboard] h1', has_text='IELTS').wait_for()
        page.locator('.ic-result[title="IELTS Reading"]').wait_for()
        assert not page.locator('.ic-result[title="SAT Reading"]').count()
        assert not nav.locator('a[href^="/ielts/"][href$="/tests"]:not([href="/ielts/tests"])').count()
        assert not page.locator('.sn input, .sn a[href*="calculator"], .sn a[href^="/tools/"]').count()
        tools = nav.locator('[data-id=tools] button')
        assert tools.get_attribute('aria-expanded') == 'false'
        tools.click()
        for path in ['/ai-tutor?exam=ielts','/community','/articles','/podcast','/shadowing-lab']:
            nav.locator(f'a[href="{path}"]').wait_for()
        page.keyboard.press('Escape')
        assert tools.get_attribute('aria-expanded') == 'false'
    page.set_viewport_size(dict(width=1366,height=768))
    nav.get_by_role('link', name='Vocab', exact=True).click()
    page.locator('.iv-hero h1', has_text='IELTS Vocabulary').wait_for()
    nav.locator('a[href="/vocabulary/ielts"][aria-current=page]').wait_for()
    assert not nav.locator('a[href="/vocabulary/sat"]').count()
    nav.locator('a[href="/admission"]').click()
    page.wait_for_url('**/admission')
    page.locator('.sn-side .exam-switch[data-exam=ielts]').wait_for()
    nav.locator('a[href="/ielts/tests"]').click()
    page.locator('.il-art.cover').wait_for()
    assert page.locator('.il-tabs .il-art').count() == 6
    nav.locator('a[href="/profile?exam=ielts"]').click()
    page.locator('.il-status button[aria-pressed=true]').filter(has_text='IELTS').wait_for()
    classes = nav.locator('a[href="/learning-center"]')
    page.locator('.rs-stats .result-icon').first.wait_for()
    page.locator('.sn-side header button').click()
    page.locator('.sn-side[data-compact=true] .sn-expand').click()
    classes.click()
    page.locator('.lc-portal-main').wait_for()
    nav.locator('a[href="/leaderboard"]').click()
    page.locator('.leaderboard-studio').wait_for()
    page.set_viewport_size(dict(width=390,height=844))
    page.locator('.sn-mobile>button').click()
    page.locator('.sn-drawer [data-id=tools] button').click()
    for width, height in [(667, 375), (320, 568), (390, 844)]:
        page.set_viewport_size(dict(width=width, height=height))
        assert page.locator('.sn-drawer').evaluate('el => el.scrollHeight <= el.clientHeight')
    assert not page.locator('a[href="/academic-skills"]').count()
    page.locator('.sn-drawer a[href="/articles"]').click()
    page.wait_for_url('**/articles')
    page.locator('.read-library').wait_for()
    assert not page.locator('.sn-drawer[open], .ic-head').count()
    assert not page.locator('nav a[href="/owner"]').count()
    page.goto(BASE+'/owner', wait_until='domcontentloaded')
    page.wait_for_url(BASE+'/dashboard')
    assert not page.locator('.owner-dashboard').count()

    # The server grants access based on the saved identity, not the role label.
    user.update(nickname='erkinov')
    context.route('**/api/**/owner/**', lambda route: route.fulfill(status=503, json={'message':'Offline'}))
    page.reload(wait_until='domcontentloaded')
    page.locator('.sn-mobile .sn-owner').click()
    page.locator('.owner-dashboard h1').wait_for()
    page.set_viewport_size(dict(width=1366, height=768))
    page.locator('.sn-owner-bar a[aria-current=page]').wait_for()
    for width,height in [(1440,920),(1280,720),(1280,568),(1024,640),(768,1024)]:
        page.set_viewport_size(dict(width=width,height=height))
        page.locator('.sn-side[data-compact='+str(width<1100).lower()+']').wait_for()
        size = nav.evaluate('el => [el.clientHeight,el.scrollHeight]')
        print('Owner',width, height, size)
        assert size[0] == size[1] and size[0] > 0 and nav.evaluate('el => el.scrollWidth <= el.clientWidth + 1')
    page.set_viewport_size(dict(width=1366, height=768))
    page.locator('.sn-side[data-compact=false]').wait_for()
    nav.locator('a[href="/dashboard?view=plan"]').click()
    nav.locator('a[href="/dashboard?view=plan"][aria-current="page"]').wait_for()
    page.locator('.sn-side .study-avatar').click()
    account = page.locator('.study-popup[open] .study-account')
    account.locator('a[href="/account"]').wait_for()
    assert not account.locator('a[href="/premium"], a[href="/owner"]').count()
    page.keyboard.press('Escape')
    page.locator('.sn-owner-bar a').click()
    page.locator('.owner-dashboard h1').wait_for()
    assert not errors, errors
    browser.close()
    print('PASS: compact sidebar, Tools, results, account menu, owner access and mobile drawer')
