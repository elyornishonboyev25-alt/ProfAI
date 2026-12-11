import assert from 'node:assert/strict'
import { getSATCatalogSectionResults } from '@/features/sat/catalogResults'
import { getSATCatalogEntries } from '@/features/sat/catalogEntries'
import { getSATSectionTest, getSATReviewTests } from '@/features/sat/catalog'
import { createSATAttempt } from '@/features/sat/practiceTest4'
import { saveSATAttempt, loadSATAttempt } from '@/features/sat/attemptStorage'
import { objectiveCatalogResult, writingCatalogResult } from '@/utils/ieltsCatalogResults'
import { useAuthStore } from '@/store/authStore'
import type { AuthUser } from '@/types/platform'
import type { ReadingAnalysisHistoryEntry } from '@/utils/readingAnalysisStorage'
import type { WritingAnalysisEntry } from '@/utils/writingAnalysisStorage'

export async function run() {
  localStorage.clear()
  useAuthStore.setState({ user: { id: 'section-result-owner' } as AuthUser })
  try {
    const part = (number: number, correct: number, savedAt: string): ReadingAnalysisHistoryEntry => ({ attemptKey: `part-${number}-${savedAt}`, testId: 'test', savedAt, isPartial: true, bandScore: 0, correctAnswers: correct, totalQuestions: 10, sectionSummaries: [{ partNumber: number, correctAnswers: correct, totalQuestions: 10 }] } as ReadingAnalysisHistoryEntry)
    const parts = [part(1, 3, '2026-10-01'), part(1, 8, '2026-10-03'), part(2, 7, '2026-10-02')]
    const result = objectiveCatalogResult(parts, 'test', 4)
    assert.deepEqual(result.practiceResults?.map(item => [item.label,item.score,item.maximum]), [['Part 1',8,10],['Part 2',7,10]])
    assert.equal(result.completed,false)
    assert.equal(result.band,undefined)
    assert.equal(result.scoreLabel,'15/20 correct')
    const full = { ...part(1,25,'2026-10-04'), isPartial:false, totalQuestions:40, bandScore:6.5 }
    const withFull=objectiveCatalogResult([...parts,full],'test',4)
    assert.equal(withFull.band,6.5)
    assert.equal(withFull.practiceResults?.length,2,'individual practice stays visible alongside a full result')
    const writing=writingCatalogResult([{testId:'task-1',savedAt:'2026-10-01',overallBand:7} as WritingAnalysisEntry],{id:'writing',tasks:[{id:'task-1',taskType:'task1'},{id:'task-2',taskType:'task2'}]})
    assert.equal(writing.completed,undefined)
    assert.deepEqual(writing.practiceResults,[{label:'Task 1',score:7,maximum:9}])
    for (const section of ['math','reading-writing'] as const) {
      const paper=getSATSectionTest(3,section);const attempt=createSATAttempt(paper.id,paper.modules,'practice')
      attempt.status='submitted';attempt.submittedAt=Date.now();saveSATAttempt(attempt)
    }
    const subjects=getSATCatalogSectionResults(3)
    assert.equal(subjects.length,2)
    assert.deepEqual(subjects.map(item=>[item.section,item.score,item.total]),[['reading-writing',200,54],['math',200,44]])
    assert.equal(loadSATAttempt(getSATSectionTest(3).id),null,'subject practice never manufactures a full SAT attempt')
    let entries=getSATCatalogEntries(3)
    assert.deepEqual(entries.map(row=>[row.section,row.score,row.maximum]),[['reading-writing',200,800],['math',200,800]],'completed subjects replace the unused full mock card')
    const fullPaper=getSATSectionTest(3)
    const fullAttempt=createSATAttempt(fullPaper.id,fullPaper.modules,'exam');fullAttempt.status='submitted';fullAttempt.submittedAt=Date.now()-10000;saveSATAttempt(fullAttempt)
    assert.equal(getSATCatalogEntries(3).some(row=>!row.section),false,'subject cards never mix their result with a historical full mock score')
    assert.equal(loadSATAttempt(fullPaper.id)?.attemptId,fullAttempt.attemptId,'hiding the full card preserves its actual result')
    const activeFull=createSATAttempt(fullPaper.id,fullPaper.modules,'exam');saveSATAttempt(activeFull)
    entries=getSATCatalogEntries(3)
    assert.equal(entries.length,2,'an empty full launch cannot displace actual subject results')
    activeFull.answers[fullPaper.modules[0].questions[0].id]='A';saveSATAttempt(activeFull)
    entries=getSATCatalogEntries(3)
    assert.equal(entries.length,3,'a full mock with real answers remains resumable alongside subjects')
    assert.equal(entries[0].active,true)
    const newerFull={...fullAttempt,submittedAt:Date.now()+10000};saveSATAttempt(newerFull)
    assert.equal(getSATCatalogEntries(3)[0].section,undefined,'a newer completed full mock replaces older subject work')
    assert.equal(getSATCatalogEntries(3).length,1)
    const historical=getSATReviewTests().find(paper=>paper.mockId===3&&paper.id!==getSATSectionTest(3,'math').id&&paper.modules.length===2&&paper.modules.every(module=>module.section==='math'))!
    assert.ok(historical)
    const latest=createSATAttempt(historical.id,historical.modules,'practice');latest.status='submitted';latest.submittedAt=Date.now()+5000;saveSATAttempt(latest)
    assert.equal(getSATCatalogSectionResults(3).find(item=>item.section==='math')?.attempt.attemptId,latest.attemptId,'latest historical subject remains reviewable')
    useAuthStore.setState({user:{id:'different-owner'} as AuthUser})
    assert.equal(getSATCatalogSectionResults(3).length,0,'results cannot leak to another account')
    assert.equal(getSATCatalogEntries(3).length,1)
    assert.equal(getSATCatalogEntries(3)[0].completed,false,'subject card status belongs to its account')
    console.log('PASS: latest IELTS part results, preserved full bands, individual Writing task bands, SAT /800 subjects and historical review, without fabricated full totals or cross-account results')
  } finally { useAuthStore.setState({user:null});localStorage.clear() }
}
