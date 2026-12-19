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
        expect(page.locator('.affiliate-code code')).to_have_text('K7M4Q9')
        page.get_by_role('button', name='Foydalanuvchi va xaridlarni ko‘rish', exact=True).click()
        expect(page.get_by_role('cell', name='Aziza Karimova')).to_be_visible()
        page.get_by_role('button', name='Xaridlar', exact=True).click()
        expect(page.get_by_role('cell', name='IvyGoo Pro', exact=False)).to_be_visible()
        page.screenshot(path=str(output / 'owner-desktop.png'), full_page=True)
        for width, height in [(1440, 1000), (390, 844)]:
            page.set_viewport_size({'width': width, 'height': height})
            page.evaluate("window.show('partner')")
            expect(page.get_by_role('heading', name='Hamkor kabineti', exact=True)).to_be_visible()
            expect(page.locator('.affiliate-withdraw-button')).to_have_count(0)
            expect(page.get_by_role('cell', name='Dilshod', exact=False)).to_be_visible()
            page.get_by_role('button', name='Xaridlar', exact=True).click()
            expect(page.get_by_text('O‘tkazma ulanishi kutilmoqda', exact=True)).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'Page must not overflow on mobile'
            page.screenshot(path=str(output / f'partner-{width}.png'), full_page=True)
            page.get_by_role('button', name='Hamkor bonuslari', exact=True).click()
            expect(page.locator('.affiliate-activity')).to_contain_text('Dilshod')
            page.evaluate("window.show('owner')")
            page.get_by_role('button', name='Kodni to‘xtatish', exact=True).click()
            expect(page.get_by_text('To‘xtatilgan', exact=True)).to_be_visible()
            page.get_by_role('button', name='Kodni faollashtirish', exact=True).click()
            expect(page.get_by_text('Faol', exact=True)).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
            if width == 390:
                page.screenshot(path=str(output / 'owner-mobile.png'), full_page=True)
        for width, height in [(1440, 1000), (390, 844), (320, 740)]:
            page.set_viewport_size({'width': width, 'height': height})
            for mode in ['home', 'homePaused']:
                page.evaluate(f"window.show('{mode}')")
                expect(page.locator('.dashboard-partner-card')).to_be_visible()
                expect(page.locator('.dashboard-partner-card code')).to_have_text('K7M4Q9')
                expect(page.locator('.dashboard-partner-balance')).to_contain_text('$0.95')
                assert page.locator('.dashboard-partner-open').get_attribute('href') == '/partner'
                assert page.locator('.dashboard-partner-card').bounding_box()['y'] < page.locator('.dashboard-entrance-grid').bounding_box()['y']
                if mode == 'homePaused':
                    expect(page.locator('.dashboard-partner-paused')).to_be_visible()
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), f'{mode} overflows at {width}'
                page.screenshot(path=str(output / f'{mode}-{width}.png'), full_page=True)
            page.locator('.dashboard-partner-open').click()
            expect(page.get_by_role('heading', name='Hamkor kabineti', exact=True)).to_be_visible()
        page.evaluate("window.show('home')")
        page.evaluate("window.show('checkout')")
        page.locator('.billing-plan-featured button').click()
        expect(page.locator('#checkout-promo-code')).to_have_value('K7M4Q9')
        expect(page.locator('.billing-checkout-promo-applied')).to_contain_text('Qo‘llandi')
        expect(page.locator('.billing-checkout-amount > strong')).to_contain_text('62 270')
        page.screenshot(path=str(output / 'checkout-mobile.png'), full_page=True)
        for width, height in [(1440, 1000), (390, 844)]:
            page.set_viewport_size({'width': width, 'height': height})
            for mode, reason in [('ownCode', 'SELF_REFERRAL'), ('pausedCode', 'PARTNER_CODE_INACTIVE'), ('savedCode', 'RESTORED'), ('networkCode', 'UNAVAILABLE')]:
                page.evaluate(f"window.show('{mode}')")
                expect(page.locator('.billing-promo-notice')).to_have_attribute('data-reason', reason)
                page.locator('.billing-plan-featured button').click()
                if mode == 'savedCode':
                    expect(page.locator('#checkout-promo-code')).to_have_value('K7M4Q9')
                    expect(page.locator('.billing-checkout-pay')).to_be_enabled()
                elif mode == 'networkCode':
                    page.evaluate('window.claimFailure=null')
                    page.locator('.billing-promo-notice button').first.click()
                    expect(page.locator('.billing-promo-notice')).to_have_count(0)
                    expect(page.locator('.billing-checkout-pay')).to_be_enabled()
                else:
                    page.screenshot(path=str(output / f'{mode}-{width}.png'), full_page=True)
                    page.locator('.billing-promo-notice button').click()
                    expect(page.locator('.billing-promo-notice')).to_have_count(0)
                    expect(page.locator('#checkout-promo-code')).to_have_value('')
                    expect(page.locator('.billing-checkout-pay')).to_be_enabled()
        page.evaluate("window.qualified=5; window.show('partner')")
        expect(page.locator('.affiliate-withdraw-button')).to_be_disabled()
        page.evaluate('window.qualified=3')
        for width, height in [(1440, 1000), (390, 844), (320, 740)]:
            page.set_viewport_size({'width': width, 'height': height})
            for mode in ['program', 'about', 'landing']:
                page.evaluate(f"window.show('{mode}')")
                expect(page.locator('.program-main' if mode != 'landing' else '.program-landing')).to_be_visible()
                if mode == 'program':
                    slider = page.locator('#program-example')
                    slider.fill('25')
                    expect(page.locator('#program-example-count')).to_have_value('25')
                    expect(page.locator('.program-receipt-total dd')).to_have_text('$120.00')
                    expect(page.locator('.program-receipt-earning dd')).to_have_text('$24.00')
                    expect(page.locator('.program-receipt-bonus dd')).to_have_text('$2.25')
                    page.locator('#program-example-count').fill('5')
                    expect(slider).to_have_value('5')
                    slider.focus()
                    slider.press('ArrowRight')
                    expect(page.locator('#program-example-count')).to_have_value('6')
                    expect(page.locator('.program-receipt-earning dd')).to_have_text('$5.76')
                    expect(page.locator('.program-consent input')).not_to_be_checked()
                if mode == 'about':
                    expect(page.locator('#ai')).to_contain_text('Google Gemini')
                    expect(page.locator('#data')).to_contain_text('Gmail')
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), f'{mode} must not overflow at {width}px'
                page.screenshot(path=str(output / f'{mode}-{width}.png'), full_page=True)
        page.evaluate("window.show('program')")
        page.locator('.program-consent input').check()
        page.locator('.program-join button[type=submit]').click()
        expect(page.locator('#fixture-register')).to_contain_text('/partners')
        expect(page.locator('#fixture-register')).to_contain_text('via=K7M4Q9')
        page.evaluate("window.show('join')")
        page.locator('.program-consent input').check()
        page.locator('.program-join button[type=submit]').click()
        expect(page.get_by_role('heading', name='Hamkor kabineti', exact=True)).to_be_visible()
        enrollment = page.evaluate("window.calls.find(call=>call.path.endsWith('/join')).body")
        assert enrollment == {'accepted': True, 'termsVersion': '2026-12-17', 'sponsorCode': 'K7M4Q9'}
        page.evaluate("window.show('guestCheckout')")
        page.locator('.billing-plan-featured button').click()
        expect(page.locator('#fixture-register')).to_contain_text('/premium')
        expect(page.locator('#fixture-register')).to_contain_text('product=')
        expect(page.locator('#fixture-register')).to_contain_text('promo=K7M4Q9')
        assert not errors, errors
        print(json.dumps({'result': 'passed', 'viewports': [1440, 390, 320], 'checks': ['promo failure recovery and retry', 'buyer-count calculator and keyboard control', 'dashboard entry including paused codes', 'Gmail invitation', 'code', 'pause/reactivate', 'partner sales and team', 'five-buyer withdrawal gate', '20% checkout', 'public enrollment and consent', 'one-level invitation', 'guest checkout return', 'AI and data information', 'no page overflow'], 'screenshots': str(output)}, ensure_ascii=True), flush=True)
    finally:
        context.close()
        browser.close()
