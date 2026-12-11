"""Real app QA with a synthetic account and intercepted AI; no paid requests."""
import ast
import json
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

# Reuse the existing application API fixtures, without running its browser suite.
tree = ast.parse(Path('scripts/test-midnight-navy-browser.py').read_text(encoding='utf-8'))
prefix = []
for node in tree.body:
    if isinstance(node, ast.With):
        break
    prefix.append(node)
exec(compile(ast.Module(body=prefix, type_ignores=[]), 'navy-fixtures', 'exec'))
BASE = os.environ.get('WRITING_QA_URL', 'http://127.0.0.1:4187')
OUT = Path('artifacts/writing-glass')
OUT.mkdir(parents=True, exist_ok=True)
user.update(id='writing-glass-qa', fullName='Elyor Nishonboyev', nickname='writingqa', role='USER')
original_api = api
jobs = {}
release_results = False

essay = ('International tourism provides substantial income for many destination, but it can also damage the environment and create difficulties for local residents. Although these problems deserve attention, I believe that the economic opportunities offered by tourism outweigh its disadvantages when the industry is managed responsibly.\n\n'
    'One major advantage is the employment that tourism bring to local communities. Visitors spend money on accommodation, transport, food and entertainment, supporting both large companies and small family businesses. For example, a guesthouse may buy vegetables from local farmers and employ residents as cleaners or tour guides.\n\n'
    'However, large numbers of visitors can lead to pollution, damage natural areas and increase housing costs. Local governments can helps by limiting visitor numbers in sensitive locations and investing tourism revenue in public services.\n\n'
    'In conclusion, the economic benefits of international tourism outweigh its disadvantages when local authorities protect the environment and ensure that residents share in the benefits.')
report1 = ('The graph compares radio and television audiences in the UK throughout a typical day in 1992. Overall, radio was more popular during the morning, while television attracted its largest audience in the evening.\n\n'
    'Radio started at around five percent at six in the morning and reached its peak before nine. Its audience then declined during the rest of the day, apart from a small recovery in the early evening.\n\n'
    'Television viewing was low in the morning before rising in the afternoon. Radio reached 60% at its peak. Television reached approximately 47% in the evening, after which viewing figures fell considerably. By the following morning, both services had very small audiences.')
answers = {'writing-full-4-task-1': report1, 'writing-full-4-task-2': essay}
errors2 = [
    {'original': 'many destination', 'corrected': 'many destinations', 'explanation': 'Use a plural noun after many.', 'category': 'grammar'},
    {'original': 'tourism bring', 'corrected': 'tourism brings', 'explanation': 'A singular subject takes a singular verb.', 'category': 'grammar'},
    {'original': 'can helps', 'corrected': 'can help', 'explanation': 'Use the base verb after can.', 'category': 'grammar'},
]

def writing_api(route):
    path = urlparse(route.request.url).path.split('/api/v1')[-1]
    if path == '/ai/generate/writing/submissions':
        body = route.request.post_data_json
        key = body['taskType']
        job_id = f'writing-{key}'
        jobs[job_id] = body
        route.fulfill(status=200, content_type='application/json', body=json.dumps({'id': job_id, 'status': 'PROCESSING', 'retryAfterMs': 200}))
    elif path.startswith('/ai/generate/writing/submissions/'):
        job_id = path.rsplit('/', 1)[-1]
        body = jobs[job_id]
        score = 7 if body['taskType'] == 'task2' else 6.5
        errors = errors2 if body['taskType'] == 'task2' else [{'original': 'Radio reached 60%', 'corrected': 'Radio reached about 27%', 'explanation': 'The source graph shows a radio peak of approximately 27%.', 'category': 'task', 'sourceEvidence': '27%', 'impact': 'detail'}]
        result = {'overallBand': score, 'taskAchievement': score, 'coherenceCohesion': score, 'lexicalResource': score, 'grammaticalRange': score, 'summary': 'Fixture report.', 'errors': errors, 'strengths': [], 'improvements': [], 'correctedVersion': body['response'], 'xpAwarded': 0, 'assessment': {'provider': 'fixture', 'model': 'fixture', 'assessedAt': '2026-12-11T05:00:00.000Z', 'rubricVersion': 'fixture'}}
        payload = {'id': job_id, 'status': 'COMPLETED', 'result': result} if release_results else {'id': job_id, 'status': 'PROCESSING', 'retryAfterMs': 200}
        route.fulfill(status=200, content_type='application/json', body=json.dumps(payload))
    else:
        original_api(route)

seed = """localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');
localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'local-qa',refreshToken:'local-qa-refresh'},version:0}));
localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}));
const draft='profai:writing:draft:writing-glass-qa:writing-full-4';
if(!localStorage.getItem('writing-glass-seeded')) {
localStorage.setItem(draft,JSON.stringify(ANSWERS));
localStorage.setItem(draft+':session',JSON.stringify({phase:'writing',answers:ANSWERS,activeTaskIndex:1,timerEnabled:false,deadline:null}));
localStorage.setItem('writing-glass-seeded','1');}
""".replace('USER', json.dumps(user)).replace('ANSWERS', json.dumps(answers))

with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge', headless=True)
    context = browser.new_context(viewport={'width': 1600, 'height': 1000}, reduced_motion='reduce')
    context.route('**/api/**', writing_api)
    context.add_init_script(seed)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('dialog', lambda dialog: dialog.dismiss())
    try:
        page.goto(BASE + '/ielts/writing/test/writing-full-4', wait_until='networkidle', timeout=180000)
        page.locator('.writing-desk').wait_for(timeout=120000)
        assert page.locator('.liquid-sidebar').count() == 0, 'The active exam remains a focused workspace'
        page.get_by_role('button', name='Submit Full Test', exact=True).click()
        page.get_by_role('heading', name='Submit both responses?', exact=True).locator('..').get_by_role('button', name=re.compile('^submit full test$', re.I)).click()
        page.locator('.wr-pending-card').wait_for()
        sidebar = page.locator('.liquid-sidebar')
        sidebar.wait_for(state='visible')
        pending_box = sidebar.bounding_box()
        assert page.locator('.wr-progress-stages [aria-current="step"]').count() == 1
        assert page.get_by_text('Checking your response', exact=True).count() == 1
        page.get_by_text('Answer saved', exact=True).wait_for()
        assert page.locator('.wr-progress-stages>li').nth(0).get_attribute('data-done') == 'true'
        assert page.locator('.wr-progress-stages>li').nth(1).get_attribute('aria-current') == 'step'
        page.wait_for_function("getComputedStyle(document.querySelector('.wr-step-complete .wr-progress-node')).backgroundColor === 'rgb(22, 131, 93)'")
        assert page.locator('.wr-score').count() == 0, 'Pending work cannot fabricate a score'
        assert page.locator('.wr-pending-card').evaluate('(e)=>e.getBoundingClientRect().left') >= pending_box['x'] + pending_box['width']
        page.screenshot(path=str(OUT / 'checking-desktop.png'), full_page=True)
        release_results = True
        page.locator('.wr-review-grid').wait_for(timeout=45000)
        assert len(jobs) == 2
        box = sidebar.bounding_box()
        assert all(abs(box[key] - pending_box[key]) < 1 for key in ['x', 'y', 'width', 'height']), 'Sidebar geometry is stable from checking to review'
        assert page.locator('.liquid-nav-item.is-current').inner_text() == 'IELTS'
        assert page.locator('.liquid-nav-item').all_inner_texts() == ['Dashboard', 'IELTS', 'SAT', 'Classes', 'University Applications', 'My Results']
        logo = page.locator('.liquid-sidebar .brand-logo-artwork')
        assert logo.evaluate('(e)=>e.naturalWidth===552&&e.naturalHeight===150')
        assert abs(logo.bounding_box()['width'] / logo.bounding_box()['height'] - 552/150) < .02, 'Use the approved logo without distortion'
        page.get_by_role('button', name='Task 2', exact=True).click()
        assert page.locator('.writing-review-heading strong').inner_text() == '7.0'
        assert page.locator('.wr-annotated del').count() == 3
        assert page.locator('.wr-correction-list li').count() == 3
        assert page.locator('.wr-essay-body').evaluate('(e)=>getComputedStyle(e).overflowY') == 'visible'
        assert page.get_by_role('tab').count() == 0
        page.locator('.wr-correction').nth(2).click()
        assert page.locator('.wr-inline-edit[data-selected]').inner_text().startswith('can helps')
        assert page.locator('.wr-edit-tooltip').is_visible()
        page.locator('.wr-inline-edit[data-selected]').press('Escape')
        page.evaluate('window.scrollTo(0,0)')
        page.screenshot(path=str(OUT / 'review-desktop.png'), full_page=True)
        for width, height in [(1920,1080),(1440,900),(1280,800),(1024,800),(768,1024),(390,844)]:
            page.set_viewport_size({'width': width, 'height': height})
            page.evaluate('window.scrollTo(0,0)')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'), f'No overflow at {width}px'
            assert page.locator('.wr-primary').is_visible()
            if width >= 1024:
                assert sidebar.is_visible()
            else:
                assert not sidebar.is_visible()
                assert page.locator('.workspace-mobile-brand .brand-logo-artwork').is_visible()
            page.screenshot(path=str(OUT / f'review-{width}.png'), full_page=True)
        page.locator('.wr-correction').first.click()
        assert page.locator('.wr-edit-tooltip').is_visible()
        page.locator('.wr-inline-edit[data-selected]').press('Escape')
        page.get_by_role('button', name='Task 1', exact=True).click()
        assert page.locator('.wr-annotated del').inner_text() == 'Radio reached 60%'
        assert page.locator('.wr-page-content details svg').count() == 1, 'The source graph remains native SVG'
        page.set_viewport_size({'width':1600,'height':1000})
        page.get_by_role('button', name='Collapse sidebar', exact=True).click()
        assert sidebar.get_attribute('class').find('liquid-sidebar-collapsed') >= 0
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        page.get_by_role('button', name='Expand sidebar', exact=True).click()
        page.reload(wait_until='networkidle')
        page.locator('.wr-review-grid').wait_for()
        assert len(jobs) == 2, 'Saved review reloads without another paid assessment'
        page.locator('.liquid-sidebar a[href="/profile"]').click()
        page.locator('.my-results').wait_for(timeout=120000)
        writing_row = page.locator('.mr-writing-row')
        assert writing_row.count() == 1, 'A full Writing test counts as one result'
        assert page.locator('.mr-rows>.mr-row').count() == 1
        assert writing_row.locator('.mr-score b').inner_text() == '7.0'
        writing_row.locator('.mr-writing-toggle').click()
        assert writing_row.locator('.mr-writing-task-band b').all_inner_texts() == ['6.5', '7.0']
        assert writing_row.locator('.mr-stats').count() == 0
        writing_row.screenshot(path=str(OUT / 'grouped-result-desktop.png'))
        page.set_viewport_size({'width':390,'height':844})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        writing_row.screenshot(path=str(OUT / 'grouped-result-mobile.png'))
        page.set_viewport_size({'width':1600,'height':1000})
        page.get_by_role('button', name='Analyze Task 2', exact=True).click()
        page.locator('.writing-review-page').wait_for()
        assert sidebar.is_visible()
        assert page.locator('.wr-paper').count() == 1
        assert page.locator('.writing-review-page [role="dialog"]').count() == 0, 'Saved Writing is a page, not a nested scrolling modal'
        assert len(jobs) == 2, 'My Results opens saved analysis without regrading'
        assert page.locator('[data-writing-criterion]').count() == 4
        assert page.locator('[data-writing-criterion="TA"] dd>strong').inner_text() == '7.0'
        assert page.locator('.wr-word-count strong').inner_text() == str(len(essay.split()))
        page.screenshot(path=str(OUT / 'saved-review-desktop.png'), full_page=True)
        page.get_by_role('button', name='Back to Tests', exact=True).click()
        page.locator('.my-results').wait_for(timeout=120000)
        assert page.locator('.mr-writing-toggle').get_attribute('aria-expanded') == 'true'
        page.goto(BASE + '/ielts/analysis/writing/writing-full-4', wait_until='networkidle')
        page.locator('.writing-review-page').wait_for()
        assert sidebar.is_visible()
        assert len(jobs) == 2, 'Catalog Analyze also uses stored reports'
        page.get_by_role('button', name='New Writing', exact=True).click()
        page.wait_for_url('**/ielts/writing/tests')
        page.goto(BASE + '/ielts/writing/test/writing-full-4', wait_until='networkidle')
        page.locator('.wr-review-grid').wait_for()
        page.get_by_role('button', name='New Writing', exact=True).click()
        page.get_by_text('Practice Mode', exact=True).first.wait_for()
        assert sidebar.count() == 0, 'Retaking clears the review-only sidebar lease'
        assert not errors, errors
        print('PASS: real app submission -> checking -> review keeps the exact sidebar, approved logo, task selection, correction focus, SVG sources and saved reload; desktop/mobile layouts have no overflow.')
    except Exception:
        if page.locator('.wr-step-complete .wr-progress-node').count():
            print('Progress CSS:', page.locator('.wr-step-complete .wr-progress-node').evaluate('''e=>{const rules=[];const walk=rs=>{for(const r of rs){if(r.selectorText&&r.style&&(r.style.background||r.style.backgroundColor)){try{if(e.matches(r.selectorText))rules.push([r.selectorText,r.style.cssText])}catch{}}if(r.cssRules)walk(r.cssRules)}};for(const s of document.styleSheets){try{walk(s.cssRules)}catch{}}return {html:e.outerHTML,background:getComputedStyle(e).backgroundColor,rules}}'''))
        page.screenshot(path=str(OUT / 'failure.png'), full_page=True)
        print(page.locator('body').inner_text()[:2500])
        print('Page errors:', errors)
        raise
    finally:
        browser.close()
