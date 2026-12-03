"""Real layout regression: skeletons match the next row, including CSS zoom."""
import ast
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

nodes = []
for node in ast.parse(Path('scripts/test-catalog-scroll-browser.py').read_text(encoding='utf8')).body:
    if isinstance(node, ast.With):
        break
    nodes.append(node)
exec(compile(ast.Module(body=nodes, type_ignores=[]), 'fixtures', 'exec'))
OUT = Path('tmp/skeleton-sizing-browser')
OUT.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge', headless=True)
    context = browser.new_context(viewport={'width': 1440, 'height': 900})
    context.route('**/api/**', api)
    context.route('https://www.googletagmanager.com/**', lambda route: route.abort())
    context.route_web_socket('**', lambda socket: None)
    context.add_init_script(AUTH)
    page = context.new_page()
    errors, reports = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    try:
        for width in [1440, 390]:
            page.set_viewport_size({'width': width, 'height': 900})
            for skill, route, selector in [('mock', '/ielts/tests#mocks', '.tl-fullmock-card'), ('reading', '/ielts/tests#reading', '.tl-card'), ('sat', '/sat/mocks', '.ss-test-card')]:
                print('Checking', skill, width, flush=True)
                page.goto(BASE + route, wait_until='domcontentloaded', timeout=120000)
                page.locator(selector).first.wait_for(timeout=120000)
                page.wait_for_load_state('networkidle', timeout=30000)
                page.wait_for_function("!document.querySelector('[data-catalog-stream][aria-busy=\"true\"]')")
                # The first card deliberately represents an exceptionally long result.
                page.locator(selector).first.evaluate("e => e.style.minHeight = '740px'")
                page.locator('[data-catalog-stream]').evaluate("e => e.style.zoom = '1.25'")
                page.evaluate("dispatchEvent(new Event('resize'))")
                page.wait_for_timeout(150)
                selector = selector + ':visible'
                expected = page.locator(selector).last.evaluate('e => e.offsetHeight')
                visual = page.locator(selector).last.bounding_box()['height']
                page.locator('[data-catalog-sentinel] button').evaluate('e => e.click()')
                skeleton = page.locator('.catalog-skeleton-card').first
                skeleton.wait_for()
                actual = skeleton.evaluate('e => e.offsetHeight')
                assert abs(actual - expected) <= 1, (skill, width, expected, actual)
                assert abs(skeleton.bounding_box()['height'] - visual) <= 1, 'Zoom is applied exactly once'
                page.screenshot(path=str(OUT / f'{skill}-{width}.png'), full_page=True)
                reports.append({'skill': skill, 'width': width, 'cardHeight': expected, 'skeletonHeight': actual})
        assert not errors, errors
        (OUT / 'report.json').write_text(json.dumps(reports, indent=2), encoding='utf8')
        print(json.dumps(reports))
    except Exception:
        page.screenshot(path=str(OUT / 'failure.png'), full_page=True)
        (OUT / 'failure.txt').write_text(page.locator('body').inner_text() + '\n' + str(errors), encoding='utf8')
        raise
    finally:
        browser.close()
