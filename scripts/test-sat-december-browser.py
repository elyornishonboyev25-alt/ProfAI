"""Local SAT release QA with synthetic accounts and intercepted API requests."""
import ast
import json
import os
import sys
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding='utf-8')

# Reuse the repository's synthetic billing/auth fixture without running its tour.
tree=ast.parse(Path('scripts/test-midnight-navy-browser.py').read_text(encoding='utf-8'))
nodes=[]
for node in tree.body:
    if isinstance(node,ast.With):break
    nodes.append(node)
exec(compile(ast.Module(body=nodes,type_ignores=[]),'synthetic-api-fixture','exec'))
BASE=os.environ.get('SAT_DECEMBER_QA_URL','http://127.0.0.1:5284')
OUT=Path('tmp/sat-dsatuz/browser');OUT.mkdir(parents=True,exist_ok=True)

with sync_playwright() as playwright:
    browser=playwright.chromium.launch(channel='msedge',headless=True)
    context=browser.new_context(viewport={'width':1440,'height':1000},reduced_motion='reduce')
    def local_only(route):
        if urlparse(route.request.url).hostname in ['127.0.0.1','localhost']:route.continue_()
        else:route.abort()
    context.route('**/*',local_only)
    context.route('**/api/**',api)
    context.add_init_script("""if(location.hostname==='127.0.0.1'||location.hostname==='localhost'){
Date.now=()=>Date.parse('2026-12-01T12:00:00+05:00');
localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');
localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}));
sessionStorage.setItem('smarttest-launch-gift-guest-seen','1');
localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'local-qa',refreshToken:'local-qa'},version:0}));}""".replace('USER',json.dumps(user)))
    page=context.new_page();errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    try:
        page.goto(BASE+'/sat/mocks',wait_until='networkidle',timeout=180000)
        shelf=page.locator('#december-predictions')
        shelf.wait_for(timeout=120000)
        assert shelf.locator('[data-sat-collection="december-prediction"]').count()==3
        for number in [1,2,3]:assert shelf.get_by_role('heading',name=f'December Prediction {number}',exact=True).is_visible()
        page.locator('[data-december-prediction-invitation]').wait_for(timeout=15000)
        page.screenshot(path=str(OUT/'catalog-desktop.png'),full_page=False)
        page.get_by_role('button',name='Explore the three mocks').click()
        assert page.locator('[data-december-prediction-invitation]').count()==0
        for width,height in [(1440,1000),(390,844)]:
            page.set_viewport_size({'width':width,'height':height})
            shelf.scroll_into_view_if_needed()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            page.screenshot(path=str(OUT/f'predictions-{width}.png'))
        page.set_viewport_size({'width':1440,'height':1000})
        page.get_by_role('searchbox',name='Search SAT tests').fill('December Prediction')
        assert page.locator('.ss-test-card').count()==3
        page.locator('[data-sat-mock="41"] .ss-action').click()
        page.get_by_role('heading',name='December Prediction 1',exact=True).wait_for()
        page.screenshot(path=str(OUT/'prediction-setup.png'))
        page.locator('.ss-mode-options label').filter(has_text='Practice Mode').click()
        page.get_by_role('button',name='Start Practice Mode',exact=True).click()
        page.locator('.sat-question-paper').wait_for(timeout=120000)
        page.screenshot(path=str(OUT/'prediction-rw1.png'))
        page.goto(BASE+'/sat/mocks',wait_until='networkidle',timeout=120000)
        test_id=page.evaluate("""async()=>{
          const {getSATTest}=await import('/src/features/sat/catalog.ts');
          const {createSATAttempt}=await import('/src/features/sat/practiceTest4.ts');
          const {saveSATAttempt}=await import('/src/features/sat/attemptStorage.ts');
          const test=getSATTest(41), attempt=createSATAttempt(test.id,test.modules,'practice');
          attempt.currentModuleIndex=3;attempt.currentQuestionIndex=18;attempt.eligibilityNoticeAcknowledged=true;
          attempt.moduleStartedAt.math2=Date.now();saveSATAttempt(attempt);return test.id;
        }""")
        page.goto(BASE+'/sat/mock/41/run?testId='+test_id,wait_until='networkidle',timeout=120000)
        page.get_by_role('button',name='Continue saved test',exact=True).click()
        page.locator('.sat-question-number').filter(has_text='19').wait_for()
        page.evaluate('Promise.all([...document.images].map(image=>image.decode().catch(()=>{})))')
        assert page.evaluate('[...document.querySelectorAll(".sat-question-paper img")].every(image=>image.complete&&image.naturalWidth>0)')
        page.screenshot(path=str(OUT/'prediction-math2-q19.png'))
        assert page.locator('.sat-question-paper math').count()>0
        assert page.locator('[data-sat-highlight-block="task"] img').count()==0
        if page.locator('#student-response').count():
            entered='123'
            page.locator('#student-response').fill(entered)
        else:
            entered='A'
            page.locator('.sat-paper-choice').first.click()
        page.get_by_role('button',name='Next',exact=True).click()
        page.locator('.sat-question-number').filter(has_text='20').wait_for()
        page.reload(wait_until='networkidle')
        assert page.locator('.sat-question-number').inner_text().strip()=='20'
        answer=page.evaluate("""async(id)=>{const{loadSATAttempt}=await import('/src/features/sat/attemptStorage.ts');return loadSATAttempt(id)?.answers['math2-19']}""",test_id)
        assert answer==entered,'The original answer and question position survive reload'
        for width,height in [(1440,1000),(390,844)]:
            page.set_viewport_size({'width':width,'height':height})
            page.evaluate('Promise.all([...document.images].map(image=>image.decode().catch(()=>{})))')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            page.screenshot(path=str(OUT/f'prediction-math2-q20-{width}.png'))
        # Unmount the runner before seeding another saved position; its unload
        # persistence must not overwrite this isolated browser fixture.
        page.goto(BASE+'/sat/mocks',wait_until='networkidle',timeout=120000)
        # Verify that genuine original diagrams still use the existing zoom.
        visual_alt=page.evaluate('''async(id)=>{
          const {getSATTest}=await import('/src/features/sat/catalog.ts');
          const {loadSATAttempt,saveSATAttempt}=await import('/src/features/sat/attemptStorage.ts');
          const test=getSATTest(41), attempt=loadSATAttempt(id);
          for(let m=0;m<test.modules.length;m++){
            const q=test.modules[m].questions.findIndex(q=>q.visual);
            if(q>=0){attempt.currentModuleIndex=m;attempt.currentQuestionIndex=q;saveSATAttempt(attempt);return test.modules[m].questions[q].visual.alt;}
          }
          return null;
        }''',test_id)
        assert visual_alt
        page.goto(BASE+'/sat/mock/41/run?testId='+test_id,wait_until='networkidle',timeout=120000)
        resume=page.get_by_role('button',name='Continue saved test',exact=True)
        if resume.count():resume.click()
        page.get_by_role('button',name='Enlarge '+visual_alt,exact=True).click()
        page.get_by_role('dialog',name=visual_alt,exact=True).wait_for()
        page.screenshot(path=str(OUT/'original-source-enlarged.png'))
        page.keyboard.press('Escape')
        assert not errors,errors
        print('PASS: three named predictions, recommendation, catalog/search, setup, runner, typed question notation, original-diagram zoom, answer/reload persistence and desktop/mobile layouts.',flush=True)
    except Exception:
        page.screenshot(path=str(OUT/'failure.png'),full_page=True)
        print(page.locator('body').inner_text()[:2600],flush=True)
        raise
    finally:browser.close()
