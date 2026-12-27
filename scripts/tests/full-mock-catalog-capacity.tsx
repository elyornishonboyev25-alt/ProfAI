import assert from 'node:assert/strict'
import {getFullMockCatalog,getFullMockById,TOTAL_FULL_MOCKS,saveFullMockSectionResult,getFullMockResults,getFullMockResultGroups,markFullMockSectionComplete,FULL_MOCK_PROGRESS_STORAGE_KEY,fullMockLaunchState,getFullMockSectionRedirect,getFullMockPendingSection,retakeFullMock,getFullMockAttempts} from '@/utils/ieltsMockCatalog'
import {getWritingFullTestById} from '@/data/writingTestData'
import {findIeltsSpeakingFullMock} from '@/utils/ieltsSpeakingCatalog'
import {resolveIeltsTestById} from '@/utils/ieltsTestCatalog'
import {getIeltsVisibleFullTestCatalog,isAvailableIeltsTrackTest} from '@/utils/ieltsTrackCatalog'
import {getQuestionSlotCount} from '@/utils/ieltsQuestionSlots'
import {isFreeStudyResource} from '@/features/billing/studyResources'
import {accountStorageFor} from '@/utils/accountStorage'
export function run(){
 localStorage.clear()
 const mocks=getFullMockCatalog()
 assert.equal(mocks.length,71);assert.equal(TOTAL_FULL_MOCKS,71)
 assert.equal(mocks.filter(m=>m.cambridge).length,44)
 const used=new Set<string>()
 for(const [offset,mock] of mocks.entries()){
  assert.equal(mock.index,offset+1);assert.equal(mock.fullyReady,true);assert.equal(mock.readyCount,4)
  assert.deepEqual(mock.sections.map(s=>s.key),['listening','reading','writing','speaking'])
  assert.equal(getFullMockById(mock.id),mock)
  for(const section of mock.sections){
   const id=section.launchPath!.split('/').pop()!
   assert.ok(!used.has(id),`paper reused: ${id}`);used.add(id)
   if(mock.cambridge)assert.equal(id,`cambridge-${mock.cambridge.book}-test-${mock.cambridge.test}-${section.key}`)
   if(section.key==='listening'||section.key==='reading'){
    assert.ok(isAvailableIeltsTrackTest(section.key,id));const paper=resolveIeltsTestById(id)!
    assert.equal(paper.totalQuestions,40);assert.equal(paper.type,'Academic')
    assert.equal(paper.sections.length,section.key==='listening'?4:3)
    assert.deepEqual(paper.sections.flatMap(s=>s.questions.flatMap(q=>Array.from({length:getQuestionSlotCount(q)},(_,i)=>q.number+i))),Array.from({length:40},(_,i)=>i+1))
   }else if(section.key==='writing'){const paper=getWritingFullTestById(id)!;assert.ok(paper?.available);assert.deepEqual(paper.tasks.map(t=>t.taskType),['task1','task2'])}
   else assert.ok(findIeltsSpeakingFullMock(id)?.available)
  }
  const first=getFullMockPendingSection(mock.id)!
  assert.equal(getFullMockSectionRedirect(mock.id,'listening',first.launchPath!),null)
  assert.equal(fullMockLaunchState(mock.id,'reading').mock.id,mock.id)
 }
 const eligibleReading=getIeltsVisibleFullTestCatalog('reading').filter(e=>isAvailableIeltsTrackTest('reading',e.testId))
 assert.equal(eligibleReading.length,mocks.length,'every usable Reading paper is included, the limiting skill')
 assert.ok(eligibleReading.every(e=>used.has(e.testId)))
 assert.equal(mocks.filter(m=>isFreeStudyResource(`mock:ielts:${m.id}`)).length,5)
 // All original IDs still point to the exact historical paper, including withdrawn papers.
 const legacy=getFullMockById('full-mock-6')!
 assert.equal(legacy.sections[1].launchPath,'/test/reading/reading-roadmap-full-1')
 assert.equal(getFullMockById('full-mock-1')!.sections[1].reviewPath,'/test/reading/cambridge-1-reading-1')
 saveFullMockSectionResult(legacy.id,'listening',{band:7,testId:'ielts-listening-6',completedAt:'2026-12-26'})
 assert.ok(getFullMockResultGroups().some(g=>g.mockId===legacy.id),'old saved attempts remain in My Results')
 // Three-digit IDs survive completion, scoring, archive and retake.
 const last=mocks.at(-1)!
 assert.equal(last.id,'full-mock-106')
 for(const s of last.sections){markFullMockSectionComplete(last.id,s.key);saveFullMockSectionResult(last.id,s.key,{band:7,testId:s.launchPath!.split('/').pop()!,completedAt:'2026-12-26'})}
 assert.equal(JSON.parse(accountStorageFor('guest').getItem(FULL_MOCK_PROGRESS_STORAGE_KEY)!)[last.id].length,4)
 assert.ok(getFullMockAttempts().some(a=>a.mockId===last.id&&a.overallBand===7))
 assert.equal(retakeFullMock(last.id),true);assert.deepEqual(getFullMockResults(last.id),{})
 assert.ok(getFullMockAttempts().some(a=>a.mockId===last.id&&a.archived))
 assert.equal(getFullMockById('full-mock-00036'),null)
 assert.equal(getFullMockById('full-mock-999999'),null)
 console.log('PASS: 71 complete mocks, 44 exact Cambridge sets, all 284 paper assignments unique; maximum Reading coverage, 5 free mocks, legacy history and three-digit retake preserved')
}
