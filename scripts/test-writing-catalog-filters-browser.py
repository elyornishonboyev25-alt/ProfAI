"""Compact Writing filters: disclosure, catalogue integration and responsive QA."""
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
OUT = Path('tmp/compact-writing/browser')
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
        if os.environ.get('WRITING_QA_LIVE', '1') == '1':
            for route, name, selector in [('/ielts/tests#writing', 'live-writing', '.tl-card'), ('/sat/mocks', 'live-sat', '.ss-test-card')]:
                page.goto('https://ivygoo.com' + route, wait_until='domcontentloaded', timeout=120000)
                page.locator(selector).first.wait_for(timeout=120000)
                page.screenshot(path=str(OUT / f'{name}.png'))
                assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--ivy-navy-850').trim()") == '#152236'
        errors.clear()
        for width, height in [(1440, 1000), (768, 1024), (390, 844), (320, 640)]:
            page.set_viewport_size({'width': width, 'height': height})
            page.goto(BASE + '/ielts/tests#writing', wait_until='domcontentloaded', timeout=120000)
            trigger = page.locator('.catalog-filter-trigger')
            trigger.wait_for(timeout=120000)
            page.wait_for_load_state('networkidle', timeout=30000)
            expect(page.locator('.catalog-filter-popover')).to_have_count(0)
            expect(page.locator('.writing-filters')).to_have_count(0)
            expect(page.locator('.tl-card h3').first).to_have_text('Writing Full Test 1')
            assert trigger.bounding_box()['height'] <= 48
            page.screenshot(path=str(OUT / f'closed-{width}.png'))
            trigger.click()
            panel = page.locator('.catalog-filter-popover')
            expect(panel).to_be_visible()
            assert page.locator('.tl-panel .writing-filters').count() == 0, 'The menu floats outside the card layout'
            page.locator('.writing-mode-switch button').nth(1).click()
            expect(page.locator('.writing-type-field option')).to_have_count(6)
            page.screenshot(path=str(OUT / f'task1-menu-{width}.png'))
            for label, number in {'Change chart': 2, 'Comparative chart': 1, 'Map': 6, 'Processes': 8, 'Mixed': 4}.items():
                page.locator('.writing-type-field select').select_option(label=page.locator('.writing-type-field option').filter(has_text=label).first.text_content())
                expect(page.locator('.tl-card h3').first).to_have_text(f'Writing Task 1 · Test {number}')
                expect(panel).to_be_visible()
            page.locator('.writing-type-field select').select_option('map')
            if width == 1440:
                page.get_by_role('combobox', name='Sort tests').select_option('newest')
                expect(page.locator('.tl-card h3').first).to_have_text('Writing Task 1 · Test 69')
                page.get_by_role('combobox', name='Sort tests').select_option('catalog')
                page.get_by_label('Bookmarked only', exact=True).check()
                expect(page.locator('.tl-card')).to_have_count(0)
                page.get_by_label('Bookmarked only', exact=True).uncheck()
                expect(page.locator('.tl-card h3').first).to_have_text('Writing Task 1 · Test 6')
            page.get_by_role('button', name='Done', exact=True).click()
            expect(panel).to_have_count(0)
            expect(trigger.locator('b')).to_have_text('2')
            page.screenshot(path=str(OUT / f'selected-map-{width}.png'))
            page.reload(wait_until='domcontentloaded')
            trigger.wait_for()
            expect(page.locator('.catalog-filter-popover')).to_have_count(0)
            expect(trigger.locator('b')).to_have_text('2')
            expect(page.locator('.tl-card h3').first).to_have_text('Writing Task 1 · Test 6')
            trigger.click()
            expect(page.locator('.writing-type-field select')).to_have_value('map')
            page.keyboard.press('Escape')
            expect(panel).to_have_count(0)
            expect(trigger).to_be_focused()
            trigger.click()
            page.locator('.tl-section-copy h2').click()
            expect(panel).to_have_count(0)
            search = page.locator('input[type="search"]').first
            if width == 1440:
                page.locator('[data-status="cambridge"]').click()
                page.locator('.tl-cambridge-book').filter(has=page.get_by_text('Cambridge 12', exact=True)).click()
                expect(page.locator('.tl-card')).to_have_count(1)
                page.locator('[data-status="all"]').click()
                search.fill('museum')
                expect(page.locator('.tl-card h3').first).to_have_text('Writing Task 1 · Test 65')
                search.fill('')
            search.fill('no-such-writing-prompt')
            expect(page.locator('.tl-card')).to_have_count(0)
            page.locator('.tl-empty button').click()
            expect(trigger.locator('b')).to_have_count(0)
            expect(search).to_have_value('')
            trigger.click()
            page.locator('.writing-mode-switch button').nth(2).click()
            expect(page.locator('.writing-type-field option')).to_have_count(8)
            for label, number in {'Opinion': 1, 'Discussion': 3, 'Advantages & disadvantages': 6, 'Problems & solutions': 12, 'Two-part questions': 16, 'Positive / negative': 28, 'Causes & effects': 56}.items():
                page.locator('.writing-type-field select').select_option(label=page.locator('.writing-type-field option').filter(has_text=label).first.text_content())
                expect(page.locator('.tl-card h3').first).to_have_text(f'Writing Task 2 · Test {number}')
            bounds = panel.bounding_box()
            assert bounds['x'] >= 8 and bounds['x'] + bounds['width'] <= width - 8
            assert bounds['y'] >= 8 and bounds['y'] + bounds['height'] <= height - (76 if width <= 600 else 8), bounds
            assert bounds['height'] < 440, bounds
            assert panel.locator('button').evaluate_all('(buttons) => buttons.every(b => b.scrollWidth <= b.clientWidth + 1)')
            page.screenshot(path=str(OUT / f'task2-menu-{width}.png'))
            page.get_by_role('button', name='Done', exact=True).click()
            trigger.focus()
            page.keyboard.press('Enter')
            expect(page.locator('.writing-mode-switch button').nth(2)).to_be_focused()
            page.keyboard.press('Escape')
            expect(trigger).to_be_focused()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
            REPORTS.append({'width': width, 'menuHeight': round(bounds['height']), 'collapsed': True, 'task1Types': 5, 'task2Types': 7, 'reload': True, 'outsideClick': True, 'keyboard': True})
            print(json.dumps(REPORTS[-1]), flush=True)
        page.emulate_media(reduced_motion='reduce')
        trigger.click()
        assert page.locator('.writing-type-field select').evaluate("b => getComputedStyle(b).animationName === 'none'")
        page.get_by_role('button', name='Close filters', exact=True).click()
        expect(trigger).to_be_focused()
        assert not errors, errors
        (OUT / 'report.json').write_text(json.dumps(REPORTS, indent=2), encoding='utf8')
        print('PASS: compact menu; all categories; Cambridge, sort and bookmarks; reload and reset; responsive bounds; outside dismissal; focus, keyboard and reduced motion', flush=True)
    finally:
        browser.close()
