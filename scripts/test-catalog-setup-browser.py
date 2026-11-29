"""Local browser regression: setup continuity, viewport fit and per-paper analysis."""
import ast, json, os
from pathlib import Path
from playwright.sync_api import sync_playwright

tree = ast.parse(Path('scripts/test-midnight-navy-browser.py').read_text(encoding='utf8'))
nodes = []
for node in tree.body:
    if isinstance(node, ast.With):
        break
    nodes.append(node)
exec(compile(ast.Module(body=nodes, type_ignores=[]), 'fixtures', 'exec'))
BASE = os.environ.get('CATALOG_SETUP_URL', 'http://127.0.0.1:5198')
OUT = Path('tmp/catalog-setup-browser')
OUT.mkdir(parents=True, exist_ok=True)
AUTH = "localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'qa',refreshToken:'qa'},version:0}));localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}))".replace('USER', json.dumps(user))

with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge', headless=True)
    ctx = browser.new_context(viewport={'width':1366, 'height':768}, reduced_motion='reduce')
    ctx.route('**/api/**', api)
    # Other local work must not trigger Vite live-code reloads during assertions.
    ctx.route_web_socket('**', lambda socket: None)
    ctx.add_init_script(AUTH)
    page = ctx.new_page()
    errors, documents = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda request: documents.append(request.url) if request.resource_type == 'document' else None)
    try:
        page.goto(BASE + '/mock/sat/5', wait_until='networkidle', timeout=180000)
        page.locator('.ss-setup-original').wait_for(timeout=120000)
        assert not page.get_by_text('Discussion', exact=True).count()
        for width, height in [(2254,1314),(1920,1080),(1440,900),(1366,768),(1280,720),(1024,768),(900,650),(768,1024),(390,844),(320,740)]:
            page.set_viewport_size({'width':width, 'height':height})
            page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
            data = page.evaluate('''() => ({width:innerWidth, height:innerHeight, docWidth:document.documentElement.scrollWidth, docHeight:document.documentElement.scrollHeight, clips:[...document.querySelectorAll('.ss-section-option,.ss-mode-options label,.ss-timing-row,.ss-summary-stats>div')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)})''')
            page.screenshot(path=str(OUT/f'setup-{width}.png'), full_page=True)
            print(json.dumps(data), flush=True)
            assert data['docWidth'] <= width + 1 and not data['clips'], data
            if width >= 900:
                assert data['docHeight'] <= height + 1, data
        page.set_viewport_size({'width':1366, 'height':768})
        page.evaluate("window.setupAnchor=document.querySelector('.ss-setup-original')")
        initial_documents = len(documents)
        page.get_by_role('spinbutton', name='Custom time limit in minutes').fill('83')
        page.get_by_role('button', name='Module time allocation').click()
        for section in ['math','reading-writing','full']:
            page.locator(f'input[name="section"][value="{section}"]').check()
            assert page.evaluate("window.setupAnchor===document.querySelector('.ss-setup-original')"), 'Selection remounted the setup'
            assert page.get_by_role('spinbutton', name='Custom time limit in minutes').input_value() == '83'
            assert page.get_by_role('button', name='Module time allocation').get_attribute('aria-expanded') == 'true'
        page.locator('.ss-mode-options label').filter(has_text='Exam Mode').click()
        assert page.evaluate("window.setupAnchor===document.querySelector('.ss-setup-original')")
        assert all(item.is_disabled() for item in page.locator('input[name="section"],input[name="timing"]').all())
        page.locator('.ss-mode-options label').filter(has_text='Practice Mode').click()
        assert page.get_by_role('spinbutton', name='Custom time limit in minutes').input_value() == '83'
        assert '83 min' in page.locator('.ss-summary-stats').inner_text()
        assert len(documents) == initial_documents, 'Selection requested another document'
        expected = page.evaluate('''async () => {
          const {getSATSectionTest}=await import('/src/features/sat/catalog.ts');
          const {createSATAttempt}=await import('/src/features/sat/practiceTest4.ts');
          const {saveSATAttempt}=await import('/src/features/sat/attemptStorage.ts');
          const paper=getSATSectionTest(5);const attempt=createSATAttempt(paper.id,paper.modules,'practice');
          attempt.status='submitted';attempt.submittedAt=Date.now();saveSATAttempt(attempt);
          const {resolveIeltsTestById}=await import('/src/utils/ieltsTestCatalog.ts');
          const {evaluateReadingAnswers}=await import('/src/utils/ieltsUtils.ts');
          const {saveIeltsObjectiveAttempt}=await import('/src/utils/saveIeltsObjectiveAttempt.ts');
          const test=resolveIeltsTestById('ielts-listening-1');const answers={};
          const analysis=evaluateReadingAnswers(test.sections,answers);
          saveIeltsObjectiveAttempt(test,{testId:test.id,date:new Date().toISOString(),score:0,correctAnswers:0,totalQuestions:40,timeSpent:1800,answers,isPartial:false,detailedBreakdown:{activeSectionIds:test.sections.map(s=>s.id),readingAnalysis:analysis,paperSnapshot:test}},'navy-visual-qa');
          return {sat:attempt.attemptId,ielts:test.id};
        }''')
        page.goto(BASE+'/sat/mocks', wait_until='networkidle')
        assert not page.get_by_text('Discussion', exact=True).count()
        assert not page.locator('.ss-card-more').count()
        page.get_by_role('button',name='Analyze Full Mock 5',exact=True).click()
        page.wait_for_url('**/sat/results/'+expected['sat'])
        assert not page.get_by_role('tab',name='Discussion',exact=True).count()
        assert not page.get_by_text('Discuss',exact=True).count()
        page.goto(BASE+'/mock/sat/5?view=discussion', wait_until='networkidle')
        assert page.locator('.ss-setup-original').is_visible()
        assert not page.get_by_text('Discussion',exact=True).count()
        page.goto(BASE+'/ielts/tests#listening',wait_until='networkidle')
        page.locator('.tl-card').first.wait_for(timeout=60000)
        ring = page.locator('.tl-ring').first
        box, svg = ring.bounding_box(), ring.locator('svg').bounding_box()
        assert abs(box['width']-svg['width']) <= 2 and abs(box['height']-svg['height']) <= 2, (box,svg)
        assert page.locator('.tl-search kbd').evaluate('e=>getComputedStyle(e).fontSize') == '11px'
        page.keyboard.press('Control+k')
        assert page.locator('.tl-search input').evaluate('e=>e===document.activeElement')
        page.evaluate("window.libraryAnchor=document.querySelector('.tl-page')")
        page.locator('#ielts-tab-reading').click()
        assert page.evaluate("window.libraryAnchor===document.querySelector('.tl-page')"), 'Tab remounted the library'
        page.locator('#ielts-tab-listening').click()
        card=page.locator('.tl-card').filter(has=page.get_by_role('heading',name='Listening Full Test 1',exact=True))
        card.get_by_role('button',name='Analyze Listening Full Test 1',exact=True).click()
        page.wait_for_url('**/results/'+expected['ielts'])
        page.reload(wait_until='networkidle')
        assert '/results/'+expected['ielts'] in page.url
        assert not errors, errors
        print('PASS: original glass setup fits desktop; selections preserve DOM/settings; discussion removed; SAT/IELTS icons open the exact result; ring and search match; analysis reload works.', flush=True)
    finally:
        browser.close()
