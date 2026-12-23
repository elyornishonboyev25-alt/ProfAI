"""Writing filters and responsive visual QA with an isolated local API fixture."""
import ast
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

nodes = []
for node in ast.parse(Path('scripts/test-catalog-scroll-browser.py').read_text(encoding='utf8')).body:
    if isinstance(node, ast.With):
        break
    nodes.append(node)
exec(compile(ast.Module(body=nodes, type_ignores=[]), 'catalog-fixtures', 'exec'))
OUT = Path('tmp/writing-filters/browser')
OUT.mkdir(parents=True, exist_ok=True)
REPORTS = []

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel='msedge', headless=True)
    context = browser.new_context(viewport={'width': 1440, 'height': 1000})
    context.route('**/api/**', api)
    context.route('https://www.googletagmanager.com/**', lambda route: route.abort())
    context.route_web_socket('**', lambda socket: None)
    context.add_init_script(AUTH)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    try:
        # Read the current live catalogs using the same synthetic, intercepted
        # account. All API requests are fulfilled locally, including writes.
        live_routes = [('/ielts/tests#writing', 'live-writing', '.tl-card'), ('/sat/mocks', 'live-sat', '.ss-test-card')]
        for route, name, selector in live_routes if os.environ.get('WRITING_QA_LIVE', '1') == '1' else []:
            page.goto('https://ivygoo.com' + route, wait_until='domcontentloaded', timeout=120000)
            page.locator(selector).first.wait_for(timeout=120000)
            page.screenshot(path=str(OUT / f'{name}.png'))
            print(json.dumps({'live': name, 'navy': page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--ivy-navy-850').trim()")}), flush=True)
        errors.clear()
        for width, height in [(1440, 1000), (768, 1024), (390, 844), (320, 800)]:
            page.set_viewport_size({'width': width, 'height': height})
            page.goto(BASE + '/ielts/tests#writing', wait_until='domcontentloaded', timeout=120000)
            panel = page.locator('.writing-filters')
            panel.wait_for(timeout=120000)
            page.wait_for_load_state('networkidle', timeout=30000)
            expect(page.locator('.writing-mode-switch button[aria-pressed="true"] strong')).to_have_text('Full Test')
            page.locator('.writing-mode-switch button').nth(1).click()
            expect(page.locator('.writing-type-grid button')).to_have_count(5)
            panel.scroll_into_view_if_needed()
            page.screenshot(path=str(OUT / f'task1-all-{width}.png'))
            expected_first = {'Change chart': 2, 'Comparative chart': 1, 'Map': 6, 'Processes': 8, 'Mixed': 4}
            for label, number in expected_first.items():
                page.locator('.writing-type-grid button').filter(has=page.get_by_text(label, exact=True)).click()
                expect(page.locator('.tl-card h3').first).to_have_text(f'Writing Task 1 · Test {number}')
                expect(page.locator('.writing-type-grid button[aria-pressed="true"] .writing-type-name')).to_have_text(label)
                assert page.url.endswith('#writing'), page.url
            page.locator('.writing-type-grid button').filter(has=page.get_by_text('Map', exact=True)).click()
            page.reload(wait_until='domcontentloaded')
            expect(page.locator('.writing-type-grid button[aria-pressed="true"] .writing-type-name')).to_have_text('Map', timeout=60000)
            expect(page.locator('.tl-card h3').first).to_have_text('Writing Task 1 · Test 6')
            panel.scroll_into_view_if_needed()
            page.screenshot(path=str(OUT / f'task1-map-{width}.png'))
            # Search combines with the selected category, then reset clears both.
            search = page.locator('input[type="search"]').first
            if width == 1440:
                page.locator('[data-status="cambridge"]').click()
                page.locator('.tl-cambridge-book').filter(has=page.get_by_text('Cambridge 12', exact=True)).click()
                expect(page.locator('.tl-card')).to_have_count(1)
                expect(page.locator('.tl-card h3').first).to_have_text('Writing Task 1 · Test 6')
                page.locator('[data-status="all"]').click()
                search.fill('museum')
                expect(page.locator('.tl-card h3').first).to_have_text('Writing Task 1 · Test 65')
                expect(page.locator('.tl-card')).to_have_count(1)
                search.fill('')
                expect(page.locator('.tl-card h3').first).to_have_text('Writing Task 1 · Test 6')
                return_url = page.url
                page.locator('.tl-card .tl-launch').first.click()
                expect(page).to_have_url(BASE + '/ielts/writing/test/cambridge-12-test-2-writing-task-1')
                page.get_by_role('button', name='Return to Writing Tests', exact=True).click()
                expect(page).to_have_url(return_url)
                expect(page.locator('.writing-type-grid button[aria-pressed="true"] .writing-type-name')).to_have_text('Map')
            search.fill('no-such-writing-prompt')
            expect(page.locator('.tl-card')).to_have_count(0)
            page.locator('.tl-empty button').click()
            expect(search).to_have_value('')
            expect(page.locator('.writing-mode-switch button[aria-pressed="true"] strong')).to_have_text('Full Test')
            page.locator('.writing-mode-switch button').nth(2).click()
            expect(page.locator('.writing-type-grid button')).to_have_count(7)
            expected_first = {'Opinion': 1, 'Discussion': 3, 'Advantages & disadvantages': 6, 'Problems & solutions': 12, 'Two-part questions': 16, 'Positive / negative': 28, 'Causes & effects': 56}
            for label, number in expected_first.items():
                page.locator('.writing-type-grid button').filter(has=page.get_by_text(label, exact=True)).click()
                expect(page.locator('.tl-card h3').first).to_have_text(f'Writing Task 2 · Test {number}')
                assert page.locator('.tl-card').first.evaluate('(card) => card.scrollWidth <= card.clientWidth + 1'), f'Card clipped for {label} at {width}'
            panel.scroll_into_view_if_needed()
            page.screenshot(path=str(OUT / f'task2-{width}.png'))
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), f'Overflow at {width}'
            assert panel.locator('button').evaluate_all('(buttons) => buttons.every(b => b.scrollWidth <= b.clientWidth + 1)'), f'Clipped control at {width}'
            # Verify keyboard operation and the selected category's focus ring.
            target = page.locator('.writing-type-grid button').first
            target.focus()
            page.keyboard.press('Enter')
            expect(target).to_have_attribute('aria-pressed', 'true')
            assert target.evaluate('b => getComputedStyle(b).outlineStyle') == 'solid'
            REPORTS.append({'width': width, 'task1Types': 5, 'task2Types': 7, 'reload': True, 'searchReset': True, 'keyboard': True, 'overflow': False})
            print(json.dumps(REPORTS[-1]), flush=True)
        # The older standalone catalog shares exactly the same filters.
        page.set_viewport_size({'width': 1440, 'height': 1000})
        page.goto(BASE + '/ielts/writing/tests?writingTask=task1&writingType=processes', wait_until='domcontentloaded')
        expect(page.locator('.writing-type-grid button[aria-pressed="true"] .writing-type-name')).to_have_text('Processes')
        page.screenshot(path=str(OUT / 'standalone-desktop.png'))
        page.emulate_media(reduced_motion='reduce')
        assert page.locator('.writing-type-button').first.evaluate("b => getComputedStyle(b).animationName === 'none'")
        assert not errors, errors
        (OUT / 'report.json').write_text(json.dumps(REPORTS, indent=2), encoding='utf8')
        print('PASS: live design comparison; all categories; desktop/tablet/mobile; reload; search/reset; keyboard and reduced motion', flush=True)
    finally:
        browser.close()
