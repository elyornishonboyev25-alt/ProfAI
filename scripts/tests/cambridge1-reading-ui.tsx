import assert from 'node:assert/strict'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import '@/i18n'
import ReadingInterface from '@/components/IELTSReadingInterface'
import TestInterface from '@/pages/TestInterface'
import { cambridge1ReadingTests } from '@/data/cambridge1ReadingTests'
import { resolveIeltsTestById } from '@/utils/ieltsTestCatalog'
import { getIeltsFullTestCatalog, getIeltsReadingUnifiedCatalog, getIeltsVisibleFullTestCatalog, isAvailableIeltsTrackTest, isIeltsTrackCatalogTest } from '@/utils/ieltsTrackCatalog'
import { getFullMockById } from '@/utils/ieltsMockCatalog'
import { calculateIeltsPaperBandScore, evaluateReadingAnswers } from '@/utils/ieltsUtils'
import { resolveAnswerEvidence, sourceBlocks, findSourceRanges } from '@/utils/answerEvidence'
import { ieltsResultDetails } from '@/features/learningCenter/ieltsResultDetails'
import { accountStorageFor } from '@/utils/accountStorage'
import { saveReviewState, loadReviewState } from '@/utils/resultsReviewState'
import { ieltsPaperBand, ieltsPaperTotal } from '../../backend/src/services/ieltsPaperScoring.service'
import { ieltsObjectiveDetailsSchema } from '../../backend/src/services/ieltsObjectiveDetails.service'
import type { TestResult } from '@/types/ieltsTypes'

export async function run() {
  const catalog = getIeltsReadingUnifiedCatalog()
  assert.deepEqual(catalog.map(entry => entry.index), Array.from({ length: catalog.length }, (_, i) => i + 1))
  assert.equal(catalog[0].testId, 'reading-roadmap-full-1')
  assert.equal(catalog.find(entry => entry.testId === 'ielts-reading-full-vol1')!.index, 13)
  assert.deepEqual(getIeltsFullTestCatalog('reading').map(entry => entry.testId), catalog.map(entry => entry.testId))
  assert.equal(new Set(catalog.map(entry => entry.testId)).size, catalog.length)
  const visible = getIeltsVisibleFullTestCatalog('reading')
  assert.deepEqual(visible.map(entry => entry.index), Array.from({ length: visible.length }, (_, i) => i + 1))
  assert.equal(visible[43].testId, 'cambridge-21-test-4-reading')
  assert.deepEqual(visible[44], { ...catalog[0], index: 45, title: 'Reading Full Test 45', coverNumber: 1 })
  assert.equal(visible[45].testId, 'reading-roadmap-full-2')
  assert.equal(getFullMockById('full-mock-6')!.sections[1].launchPath, '/test/reading/reading-roadmap-full-1')
  for (const testId of ['reading-roadmap-full-1', 'ielts-reading-full-vol1']) {
    assert.ok(resolveIeltsTestById(testId)!.title.startsWith(`IELTS Reading Full Test ${visible.find(entry => entry.testId === testId)!.index}`))
  }
  assert.deepEqual(cambridge1ReadingTests.map(test => test.totalQuestions), [40, 41, 38, 39, 41])
  let evidenceCount = 0
  for (const test of cambridge1ReadingTests) {
    assert.equal(visible.some(entry => entry.testId === test.id), false)
    assert.equal(isIeltsTrackCatalogTest('reading', test.id), false)
    assert.equal(isAvailableIeltsTrackTest('reading', test.id), false)
    assert.equal(resolveIeltsTestById(test.id)!.id, test.id)
    const answers = Object.fromEntries(test.sections.flatMap(s => s.questions.map(q => [q.id, Array.isArray(q.correctAnswer) ? q.correctAnswer : q.correctAnswer.split(' / ')[0]])))
    const analysis = evaluateReadingAnswers(test.sections, answers)
    assert.equal(analysis.summary.correctAnswers, test.totalQuestions)
    assert.equal(calculateIeltsPaperBandScore(test, test.totalQuestions, test.totalQuestions), 9)
    assert.equal(calculateIeltsPaperBandScore(test, 0, 0), 0)
    assert.equal(calculateIeltsPaperBandScore(test, 0, test.totalQuestions), 2)
    assert.equal(ieltsPaperTotal(test.id), test.totalQuestions)
    for (let marks = 0; marks <= test.totalQuestions; marks++) {
      assert.equal(calculateIeltsPaperBandScore(test, marks, test.totalQuestions), ieltsPaperBand(test.id, marks, test.totalQuestions), `${test.id}: server and client grade ${marks} identically`)
    }
    const result: TestResult = { testId: test.id, date: '2026-12-11T10:00:00Z', score: 9, correctAnswers: test.totalQuestions, totalQuestions: test.totalQuestions, timeSpent: 3600, answers, detailedBreakdown: { activeSectionIds: test.sections.map(s => s.id), readingAnalysis: analysis } }
    const details = ieltsResultDetails(test, result)!
    assert.equal(details.partial, false, `${test.id}: original question count is a complete paper`)
    assert.equal(details.bandScore, 9)
    assert.equal(ieltsObjectiveDetailsSchema.safeParse(details).success, true, `${test.id}: server accepts original full-paper total`)
    assert.equal(ieltsObjectiveDetailsSchema.safeParse({ ...details, total: 40 }).success, test.totalQuestions === 40)
    const partial = { ...result, isPartial: true }
    assert.equal(ieltsResultDetails(test, partial)!.bandScore, undefined)
    for (const section of test.sections) for (const question of section.questions) {
      const evidence = resolveAnswerEvidence(section, question)
      assert.ok(['answer', 'not-given', 'not-mentioned'].includes(evidence.state), `${question.id}: precise evidence or honest absence`)
      for (const quote of question.answerEvidence ?? []) assert.ok(sourceBlocks(section).some(block => (!quote.paragraphLabel || quote.paragraphLabel === block.label) && findSourceRanges(block.text, quote.quote).length), question.id)
      if (Array.isArray(question.correctAnswer)) {
        const indices = new Set(evidence.ranges.flatMap(range => range.answerIndices ?? (range.answerIndex === undefined ? [] : [range.answerIndex])))
        assert.deepEqual([...indices].sort(), question.correctAnswer.map((_, index) => index))
      }
      evidenceCount++
    }
  }
  // Original book keys, independently checked against printed answer pages 131–148.
  assert.deepEqual(cambridge1ReadingTests[0].sections[0].questions.map(q => q.correctAnswer), ['preserve','unaware','chance','friction','rotating','percussion','Eskimos','despite','F','D','E','C','G','A','C'])
  assert.deepEqual(cambridge1ReadingTests[1].sections[0].questions.slice(0, 7).map(q => q.correctAnswer), ['B','D','C','B','A','C','E'])
  assert.deepEqual(cambridge1ReadingTests[2].sections[0].questions.slice(0, 6).map(q => q.correctAnswer), ['vi','ii','x','viii','iv','ix'])
  assert.deepEqual(cambridge1ReadingTests[3].sections[0].questions.slice(0, 5).map(q => q.correctAnswer), ['viii','i','ix','iii','vi'])
  assert.deepEqual(cambridge1ReadingTests[4].sections[0].questions.slice(0, 4).map(q => q.correctAnswer), ['D','A','C','E'])
  console.log(`PASS: Reading 45 starts with Cambridge 9, five retired papers retain 199 raw answer slots and ${evidenceCount} evidence records for review`)

  const container = document.getElementById('root')!
  const retired = cambridge1ReadingTests[0]
  const retiredPath = `/test/reading/${retired.id}`
  assert.equal(getFullMockById('full-mock-1')!.sections[1].launchPath, null)
  assert.equal(getFullMockById('full-mock-1')!.sections[1].reviewPath, retiredPath)
  const renderRoute = async (state: object) => {
    const root = createRoot(container)
    try {
      await act(async () => root.render(<MemoryRouter initialEntries={[{ pathname: retiredPath, state }]}><Routes>
        <Route path="/test/:type/:id" element={<TestInterface />} />
        <Route path="/ielts/reading/tests" element={<p>Reading catalog</p>} />
      </Routes></MemoryRouter>))
      return {
        text: container.textContent,
        readOnly: Boolean(container.querySelector('input[data-source-question]:disabled, select[data-source-question]:disabled')),
      }
    } finally {
      await act(async () => root.unmount())
    }
  }
  assert.match((await renderRoute({ sourceTest: retired })).text!, /Reading catalog/, 'The withdrawn route redirects even with cached launch data')
  const savedResult: TestResult = { testId: retired.id, date: '2026-12-11', score: 0, correctAnswers: 0, totalQuestions: 40, timeSpent: 3600, answers: {} }
  const review = await renderRoute({ reviewPayload: { result: savedResult } })
  assert.match(review.text!, /How fire leapt to life/i)
  assert.ok(review.readOnly, 'The retired route still opens submitted attempts in read-only mode')

  for (const [paperIndex, sectionIndex, diagram, number] of [[1,1,'beehive',20],[2,0,'corpus',7],[3,0,'ribbon',6],[4,0,'iron',1]] as const) {
    localStorage.clear()
    const paper = cambridge1ReadingTests[paperIndex]
    const section = paper.sections[sectionIndex]
    const test = { ...paper, sections: [section] }
    const question = section.questions.find(q => q.number === number)!
    const answer = Array.isArray(question.correctAnswer) ? question.correctAnswer[0] : question.correctAnswer.split(' / ')[0]
    let root = createRoot(container)
    await act(async () => root.render(<MemoryRouter><ReadingInterface test={test} launchPreset={{ mode: 'practice' }} onComplete={() => {}} onExit={() => {}} /></MemoryRouter>))
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 2300)) })
    const figure = container.querySelector(`[data-reading-diagram="${diagram}"]`)!
    assert.ok(figure?.querySelector('svg path'), `${diagram}: original native vector drawing`)
    assert.equal(figure.querySelectorAll('img,image,canvas').length, 0, `${diagram}: no raster or decoder`)
    const control = figure.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-source-question="${question.id}"]`)!
    assert.equal(control.disabled, false)
    await act(async () => {
      if (control instanceof window.HTMLSelectElement) { control.value = answer; control.dispatchEvent(new window.Event('change', { bubbles: true })) }
      else { Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(control, answer); control.dispatchEvent(new window.Event('input', { bubbles: true })) }
    })
    await act(async () => window.dispatchEvent(new window.Event('pagehide')))
    const saved = JSON.parse(accountStorageFor('guest').getItem(`ielts_test_session_${test.id}`)!)
    assert.equal(saved.answers[question.id], answer, `${diagram}: answer entered on drawing persists`)
    await act(async () => root.unmount())
    root = createRoot(container)
    await act(async () => root.render(<MemoryRouter><ReadingInterface test={test} launchPreset={{ mode: 'practice' }} onComplete={() => {}} onExit={() => {}} /></MemoryRouter>))
    assert.equal(container.querySelector<HTMLInputElement>(`[data-source-question="${question.id}"]`)!.value, answer, `${diagram}: reload restores on-diagram answer`)
    await act(async () => root.unmount())
    const result: TestResult = { testId: paper.id, date: '2026-12-11T10:00:00Z', score: 0, correctAnswers: 1, totalQuestions: paper.totalQuestions, timeSpent: 3600, answers: saved.answers }
    saveReviewState(paper.id, { test: paper, result })
    const restored = loadReviewState(paper.id)!
    root = createRoot(container)
    await act(async () => root.render(<MemoryRouter><ReadingInterface test={test} reviewPayload={{ result: restored.result, showCorrectAnswers: true, initialQuestionId: question.id }} onComplete={() => { throw Error('Review submitted') }} onExit={() => {}} /></MemoryRouter>))
    const reviewed = container.querySelector<HTMLInputElement>(`[data-source-question="${question.id}"]`)!
    assert.equal(reviewed.value, answer)
    assert.equal(reviewed.disabled, true)
    assert.ok(container.querySelector(`[data-answer-evidence="${question.id}"]`), `${diagram}: saved review finds original answer evidence`)
    assert.ok(container.querySelector(`[data-source-feedback="${question.id}"]`)?.textContent?.includes('Correct:'))
    await act(async () => root.unmount())
    console.log(`PASS: ${diagram} native drawing, on-diagram input, persisted/reloaded answers and read-only saved review with evidence`)
  }
}
