"""Verify the abandoned checkout offer and free-tools catalog on desktop and mobile."""
import ast
import json
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

nodes = []
for node in ast.parse(Path('scripts/test-midnight-navy-browser.py').read_text(encoding='utf8')).body:
    if isinstance(node, ast.With):
        break
    nodes.append(node)
exec(compile(ast.Module(body=nodes, type_ignores=[]), 'fixtures', 'exec'))

BASE = os.environ.get('WELCOME_QA_URL', 'http://127.0.0.1:5191')
OUT = Path('tmp/special-offer-qa')
OUT.mkdir(parents=True, exist_ok=True)
access.update(active=False, kind='FREE', tier='FREE')
user.update(role='USER', premium=False, canJoinClass=False, canCreateClass=False)
claimed = False
opened = True

def mocked(route):
    global claimed, opened
    path = urlparse(route.request.url).path.split('/api/v1')[-1]
    if path == '/billing/special-offer':
        payload = {'active': claimed, 'eligible': opened and not claimed, 'orderId': 'old-qr'}
    elif path == '/billing/special-offer/claim':
        claimed = True
        opened = False
        payload = {'active': True, 'eligible': False, 'orderId': None}
    elif path == '/billing/plans':
        payload = {'providers': [{'code': 'CLICK', 'enabled': True}]}
    elif path == '/billing/welcome':
        payload = {'bonusClaimedAt': None, 'freeResource': None, 'freeCompletedAt': None}
    elif path == '/billing/account':
        payload = {'canJoinClass': False, 'canCreateClass': False, 'tier': 'FREE', 'access': access, 'subscriptions': [], 'orders': [], 'specialOffer': {'active': claimed}, 'welcome': {}}
    else:
        return api(route)
    route.fulfill(status=200, content_type='application/json', body=json.dumps(payload))

with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge', headless=True)
    context = browser.new_context(viewport={'width': 1280, 'height': 900}, reduced_motion='reduce')
    context.route('**/api/**', mocked)
    context.route('https://www.googletagmanager.com/**', lambda r: r.abort())
    context.route_web_socket('**', lambda s: None)
    context.add_init_script("""localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}));localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'qa',refreshToken:'qa'},version:0}));""".replace('USER', json.dumps(user)))
    page = context.new_page()
    page.goto(BASE+'/free-tools', wait_until='domcontentloaded', timeout=120000)
    dialog = page.locator('.special-offer-dialog[open]')
    dialog.wait_for(timeout=120000)
    for price in ['84 000', '144 000', '384 000']:
        assert price in dialog.inner_text()
    page.screenshot(path=str(OUT/'offer-desktop.png'))
    page.set_viewport_size({'width': 390, 'height': 844})
    page.screenshot(path=str(OUT/'offer-mobile.png'))
    assert dialog.evaluate('(element) => element.scrollWidth <= element.clientWidth + 1')
    page.get_by_role('button', name='Get my special offer').click()
    page.wait_for_url('**/premium')
    page.locator('.special-offer-claimed').wait_for(timeout=120000)
    for price in ['84 000', '144 000', '384 000', '105 000']:
        assert price in page.locator('.launch-price-grid').inner_text()
    page.goto(BASE+'/free-tools', wait_until='domcontentloaded')
    page.locator('.free-tool-card').first.wait_for(timeout=120000)
    assert page.locator('.free-tool-card').count() == 10
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    page.screenshot(path=str(OUT/'tools-mobile.png'), full_page=True)
    page.set_viewport_size({'width': 1280, 'height': 900})
    page.screenshot(path=str(OUT/'tools-desktop.png'), full_page=True)
    browser.close()
    print('PASS: abandoned QR offer, discounted plans, and all ten free tools on desktop/mobile')
