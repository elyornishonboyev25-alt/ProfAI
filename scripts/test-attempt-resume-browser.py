"""Exercise the real SAT runner across reload with a synthetic local account."""
import ast
import json
import re
from pathlib import Path
from playwright.sync_api import sync_playwright

nodes = []
for node in ast.parse(Path('scripts/test-catalog-scroll-browser.py').read_text(encoding='utf8')).body:
    if isinstance(node, ast.With):
        break
    nodes.append(node)
exec(compile(ast.Module(body=nodes, type_ignores=[]), 'fixtures', 'exec'))
OUT = Path('tmp/attempt-resume-browser')
OUT.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge', headless=True)
    context = browser.new_context(viewport={'width': 1440, 'height': 900})
    context.route('**/api/**', api)
    context.route('https://www.googletagmanager.com/**', lambda route: route.abort())
    context.route_web_socket('**', lambda socket: None)
    context.add_init_script(AUTH)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    try:
        page.goto(BASE + '/sat/mocks', wait_until='networkidle', timeout=120000)
        page.locator('.ss-test-card').first.wait_for(timeout=120000)
        print('Catalog ready, seeding attempt', flush=True)
        saved = page.evaluate('''async () => {
          const {getSATSectionTest} = await import('/src/features/sat/catalog.ts');
          const {createSATAttempt} = await import('/src/features/sat/practiceTest4.ts');
          const {saveSATAttempt} = await import('/src/features/sat/attemptStorage.ts');
          const test = getSATSectionTest(1, null);
          const previous = {...createSATAttempt(test.id, test.modules, 'practice'), status: 'submitted', submittedAt: Date.now() - 86400000};
          saveSATAttempt(previous);
          const attempt = createSATAttempt(test.id, test.modules, 'practice');
          saveSATAttempt(attempt);
          return {testId: test.id, questionId: test.modules[0].questions[0].id, attemptId: attempt.attemptId, previousId: previous.attemptId};
        }''')
        print('Attempt seeded', saved['testId'], flush=True)
        page.goto(BASE + '/sat/mock/1/run?testId=' + saved['testId'], wait_until='domcontentloaded')
        print('Runner document loaded', flush=True)
        page.get_by_role('button', name='Continue saved test', exact=True).click(timeout=120000)
        print('Continue clicked', flush=True)
        page.get_by_role('radio').nth(1).click(timeout=120000)
        page.get_by_role('button', name='Mark for Review', exact=True).click()
        page.get_by_role('button', name='Highlights & Notes', exact=True).click()
        page.get_by_role('button', name='Add note', exact=True).click()
        page.locator('#sat-note-text').fill('Remember this reasoning after refresh')
        page.get_by_role('button', name='Save note', exact=True).click()
        page.get_by_role('button', name='Close notes', exact=True).click()
        page.get_by_role('button', name='Next', exact=True).click()
        print('Answers saved, refreshing', flush=True)
        page.reload(wait_until='domcontentloaded')
        page.get_by_role('button', name='Next', exact=True).wait_for(timeout=120000)
        checkpoint = page.evaluate('''async id => {
          const {loadSATAttempt} = await import('/src/features/sat/attemptStorage.ts');
          return loadSATAttempt(id);
        }''', saved['testId'])
        assert checkpoint['attemptId'] == saved['attemptId']
        assert checkpoint['currentQuestionIndex'] == 1
        assert checkpoint['answers'][saved['questionId']] == 'B'
        assert saved['questionId'] in checkpoint['flagged']
        assert checkpoint['notes'][saved['questionId']][0]['text'] == 'Remember this reasoning after refresh'
        page.get_by_role('button', name='Back', exact=True).click()
        assert page.get_by_role('radio').nth(1).get_attribute('aria-checked') == 'true'
        assert page.get_by_role('button', name='Marked for Review', exact=True).get_attribute('aria-pressed') == 'true'
        page.screenshot(path=str(OUT / 'resumed-sat.png'), full_page=True)
        page.goto(BASE + '/sat/mocks', wait_until='networkidle')
        page.set_viewport_size({'width': 390, 'height': 844})
        page.get_by_role('button', name=re.compile(r'^In Progress')).click()
        active_card = page.locator('.ss-test-card').filter(has_text='In Progress').first
        active_card.locator('.draft-actions summary').click()
        active_card.get_by_role('button', name='Start again', exact=True).click()
        page.get_by_role('alertdialog').get_by_role('button', name='Cancel', exact=True).click()
        active_card.locator('.draft-actions summary').click()
        active_card.get_by_role('button', name='Remove progress', exact=True).click()
        page.get_by_role('alertdialog').get_by_role('button', name='Remove progress', exact=True).click()
        page.get_by_role('alertdialog').wait_for(state='detached')
        retained = page.evaluate('''async ids => {
          const {loadSATAttempt, loadSATAttemptHistory} = await import('/src/features/sat/attemptStorage.ts');
          return {draft: loadSATAttempt(ids.testId), previous: loadSATAttemptHistory().find(entry => entry.id === ids.previousId)};
        }''', saved)
        assert retained['draft'] is None
        assert retained['previous']['attempt']['status'] == 'submitted'
        page.evaluate('''async () => {
          const {getIeltsReadingUnifiedCatalog} = await import('/src/utils/ieltsTrackCatalog.ts');
          const testId = getIeltsReadingUnifiedCatalog()[0].testId;
          const {accountStorageFor} = await import('/src/utils/accountStorage.ts');
          const owner = 'navy-visual-qa';
          const section = (partNumber, correctAnswers) => ({partNumber, correctAnswers, totalQuestions: 13});
          accountStorageFor(owner).setItem(`smarttest-reading-analysis-history-v1:${owner}`, JSON.stringify([{
            attemptKey: 'browser-two-passage-practice', testId, savedAt: new Date().toISOString(),
            isPartial: false, bandScore: 2, correctAnswers: 11, totalQuestions: 26,
            sectionSummaries: [section(1, 4), section(2, 7)]
          }]));
        }''')
        page.goto(BASE + '/ielts/tests#reading', wait_until='networkidle')
        reading = page.locator('.tl-card').first
        reading.get_by_text('11/26 correct', exact=True).wait_for()
        assert 'Band' not in reading.inner_text()
        assert reading.bounding_box()['height'] < 400
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.screenshot(path=str(OUT / 'compact-practice-mobile.png'), full_page=True)
        assert not errors, errors
        print('PASS: SAT reload preserves answers, notes, flag and current question; catalog actions retain completed history; mobile partial results stay compact without a full band')
    except Exception:
        page.screenshot(path=str(OUT / 'failure.png'), full_page=True)
        (OUT / 'failure.txt').write_text(page.locator('body').inner_text() + '\n' + str(errors), encoding='utf8')
        raise
    finally:
        browser.close()
