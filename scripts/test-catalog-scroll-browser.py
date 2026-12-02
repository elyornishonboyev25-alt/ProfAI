"""Render/scroll regression on real catalog routes with an isolated QA account.

Run against Vite with CATALOG_SCROLL_URL (default http://127.0.0.1:5198).
No production API calls or personal account writes are made.
"""
import ast
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

# Reuse the existing local account/API fixtures without executing their suite.
tree = ast.parse(Path('scripts/test-midnight-navy-browser.py').read_text(encoding='utf8'))
nodes = []
for node in tree.body:
    if isinstance(node, ast.With):
        break
    nodes.append(node)
exec(compile(ast.Module(body=nodes, type_ignores=[]), 'catalog-fixtures', 'exec'))
BASE = os.environ.get('CATALOG_SCROLL_URL', 'http://127.0.0.1:5198')
OUT = Path('tmp/catalog-scroll-browser')
OUT.mkdir(parents=True, exist_ok=True)
AUTH = """localStorage.setItem('profai-language','en');
localStorage.setItem('profai-language-source','user');
localStorage.setItem('ivygoo:sat-december-prediction-2026-v1:navy-visual-qa:dismissed','1');
localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'qa',refreshToken:'qa'},version:0}));
localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}));""".replace('USER', json.dumps(user))

with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge', headless=True)
    context = browser.new_context(viewport={'width':1440, 'height':900}, reduced_motion='no-preference')
    context.route('**/api/**', api)
    context.route('https://www.googletagmanager.com/**', lambda route: route.abort())
    context.route_web_socket('**', lambda socket: None)
    context.add_init_script(AUTH)
    page = context.new_page()
    errors, results = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    try:
        for width, height in [(1440,900), (390,844)]:
            page.set_viewport_size({'width':width, 'height':height})
            for skill in ['listening','reading','writing','speaking','mocks','sat']:
                sat = skill == 'sat'
                route = '/sat/mocks' if sat else '/ielts/tests#'+skill
                selector = '.ss-test-card' if sat else '.tl-fullmock-card' if skill == 'mocks' else '.tl-card'
                page.goto(BASE+route, wait_until='domcontentloaded', timeout=120000)
                if not sat:
                    # Select tabs as a learner does and wait for lazy content;
                    # outgoing cards may remain during the skill transition.
                    page.locator('#ielts-tab-'+skill).click()
                    page.locator('#ielts-tab-'+skill+'[aria-selected="true"]').wait_for()
                    if skill != 'mocks':
                        page.locator(selector+' h3').first.filter(has_text=skill.title()).wait_for()
                page.locator(selector).first.wait_for(timeout=120000)
                page.wait_for_load_state('networkidle', timeout=30000)
                # Include every batch; the button disappears while loading.
                for _ in range(60):
                    page.wait_for_function("!document.querySelector('[data-catalog-stream][aria-busy=\"true\"]')")
                    more = page.locator('[data-catalog-sentinel] button')
                    if not more.count():
                        break
                    more.evaluate('e=>e.click()')
                    page.wait_for_timeout(400)
                page.wait_for_function('''selector => [...document.querySelectorAll(selector)]
                  .every(e=>e.hasAttribute('data-catalog-sized'))''', arg=selector)
                data = page.evaluate('''selector => {
                  const root=document.querySelector('.tl-page,.ss-page.ss-library');
                  const blurred=[...root.querySelectorAll('*')].filter(e=>getComputedStyle(e).backdropFilter!=='none').map(e=>e.className);
                  const cards=[...document.querySelectorAll(selector)];
                  return {blurred,cards:cards.length,
                    deferred:cards.filter(e=>!e.querySelector('h3').checkVisibility({contentVisibilityAuto:true})).length,
                    contentVisibility:getComputedStyle(cards[0]).contentVisibility,
                    overflow:document.documentElement.scrollWidth>innerWidth+1};
                }''', selector)
                assert not data['blurred'], (route, data)
                assert not data['overflow'], (width, route, data)
                assert data['contentVisibility'] == 'auto', (route, data)
                assert data['deferred'] > 0, (route, data)
                # Disabling culling must not move rows, even with full-mock
                # summaries. Inline important rules override the material CSS.
                geometry = '''selector=>[...document.querySelectorAll(selector)].map(e=>{
                  const r=e.getBoundingClientRect(); return [r.height,r.top+scrollY];
                })'''
                measured = page.evaluate(geometry, selector)
                page.locator(selector).evaluate_all("cards=>cards.forEach(e=>e.style.setProperty('content-visibility','visible','important'))")
                natural = page.evaluate(geometry, selector)
                assert all(abs(a[0]-b[0])<1 and abs(a[1]-b[1])<1 for a,b in zip(measured,natural)), (width,route,'natural geometry')
                page.locator(selector).evaluate_all("cards=>cards.forEach(e=>e.style.removeProperty('content-visibility'))")
                # Native wheel input traverses the real scroll path; no synthetic
                # scrolling library or scroll-linked React update is involved.
                page.mouse.move(width-30, height//2)
                for _ in range(12):
                    page.mouse.wheel(0, 640)
                    page.wait_for_timeout(30)
                last = page.locator(selector).last
                last.scroll_into_view_if_needed()
                assert last.is_visible()
                # Focusing an offscreen descendant must reveal skipped content.
                page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
                target = last.locator('button:not(:disabled)').last
                target.focus()
                assert target.evaluate('e => e===document.activeElement')
                page.wait_for_function('''() => {
                  const r=document.activeElement.getBoundingClientRect();
                  return r.top<innerHeight && r.bottom>0;
                }''')
                last.screenshot(path=str(OUT/f'{skill}-{width}-last.png'))
                # Once measured, retained card sizes must survive repeat visits.
                last.scroll_into_view_if_needed()
                before = page.evaluate('document.documentElement.scrollHeight')
                page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
                last.scroll_into_view_if_needed()
                after = page.evaluate('document.documentElement.scrollHeight')
                assert abs(before-after) <= 2, (route, before, after)
                page.evaluate("window.scrollTo({top:0,behavior:'instant'}); document.activeElement.blur()")
                page.screenshot(path=str(OUT/f'{skill}-{width}.png'))
                # Containment must never hide cards when printing/exporting.
                page.emulate_media(media='print')
                assert page.locator(selector).first.evaluate('e=>getComputedStyle(e).contentVisibility') == 'visible'
                page.emulate_media(media='screen')
                data.update(route=route, width=width)
                results.append(data)
                print(json.dumps(data), flush=True)
        # Bookmark invalidation and search must remain live with cached SAT rows.
        page.set_viewport_size({'width':1440,'height':900})
        page.goto(BASE+'/sat/mocks', wait_until='networkidle')
        card = page.locator('.ss-test-card').first
        bookmark = card.locator('.ss-bookmark')
        was_saved = bookmark.get_attribute('aria-pressed')
        bookmark.click()
        assert bookmark.get_attribute('aria-pressed') != was_saved
        search = page.locator('.library-sat-search input')
        search.fill('Full Mock 1')
        assert page.locator('.ss-test-card').count() > 0
        assert all('Full Mock 1' in heading.inner_text() for heading in page.locator('.ss-test-card h3').all())
        search.fill('no-such-paper')
        assert page.locator('.ss-test-card').count() == 0
        search.fill('')
        assert page.locator('.ss-test-card').count() > 1
        page.reload(wait_until='networkidle')
        assert page.locator('.ss-test-card').first.locator('.ss-bookmark').get_attribute('aria-pressed') != was_saved
        page.locator('.ss-test-card').first.locator('.ss-action').click()
        page.locator('.ss-setup-original').wait_for()
        assert not errors, errors
        print('PASS: desktop/mobile catalogs defer offscreen cards, contain no nested blur, scroll/focus/print correctly; SAT bookmark/search/reload/launch work.', flush=True)
    finally:
        (OUT/'results.json').write_text(json.dumps({'results':results,'errors':errors}, indent=2), encoding='utf8')
        browser.close()
