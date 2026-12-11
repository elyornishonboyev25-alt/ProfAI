"""Local landing regressions. Uses synthetic public API responses; never signs in."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get('LANDING_QA_URL', 'http://127.0.0.1:5199')
OUT = Path('tmp/landing-scroll/browser')
OUT.mkdir(parents=True, exist_ok=True)
INIT = "if(location.origin === " + json.dumps(BASE) + "){localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');sessionStorage.setItem('smarttest-launch-gift-guest-seen','1');localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}))}"


def public_api(route):
    route.fulfill(status=200, content_type='application/json', body=json.dumps({
        'reviews': [], 'items': [], 'stats': {'count': 0, 'average': 0},
        'products': [], 'plans': [], 'eligible': False,
    }))


def open_page(browser, width, height, reduced=False, path='/'):
    context = browser.new_context(viewport={'width': width, 'height': height},
                                  reduced_motion='reduce' if reduced else 'no-preference')
    context.add_init_script(INIT)
    context.route('**/api/**', public_api)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(BASE + path, wait_until='networkidle', timeout=180000)
    page.locator('.lx-product-chapter').first.wait_for()
    return context, page, errors


def jump(page, top):
    page.evaluate("top => window.scrollTo({top, behavior:'instant'})", top)
    page.wait_for_timeout(100)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel='msedge', headless=True)
    try:
        context, page, errors = open_page(browser, 1440, 900)
        page.wait_for_selector('.lx-product-chapter.is-scroll-tour')
        chapters = page.locator('.lx-product-chapter')
        assert chapters.count() == 6
        assert 'but-why-winter-hero.jpg' in page.locator('.lx-hero-scene img').get_attribute('src')
        assert page.locator('.lx-product-chapter .lx-laptop').count() == 6
        assert page.locator('.lx-product-chapter .lx-phone').count() == 6
        for chapter_index in range(chapters.count()):
            chapter = chapters.nth(chapter_index)
            geometry = chapter.evaluate("e => ({top:e.getBoundingClientRect().top+scrollY+Math.max(0,e.querySelector('.lx-pin').offsetHeight-innerHeight), distance:e.offsetHeight-e.querySelector('.lx-pin').offsetHeight, count:e.querySelectorAll('.lx-product-points > button').length})")
            assert geometry['distance'] > 0
            # Forward and reverse scrolling must visit every step and keep the preview pinned.
            for step in [*range(geometry['count']), *reversed(range(geometry['count']))]:
                jump(page, geometry['top'] + geometry['distance'] * (step + .3) / geometry['count'])
                page.wait_for_function("({index,step}) => document.querySelectorAll('.lx-product-chapter')[index].querySelectorAll('.lx-product-points > button')[step].getAttribute('aria-current') === 'step'", arg={'index': chapter_index, 'step': step})
                assert abs(chapter.locator('.lx-pin').evaluate('e=>e.getBoundingClientRect().top-Math.min(0,innerHeight-e.offsetHeight)')) < 2
            assert chapter.locator('.lx-laptop-screen img').evaluate('e => e.decode().then(() => e.naturalWidth > 0)')
        first = chapters.first
        selected_top = first.evaluate("e=>e.getBoundingClientRect().top+scrollY+Math.max(0,e.querySelector('.lx-pin').offsetHeight-innerHeight)+(e.offsetHeight-e.querySelector('.lx-pin').offsetHeight)*2.15/e.querySelectorAll('.lx-product-points > button').length")
        first.locator('.lx-product-points > button').nth(2).evaluate('e=>e.click()')
        page.wait_for_function('top => Math.abs(scrollY-top)<3', arg=selected_top)
        page.wait_for_timeout(200)
        assert first.locator('.lx-product-points > button').nth(2).get_attribute('aria-current') == 'step'
        # A stationary page must never advance by itself (the old timer was 5.6 seconds).
        page.wait_for_timeout(6000)
        assert first.locator('.lx-product-points > button').nth(2).get_attribute('aria-current') == 'step'
        page.mouse.move(1380, 600)
        before = page.evaluate('scrollY')
        page.mouse.wheel(0, 450)
        page.wait_for_timeout(1100)
        assert page.evaluate('scrollY') > before + 150
        page.screenshot(path=str(OUT / 'desktop-tour.png'))
        first.locator('.lx-laptop-screen').click()
        preview = page.locator('dialog.lx-device-dialog[open]')
        preview.wait_for()
        assert preview.locator('img').evaluate('e=>e.decode().then(()=>e.naturalWidth>0)')
        page.keyboard.press('Escape')
        preview.wait_for(state='hidden')
        assert page.evaluate("document.body.style.overflow !== 'hidden'")
        page.locator('.lx-nav-links button').filter(has_text='FAQ').click()
        page.wait_for_timeout(1800)
        assert abs(page.locator('#faq').bounding_box()['y']) < 4
        question = page.locator('.lx-faq-item button').nth(1)
        question.click()
        assert question.get_attribute('aria-expanded') == 'true'
        assert not errors, errors
        context.close()

        for width, height, reduced in [(1280, 800, False), (768, 1024, False),
                                        (390, 844, False), (320, 740, False),
                                        (1440, 700, False), (1440, 900, True)]:
            context, page, errors = open_page(browser, width, height, reduced)
            pinned = width >= 901 and height >= 760 and not reduced
            page.wait_for_timeout(200)
            assert bool(page.locator('.is-scroll-tour').count()) == pinned
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), width
            for chapter in page.locator('.lx-product-chapter').all():
                if not pinned:
                    for body in chapter.locator('.lx-point-description').all():
                        assert body.evaluate("e => +getComputedStyle(e).opacity === 1 && e.offsetHeight > 0")
            page.locator('#tour-dashboard').scroll_into_view_if_needed()
            page.wait_for_timeout(1200)
            page.screenshot(path=str(OUT / f'tour-{width}-{height}-{reduced}.png'))
            if width < 901:
                page.locator('.lx-menu-toggle').click()
                assert page.locator('.lx-menu-toggle').get_attribute('aria-expanded') == 'true'
                page.locator('.lx-mobile-menu button').filter(has_text='FAQ').click()
                page.wait_for_timeout(1800)
                assert page.locator('.lx-mobile-menu').count() == 0
                assert abs(page.locator('#faq').bounding_box()['y']) < 4
            assert not errors, errors
            context.close()

        context, page, errors = open_page(browser, 1440, 900, path='/#tour-ielts')
        page.wait_for_timeout(1500)
        assert abs(page.locator('#tour-ielts').bounding_box()['y']) < 4
        page.set_viewport_size({'width': 390, 'height': 844})
        page.wait_for_function("!document.querySelector('.is-scroll-tour')")
        page.set_viewport_size({'width': 1440, 'height': 900})
        page.wait_for_selector('.is-scroll-tour')
        assert not errors, errors
        context.close()
        print('PASS: all tour steps forward/backward, sticky previews, manual selection, no timer, real wheel, anchors, FAQ, six responsive/motion configurations, deep link and resize.')
    finally:
        browser.close()
