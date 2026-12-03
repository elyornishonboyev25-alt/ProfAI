"""Catalog pointer/scroll/loading regression with a synthetic local account."""
import ast
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

nodes=[]
for node in ast.parse(Path('scripts/test-catalog-scroll-browser.py').read_text(encoding='utf8')).body:
    if isinstance(node,ast.With): break
    nodes.append(node)
exec(compile(ast.Module(body=nodes,type_ignores=[]),'fixtures','exec'))
OUT=Path('tmp/catalog-interactions');OUT.mkdir(parents=True,exist_ok=True)

with sync_playwright() as p:
    browser=p.chromium.launch(channel='msedge',headless=True)
    context=browser.new_context(viewport={'width':1440,'height':900})
    context.route('**/api/**',api)
    context.route('https://www.googletagmanager.com/**',lambda route:route.abort())
    context.route_web_socket('**',lambda socket:None)
    context.add_init_script(AUTH)
    page=context.new_page(); errors=[]; reports=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    try:
        for width,height in [(1440,900),(390,844)]:
            page.set_viewport_size({'width':width,'height':height})
            for skill,route,selector in [('ielts','/ielts/tests#listening','.tl-card'),('sat','/sat/mocks','.ss-test-card')]:
                page.goto(BASE+route,wait_until='domcontentloaded',timeout=120000)
                page.locator(selector).first.wait_for(timeout=120000)
                page.wait_for_load_state('networkidle',timeout=30000)
                cards=page.locator(selector); first=cards.first
                assert first.evaluate("e=>getComputedStyle(e).transitionProperty==='transform'")
                assert page.locator('.arena-route').evaluate("e=>getComputedStyle(e).transform==='none'")
                # Open a batch while the current cards remain under the pointer.
                page.wait_for_function("!document.querySelector('[data-catalog-stream][aria-busy=\"true\"]')")
                count=cards.count()
                started=page.evaluate('performance.now()')
                page.locator('[data-catalog-sentinel] button').evaluate('e=>e.click()')
                placeholders=page.locator('.catalog-skeleton-card')
                page.locator('[data-catalog-skeleton]').wait_for()
                assert placeholders.count()==count
                assert page.locator('[data-catalog-skeleton]').get_attribute('aria-hidden')=='true'
                assert abs(placeholders.first.bounding_box()['height']-first.bounding_box()['height'])<1
                spinner=page.locator('.catalog-stream-spinner')
                dimensions=spinner.evaluate("e=>({height:e.offsetHeight,width:e.offsetWidth,animation:getComputedStyle(e).animationName})")
                assert dimensions['height']==26 and dimensions['width']==26
                assert dimensions['animation']=='catalog-spinner-turn'
                assert page.locator('.catalog-stream-sr-only').evaluate('e=>e.getBoundingClientRect().width')==1
                assert page.locator('.catalog-stream-dots, .catalog-stream-status small').count()==0
                page.wait_for_timeout(1000)
                assert page.locator('[data-catalog-stream]').get_attribute('aria-busy')=='true'
                assert cards.count()==count,'Loading must stay visible for the requested duration'
                if width>1000:
                    first.hover()
                    outline=first.evaluate("e=>new Promise(resolve=>requestAnimationFrame(()=>resolve(getComputedStyle(e).outlineColor)))")
                    assert outline=='rgb(16, 26, 43)',outline
                    assert first.locator('button').first.evaluate("e=>getComputedStyle(e).transitionDuration==='0s'")
                    page.wait_for_function("e=>new DOMMatrix(getComputedStyle(e).transform).m42 < -3.9",arg=first.element_handle())
                    page.mouse.move(2,2)
                    page.wait_for_function("e=>getComputedStyle(e).transform==='none'",arg=first.element_handle())
                # Scrolling still responds while the loading delay is active.
                page.evaluate("scrollTo({top:120,behavior:'instant'})")
                page.wait_for_timeout(50)
                assert page.evaluate('scrollY')>0
                page.wait_for_function('(n)=>document.querySelectorAll(".tl-card,.ss-test-card").length>n',arg=count,timeout=6000)
                elapsed=page.evaluate('performance.now()')-started
                assert elapsed>=2400,elapsed
                assert page.locator('[data-catalog-skeleton]').count()==0
                assert cards.last.evaluate("e=>getComputedStyle(e).animationName==='catalog-card-arrive'")
                # Capture the skeleton rows and spinner on the next batch.
                page.locator('[data-catalog-sentinel] button').evaluate('e=>e.click()')
                page.locator('[data-catalog-skeleton]').scroll_into_view_if_needed()
                if width<768:
                    page.evaluate("scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'})")
                    bounds=page.locator('.catalog-stream-spinner').bounding_box()
                    assert bounds['y']+bounds['height'] < height-82,'The spinner must clear the mobile navigation'
                page.screenshot(path=str(OUT/f'{skill}-{width}-loading.png'))
                # A search cancels the pending batch, including its delayed append.
                page.evaluate("scrollTo({top:0,behavior:'instant'})")
                search=page.locator('input[type="search"]').first
                search.fill('no-such-catalog-test')
                page.wait_for_function("document.querySelectorAll('.tl-card,.ss-test-card').length===0")
                page.wait_for_timeout(2700)
                assert cards.count()==0
                search.fill('')
                cards.first.wait_for()
                assert not page.locator('[data-catalog-skeleton]').count()
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                reports.append({'catalog':skill,'width':width,'loadingMs':round(elapsed),'loader':dimensions})
                print(json.dumps(reports[-1]),flush=True)
        # Reduced motion leaves every test and status readable without movement.
        page.emulate_media(reduced_motion='reduce')
        page.set_viewport_size({'width':1440,'height':900})
        page.locator('.ss-test-card').first.hover()
        assert page.locator('.ss-test-card').first.evaluate("e=>getComputedStyle(e).animationName==='none' && getComputedStyle(e).transform==='none'")
        page.locator('[data-catalog-sentinel] button').evaluate('e=>e.click()')
        page.locator('.catalog-stream-spinner').wait_for()
        assert page.locator('.catalog-stream-spinner').evaluate("e=>getComputedStyle(e).animationName==='none'")
        assert not errors,errors
        (OUT/'report.json').write_text(json.dumps(reports,indent=2),encoding='utf8')
        print('PASS: smooth hover lift with immediate borders, measured skeleton rows, compact spinner, card entrance, 2.5s loading, responsive scrolling, cancellation and reduced motion',flush=True)
    finally:
        browser.close()
