import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base, output = sys.argv[1], Path(sys.argv[2])
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, **({'channel': 'msedge'} if sys.platform == 'win32' else {}))
    context = browser.new_context(viewport={'width': 1440, 'height': 1000}, reduced_motion='reduce')
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    try:
        page.goto(base, wait_until='networkidle')
        expect(page.get_by_role('heading', name='Hamkorlar', exact=True)).to_be_visible()
        page.get_by_label('Gmail', exact=True).fill('Partner@Gmail.com')
        expect(page.get_by_label('Gmail', exact=True)).to_have_value('partner@gmail.com')
        page.get_by_role('button', name='Hamkor qo‘shish', exact=True).click()
        expect(page.locator('.affiliate-code code')).to_have_text('PARTNERABCDEF123456')
        page.get_by_role('button', name='Foydalanuvchi va xaridlarni ko‘rish', exact=True).click()
        expect(page.get_by_role('cell', name='Aziza Karimova')).to_be_visible()
        page.get_by_role('button', name='Xaridlar', exact=True).click()
        expect(page.get_by_role('cell', name='IvyGoo Pro', exact=False)).to_be_visible()
        page.screenshot(path=str(output / 'owner-desktop.png'), full_page=True)
        for width, height in [(1440, 1000), (390, 844)]:
            page.set_viewport_size({'width': width, 'height': height})
            page.evaluate("window.show('partner')")
            expect(page.get_by_role('heading', name='Hamkor kabineti', exact=True)).to_be_visible()
            page.get_by_role('button', name='Xaridlar', exact=True).click()
            expect(page.get_by_text('O‘tkazma ulanishi kutilmoqda', exact=True)).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'Page must not overflow on mobile'
            page.screenshot(path=str(output / f'partner-{width}.png'), full_page=True)
            page.evaluate("window.show('owner')")
            page.get_by_role('button', name='Kodni to‘xtatish', exact=True).click()
            expect(page.get_by_text('To‘xtatilgan', exact=True)).to_be_visible()
            page.get_by_role('button', name='Kodni faollashtirish', exact=True).click()
            expect(page.get_by_text('Faol', exact=True)).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
            if width == 390:
                page.screenshot(path=str(output / 'owner-mobile.png'), full_page=True)
        page.evaluate("window.show('checkout')")
        page.locator('.billing-plan-featured button').click()
        expect(page.locator('#checkout-promo-code')).to_have_value('PARTNERABCDEF123456')
        expect(page.locator('.billing-checkout-promo-applied')).to_contain_text('Qo‘llandi')
        expect(page.locator('.billing-checkout-amount > strong')).to_contain_text('62 270')
        page.screenshot(path=str(output / 'checkout-mobile.png'), full_page=True)
        assert not errors, errors
        print(json.dumps({'result': 'passed', 'viewports': [1440, 390], 'checks': ['Gmail invitation', 'code', 'pause/reactivate', 'partner sales', 'payout setup state', '20% checkout', 'no page overflow'], 'screenshots': str(output)}, ensure_ascii=True), flush=True)
    finally:
        context.close()
        browser.close()
