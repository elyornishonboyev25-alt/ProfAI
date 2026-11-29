"""Actual SAT UI checks: prior releases, strict exam setup, practice and focus."""
import ast,json,re
from pathlib import Path
from playwright.sync_api import sync_playwright

tree=ast.parse(Path('scripts/test-midnight-navy-browser.py').read_text(encoding='utf8'));nodes=[]
for n in tree.body:
 if isinstance(n,ast.With):break
 nodes.append(n)
exec(compile(ast.Module(body=nodes,type_ignores=[]),'fixtures','exec'))
OUT=Path('tmp/dashboard-library-fix/sat');OUT.mkdir(parents=True,exist_ok=True)
AUTH="localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'qa',refreshToken:'qa'},version:0}));localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}))".replace('USER',json.dumps(user))
with sync_playwright() as p:
 browser=p.chromium.launch(channel='msedge',headless=True);errors=[]
 def context():
  ctx=browser.new_context(viewport={'width':1632,'height':964},reduced_motion='reduce');ctx.route('**/api/**',api);ctx.add_init_script(AUTH);page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));return ctx,page
 try:
  ctx,page=context();page.goto(BASE+'/sat/mocks',wait_until='networkidle',timeout=180000);page.locator('.ss-test-card').first.wait_for(timeout=120000)
  old=page.evaluate('''async()=>{
   const {getSATReviewTests,SAT_TEST_CATALOG}=await import('/src/features/sat/catalog.ts');
   const {createSATAttempt}=await import('/src/features/sat/practiceTest4.ts');
   const {saveSATAttemptToHistory}=await import('/src/features/sat/attemptStorage.ts');
   const current=SAT_TEST_CATALOG[3];const legacy=getSATReviewTests().find(t=>t.mockId===3&&t.id!==current.id&&t.modules.length===4);
   if(!legacy)throw Error('Previous full mock version fixture missing');
   const previous=createSATAttempt(legacy.id,legacy.modules,'exam');previous.status='submitted';previous.submittedAt=Date.now();
   saveSATAttemptToHistory(previous,'submitted');return {attemptId:previous.attemptId,testId:legacy.id};
  }''')
  page.reload(wait_until='networkidle');card=page.locator('.ss-test-card').filter(has=page.get_by_role('heading',name='Full Mock 3',exact=True));card.wait_for()
  assert 'Completed' in card.locator('.ss-badge').inner_text()
  assert 'Previous version score' in card.locator('.ss-score').inner_text()
  assert '400' in card.locator('.ss-score').inner_text()
  assert card.locator('.ss-action').inner_text().strip()=='Review'
  page.locator('.library-sat-search input').click()
  assert page.locator('.library-sat-search input').evaluate('e=>getComputedStyle(e).outlineStyle')=='none'
  assert page.locator('.library-sat-search').evaluate('e=>getComputedStyle(e).outlineStyle')!='none'
  page.screenshot(path=str(OUT/'prior-version-completed.png'))
  card.locator('.ss-action').click();page.wait_for_url('**/sat/results/'+old['attemptId']);page.go_back(wait_until='networkidle')
  card=page.locator('.ss-test-card').filter(has=page.get_by_role('heading',name='Full Mock 3',exact=True));card.get_by_role('button',name='Analyze Full Mock 3',exact=True).click();page.wait_for_url('**/sat/results/'+old['attemptId'])
  assert not page.get_by_role('tab',name='Discussion',exact=True).count()
  page.goto(BASE+'/mock/sat/3',wait_until='networkidle')
  assert 'Test mode' in page.locator('.ss-configuration fieldset').first.locator('legend').inner_text()
  page.locator('input[name="section"][value="math"]').check()
  page.get_by_role('spinbutton',name='Custom time limit in minutes').fill('83')
  page.locator('.ss-mode-options label').filter(has_text='Exam Mode').click()
  assert 'section=' not in page.url
  assert page.locator('input[name="section"][value="full"]').is_checked()
  assert all(item.is_disabled() for item in page.locator('input[name="section"]').all())
  assert all(item.is_disabled() for item in page.locator('input[name="timing"]').all())
  assert page.get_by_role('spinbutton',name='Custom time limit in minutes').is_disabled()
  assert page.locator('.ss-break input').is_checked() and page.locator('.ss-break input').is_disabled()
  assert page.locator('.ss-utilities .ss-icon, .ss-utilities .ss-language').count()==0
  assert page.get_by_role('link',name='My Results',exact=True).is_visible()
  page.reload(wait_until='networkidle')
  assert page.locator('input[name="section"][value="full"]').is_checked()
  assert all(item.is_disabled() for item in page.locator('input[name="section"]').all())
  for width,height in [(2254,1188),(1632,964),(1280,800),(1024,900),(768,1024),(390,844),(320,740)]:
   page.set_viewport_size({'width':width,'height':height})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
   assert page.locator('.ss-section-option').evaluate_all('es=>es.every(e=>e.scrollWidth<=e.clientWidth+1)'),width
   assert page.locator('.ss-option-top > span:nth-child(2)').evaluate_all('es=>es.every(e=>e.scrollWidth<=e.clientWidth+1)'),width
   page.screenshot(path=str(OUT/f'exam-setup-{width}.png'),full_page=True)
  page.set_viewport_size({'width':1632,'height':964})
  page.get_by_role('button',name='Start Exam Mode',exact=True).click();page.locator('.sat-exam-viewport').wait_for(timeout=60000)
  saved=page.evaluate('''async()=>{const {SAT_TEST_CATALOG}=await import('/src/features/sat/catalog.ts');const {loadSATAttempt,loadSATAttemptHistory}=await import('/src/features/sat/attemptStorage.ts');const test=SAT_TEST_CATALOG[3];const attempt=loadSATAttempt(test.id);return {mode:attempt.mode,config:attempt.configuration,durations:attempt.modules?.map(m=>m.durationSeconds),paperDurations:test.modules.map(m=>m.durationSeconds),deadline:attempt.moduleDeadlines[test.modules[0].id],started:attempt.startedAt,history:loadSATAttemptHistory().some(h=>h.attempt.testId!==test.id&&h.attempt.status==='submitted')}}''')
  assert saved['mode']=='exam' and saved['config']['timing']=='standard' and saved['config']['breakEnabled']
  assert abs(saved['deadline']-saved['started']-saved['paperDurations'][0]*1000)<1000,saved
  assert saved['paperDurations']==[1920,1920,2100,2100] and saved['history'],saved
  ctx.close()
  for timing in ['custom','untimed']:
   ctx,page=context();page.goto(BASE+'/mock/sat/3?section=reading-writing',wait_until='networkidle',timeout=120000)
   assert not page.locator('input[name="section"][value="math"]').is_disabled()
   assert not page.get_by_role('spinbutton',name='Custom time limit in minutes').is_disabled()
   if timing=='custom':page.get_by_role('spinbutton',name='Custom time limit in minutes').fill('83')
   else:page.locator('.ss-timing-row').filter(has_text='Untimed practice').click()
   page.get_by_role('button',name='Start Practice Mode',exact=True).click();page.locator('.sat-exam-viewport').wait_for(timeout=60000)
   saved=page.evaluate('''async()=>{const {getSATSessionTest}=await import('/src/features/sat/sessionTest.ts');const {loadSATAttempt}=await import('/src/features/sat/attemptStorage.ts');const {readActiveTestPaper}=await import('/src/utils/activeTestPaper.ts');const test=getSATSessionTest(3,'reading-writing');const attempt=loadSATAttempt(test.id);const paper=readActiveTestPaper(`profai:sat:${test.id}:attempt:v1`);return {mode:attempt.mode,config:attempt.configuration,count:paper.modules.length,total:paper.modules.reduce((n,m)=>n+m.durationSeconds,0)}}''')
   assert saved['mode']=='practice' and saved['config']['timing']==timing and saved['count']==2,saved
   if timing=='custom':assert saved['total']==83*60,saved
   ctx.close()
  assert not errors,errors
  print('PASS: previous-version result produces Completed/Review and opens its saved attempt; Analyze opens the exact result; mode-first Exam locks full SAT/official module times/break; seven widths without clipped card text; Practice supports section/custom/untimed; rounded search focus without inner rectangle; old history preserved.')
 finally:browser.close()
