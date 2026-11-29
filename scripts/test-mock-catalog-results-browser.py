"""Seed real account storage helpers; verify mock cards and separate practice results."""
import ast,json,os,re
from pathlib import Path
from playwright.sync_api import sync_playwright
tree=ast.parse(Path('scripts/test-midnight-navy-browser.py').read_text(encoding='utf8'));nodes=[]
for n in tree.body:
 if isinstance(n,ast.With):break
 nodes.append(n)
exec(compile(ast.Module(body=nodes,type_ignores=[]),'fixtures','exec'))
OUT=Path('tmp/catalog-results/browser');OUT.mkdir(parents=True,exist_ok=True)
AUTH="localStorage.setItem('profai-language','en');localStorage.setItem('profai-language-source','user');localStorage.setItem('smart-test-pro-auth-v2',JSON.stringify({state:{user:USER,accessToken:'qa',refreshToken:'qa'},version:0}));localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}))".replace('USER',json.dumps(user))
with sync_playwright() as p:
 browser=p.chromium.launch(channel='msedge',headless=True)
 try:
  ctx=browser.new_context(viewport={'width':1632,'height':964},reduced_motion='reduce');ctx.set_default_navigation_timeout(120000);ctx.route('**/api/**',api);ctx.add_init_script(AUTH);page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  seed_path=os.environ.get('CATALOG_QA_SEED')
  if seed_path:
   seed=json.loads(Path(seed_path).read_text(encoding='utf8'));ctx.add_init_script('for(const [key,value] of Object.entries('+json.dumps(seed['storage'])+'))localStorage.setItem(key,value)');expected=seed['expected']
  page.goto(BASE+'/ielts/tests#mocks',wait_until='networkidle',timeout=180000);page.locator('.tl-fullmock-card').first.wait_for(timeout=120000)
  if not seed_path:
   expected=page.evaluate('''async()=>{
    const {getFullMockById,saveFullMockSectionResult}=await import('/src/utils/ieltsMockCatalog.ts');
    const {resolveIeltsTestById}=await import('/src/utils/ieltsTestCatalog.ts');
    const {evaluateReadingAnswers}=await import('/src/utils/ieltsUtils.ts');
    const {saveIeltsObjectiveAttempt}=await import('/src/utils/saveIeltsObjectiveAttempt.ts');
    const {getSATSectionTest}=await import('/src/features/sat/catalog.ts');
    const {createSATAttempt}=await import('/src/features/sat/practiceTest4.ts');
    const {saveSATAttempt}=await import('/src/features/sat/attemptStorage.ts');
    const out={parts:[],sat:{}};
    for(const number of [1,2]){const mock=getFullMockById('full-mock-'+number);const bands=number===1?[7,7.5]:[6.5,7,6,7.5];
     mock.sections.slice(0,bands.length).forEach((s,i)=>{const testId=s.launchPath.split('/').pop();saveFullMockSectionResult(mock.id,s.key,{band:bands[i],completedAt:new Date().toISOString(),testId,result:i<2?{testId,date:new Date().toISOString(),score:bands[i],correctAnswers:30,totalQuestions:40,timeSpent:1800,answers:{'fixture':'answer'}}:undefined})})}
    const mock=getFullMockById('full-mock-3');const test=resolveIeltsTestById(mock.sections[0].launchPath.split('/').pop());
    for(const [part,correct] of [[1,8],[2,7]]){const section=test.sections[part-1];const answers=Object.fromEntries(section.questions.slice(0,correct).map(q=>[q.id,q.correctAnswer]));const analysis=evaluateReadingAnswers([section],answers);const date=new Date(Date.now()+part*1000).toISOString();
     saveIeltsObjectiveAttempt(test,{testId:test.id,date,score:0,correctAnswers:analysis.summary.correctAnswers,totalQuestions:analysis.summary.totalQuestions,timeSpent:600,answers,isPartial:true,detailedBreakdown:{activeSectionIds:[section.id],readingAnalysis:analysis,paperSnapshot:test}},'navy-visual-qa');
     out.parts.push({part,correct:analysis.summary.correctAnswers,total:analysis.summary.totalQuestions})}
    for(const [number,section] of [[3,'math'],[4,'reading-writing'],[5,'math'],[5,'reading-writing'],[6,null],[6,'math']]){const paper=getSATSectionTest(number,section);const attempt=createSATAttempt(paper.id,paper.modules,'practice');attempt.status='submitted';attempt.submittedAt=Date.now();saveSATAttempt(attempt);out.sat[number+':'+section]=attempt.attemptId}
    return out;
   }''')
   storage=page.evaluate('()=>Object.fromEntries(Object.entries(localStorage))');Path('tmp/catalog-results/seed.json').write_text(json.dumps({'storage':storage,'expected':expected}),encoding='utf8');page.reload(wait_until='networkidle')
  page.evaluate('''()=>{const range=document.createRange();range.selectNodeContents(document.querySelector('h1'));const selection=getSelection();selection.removeAllRanges();selection.addRange(range);document.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}))}''')
  assert page.locator('.nova-selection-action').count()==0
  assert page.get_by_role('button',name='Explain this',exact=True).count()==0
  mocks=page.locator('.tl-fullmock-card');assert mocks.count()>=30
  first=page.locator('[data-mock-id="full-mock-1"]');second=page.locator('[data-mock-id="full-mock-2"]');third=page.locator('[data-mock-id="full-mock-3"]')
  assert '7.0' in first.locator('[data-mock-skill="listening"]').inner_text()
  assert 'Overall band' not in first.inner_text()
  assert '7.0' in second.locator('.tl-mock-performance').inner_text()
  assert second.locator('.tl-status').inner_text().strip()=='Completed'
  assert third.locator('.tl-status').inner_text().strip()=='Practice results'
  for part in expected['parts']:assert f"{part['correct']}/{part['total']}" in third.locator('.catalog-practice-results').inner_text().replace('\n','')
  page.locator('.tl-status-bar').get_by_role('button',name=re.compile('^Completed')).click();assert mocks.count()==3
  assert third.is_visible() and 'Overall band' not in third.inner_text()
  page.locator('.tl-status-bar').get_by_role('button',name=re.compile('^All Practices')).click()
  assert page.locator('.tl-header-tools input[type="search"]').is_visible()
  first.locator('.tl-bookmark').click();assert first.locator('.tl-bookmark').get_attribute('aria-pressed')=='true'
  page.reload(wait_until='networkidle');assert page.locator('[data-mock-id="full-mock-1"] .tl-bookmark').get_attribute('aria-pressed')=='true'
  page.locator('.tl-header-tools input').fill('Full Mock 2');page.wait_for_function("document.querySelectorAll('.tl-fullmock-card').length<30")
  assert mocks.locator('h3').evaluate_all('es=>es.every(e=>e.innerText.includes("Full Mock 2"))')
  page.locator('.tl-header-tools input').fill('')
  for route,cards in [('/ielts/tests#mocks','.tl-fullmock-card'),('/ielts/tests#listening','.tl-card'),('/sat/mocks','.ss-test-card')]:
   page.goto(BASE+route,wait_until='networkidle',timeout=120000);page.locator(cards).first.wait_for(timeout=60000)
   assert page.locator('.ss-progress,.tl-saved-progress').count()==0
   if route=='/sat/mocks':
    assert 'Adaptive ? College Board Question Bank' not in page.locator('.ss-test-grid').inner_text()
    assert 'Medium' not in page.locator('.ss-test-grid').inner_text()
    assert page.locator('[data-sat-mock="3"][data-sat-section="full"]').count()==0
   for width,height in [(1632,964),(1280,800),(768,1024),(390,844),(320,740)]:
    page.set_viewport_size({'width':width,'height':height})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(route,width)
    assert page.locator(cards+' h3').evaluate_all('es=>es.every(e=>e.scrollWidth<=e.clientWidth+1)'),(route,width)
    if route=='/sat/mocks':assert page.locator(cards).evaluate_all('es=>es.every(e=>e.getBoundingClientRect().height<=370)'),(route,width)
    page.screenshot(path=str(OUT/(re.sub('[^a-zA-Z0-9]+','-',route).strip('-')+f'-{width}.png')))
  page.set_viewport_size({'width':1632,'height':964})
  sat=page.locator('[data-sat-mock="3"][data-sat-section="math"]')
  assert sat.locator('h3').inner_text().strip()=='Math 3'
  assert '200' in sat.locator('.ss-score').inner_text() and '/800' in sat.locator('.ss-score').inner_text()
  assert '/1600' not in sat.inner_text() and 'Full Mock' not in sat.inner_text()
  sat.locator('.ss-action').click();page.wait_for_url('**/sat/results/'+expected['sat']['3:math'])
  page.goto(BASE+'/sat/mocks',wait_until='networkidle');sat=page.locator('[data-sat-mock="6"][data-sat-section="math"]')
  assert '200' in sat.locator('.ss-score').inner_text() and '/1600' not in sat.inner_text()
  assert page.locator('[data-sat-mock="6"][data-sat-section="full"]').count()==0
  assert page.locator('[data-sat-mock="5"][data-sat-section]').count()==2
  sat.get_by_role('button',name='Retake Math 6',exact=True).click();page.wait_for_url('**/mock/sat/6?section=math&mode=practice')
  assert page.locator('input[name="section"][value="math"]').is_checked()
  page.goto(BASE+'/ielts/tests#listening',wait_until='networkidle');card=page.locator('.tl-card').filter(has=page.get_by_role('heading',name='Listening Full Test 3',exact=True))
  assert 'Band' not in card.locator('.tl-performance').inner_text()
  card.locator('.catalog-practice-results button').first.click();page.wait_for_url('**/results/**');assert '/sat/' not in page.url
  page.goto(BASE+'/ielts/tests#mocks',wait_until='networkidle');page.locator('[data-mock-id="full-mock-2"] .tl-launch').click();page.wait_for_url('**/mock/ielts/full-mock-2')
  assert not errors,errors
  print('PASS: compact landscape cards, independent /800 subject results and review/retake routes, Hard labels, no source banner, saved progress or selection popup, preserved IELTS results, search/bookmarks and five responsive widths.')
 finally:browser.close()
