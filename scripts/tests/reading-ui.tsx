import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useInRouterContext } from 'react-router-dom'
import assert from 'node:assert/strict'
import ReadingInterface from '../../src/components/IELTSReadingInterface'
import i18n from '@/i18n'
import { readingTests, answerKey } from './reading-bank'
import { optionDisplayText } from '../../src/utils/readingPresentation'
import { saveReviewState, loadReviewState } from '../../src/utils/resultsReviewState'
import { resolveIeltsTestById } from '../../src/utils/ieltsTestCatalog'
import { buildReadingDayTest } from '../../src/utils/generatedIeltsTests'
import ResultsReview from '../../src/pages/ResultsReview'
import { evaluateReadingAnswers } from '../../src/utils/ieltsUtils'
import { accountStorageFor } from '../../src/utils/accountStorage'
import type { TestResult } from '../../src/types/ieltsTypes'
import { presentCambridgeReadingSection } from '@/data/cambridgeReadingPresentation'

const container = document.getElementById('root')!
function IELTSReadingInterface(props: React.ComponentProps<typeof ReadingInterface>) {
  const inRouter = useInRouterContext()
  return inRouter ? <ReadingInterface {...props} /> : <MemoryRouter><ReadingInterface {...props} /></MemoryRouter>
}
const compact = (text: string) => text.replace(/\s+/g, ' ').trim()
export async function run() {
  await i18n.changeLanguage('en')
  const seen = new Set<string>()
  let reviewed = 0
  for (const test of readingTests) for (const originalSection of test.sections) {
    const section = presentCambridgeReadingSection(originalSection)
    const signature = JSON.stringify([section.id, section.premiumQuestionGroups, section.questions.map(q => [q.id, q.number])])
    if (seen.has(signature)) continue
    seen.add(signature)
    const onePassage = { ...test, sections: [section] }
    const result: TestResult = { testId: test.id, date: '2026-10-01', score: 9, correctAnswers: test.totalQuestions, totalQuestions: test.totalQuestions, timeSpent: 3600, answers: answerKey(onePassage) }
    const root = createRoot(container)
    await act(async () => root.render(<IELTSReadingInterface test={onePassage} reviewPayload={{ result, showCorrectAnswers: true }} onComplete={() => { throw new Error('Review must never submit') }} onExit={() => {}} />))
    const pane = container.querySelector('#reading-questions-pane')!
    assert.ok(pane, section.id)
    for (const question of section.questions) {
      if (question.type === 'drag-drop-summary') {
        assert.ok(pane.textContent!.includes(String((result.answers[question.id] as string[])[0])), `${question.id}: saved drag answer is visible`)
        continue
      }
      const card = pane.querySelector(`[id="question-card-${question.id}"]`)
      assert.ok(card, `${test.id} ${question.id}: visible answer card`)
      if (section.sourceQuestionsHtml) {
        const controls = [...pane.querySelectorAll<HTMLInputElement | HTMLSelectElement>(`[data-source-question="${question.id}"]`)]
        assert.ok(controls.length, `${question.id}: source answer controls`)
        assert.ok(controls.every(control => control.disabled), `${question.id}: source review is read-only`)
        const input = controls.find(control => control instanceof HTMLInputElement && control.type === 'text')
        if (input && question.answerParts) {
          const parts = controls.filter(control => control instanceof HTMLInputElement && control.type === 'text').map(control => control.value)
          const restored = evaluateReadingAnswers([section], { ...result.answers, [question.id]: parts }).questionResults.find(entry => entry.questionId === question.id)
          assert.equal(restored?.status, 'correct', `${question.id}: all parts of the saved answer are retained`)
        } else if (input) {
          const expected = result.answers[question.id]
          assert.equal(input.value, Array.isArray(expected) ? expected[0] : expected, `${question.id}: source inline answer is retained`)
        }
      } else if (question.type === 'summary-completion' || question.type === 'note-completion') {
        const input = card.querySelector('input')!
        assert.ok(input, `${question.id}: inline input`)
        assert.equal(card.querySelectorAll('input').length, 1, `${question.id}: one answer input`)
        assert.equal(input.value, result.answers[question.id], `${question.id}: saved answer`)
        assert.ok(input.disabled, `${question.id}: review is read-only`)
        const sentence = card.querySelector('p')!
        assert.equal(compact(sentence.textContent!), compact(question.text.replace(/_+/g, '')), `${question.id}: only its sentence, all letters intact`)
      }
      if (question.type === 'multiple-choice' || question.type === 'five-true-statements') for (const option of question.options ?? []) {
        assert.ok(pane.textContent!.includes(optionDisplayText(option, question.options)), `${question.id}: complete choice text: ${option}`)
      }
      reviewed++
    }
    const prose = container.querySelector('.ielts-reading-prose')!
    assert.ok(prose)
    const paragraphTexts = section.paragraphs?.map(p => p.content) ?? [section.content!]
    for (const paragraph of paragraphTexts) assert.ok(compact(prose.textContent!).includes(compact(paragraph)), `${section.id}: all passage text renders`)
    await act(async () => root.unmount())
  }
  console.log(`PASS: ${seen.size} passage layouts, ${reviewed} saved question cards, complete passages/options, and isolated inline answers`)

  const source = resolveIeltsTestById('ielts-reading-full-vol26')!
  for (const mode of ['practice', 'simulation'] as const) {
    localStorage.clear()
    const test = { ...source, sections: [source.sections[1]] }
    const root = createRoot(container)
    await act(async () => root.render(<IELTSReadingInterface test={test} launchPreset={{ mode }} onComplete={() => {}} onExit={() => {}} />))
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 2300)) })
    const input = container.querySelector<HTMLInputElement>('input[aria-label="Answer for question 19"]')!
    assert.ok(input && !input.disabled, `${mode}: question 19 can be answered`)
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(input, 'physical health')
      input.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
    await act(async () => window.dispatchEvent(new window.Event('pagehide')))
    const saved = JSON.parse(accountStorageFor('guest').getItem(`ielts_test_session_${test.id}`)!)
    assert.equal(saved.answers['rd26-q19'], 'physical health', `${mode}: input is stored against its question ID`)
    await act(async () => root.unmount())
    const result: TestResult = { testId: source.id, date: '2026-10-01', score: 1, correctAnswers: 1, totalQuestions: 40, timeSpent: 3600, answers: saved.answers }
    saveReviewState(source.id, { test: source, result })
    const review = loadReviewState(source.id)!
    const reviewRoot = createRoot(container)
    await act(async () => reviewRoot.render(<IELTSReadingInterface test={test} reviewPayload={{ result: review.result }} onComplete={() => {}} onExit={() => {}} />))
    assert.equal(container.querySelector<HTMLInputElement>('input[aria-label="Answer for question 19"]')!.value, 'physical health')
    await act(async () => reviewRoot.unmount())
    console.log(`PASS: ${mode} entry, answer persistence and saved review`)
  }
  localStorage.clear()
  const endings = buildReadingDayTest(22)
  const root = createRoot(container)
  await act(async () => root.render(<IELTSReadingInterface test={endings} launchPreset={{ mode: 'practice' }} onComplete={() => {}} onExit={() => {}} />))
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 2300)) })
  const card = container.querySelector('#question-card-day22-q12')!
  const choice = card.querySelector<HTMLSelectElement>('select')!
  assert.ok(choice?.querySelector('option[value="C"]'), 'space-labelled sentence endings show a compact letter choice')
  await act(async () => { choice.value = 'C'; choice.dispatchEvent(new window.Event('change', { bubbles: true })) })
  await act(async () => window.dispatchEvent(new window.Event('pagehide')))
  assert.equal(JSON.parse(accountStorageFor('guest').getItem(`ielts_test_session_${endings.id}`)!).answers['day22-q12'], 'C', 'dropdown stores its letter, not a whole sentence')
  await act(async () => root.unmount())
  console.log('PASS: sentence-ending dropdown stores the correct option letter')

  const staleTest = structuredClone(source)
  staleTest.sections[1].questions.find(q => q.number === 19)!.text = 'OBSOLETE REPEATED SUMMARY FROM SAVED SNAPSHOT'
  const result: TestResult = {
    testId: source.id, date: '2026-10-01', score: 9, correctAnswers: 40, totalQuestions: 40, timeSpent: 3600,
    answers: answerKey(source), detailedBreakdown: { readingAnalysis: evaluateReadingAnswers(staleTest.sections, answerKey(source)) },
  }
  saveReviewState(source.id, { test: staleTest, result })
  const reviewRoot = createRoot(container)
  await act(async () => reviewRoot.render(<MemoryRouter initialEntries={[{ pathname: `/review/${source.id}`, key: 'refresh-stale-prompts', state: { initialQuestionId: 'rd26-q19' } }]}><Routes><Route path="/review/:testId" element={<ResultsReview />} /></Routes></MemoryRouter>))
  assert.ok(!container.textContent!.includes('OBSOLETE REPEATED SUMMARY'), 'saved test snapshots and old analysis prompts use corrected catalog text')
  assert.ok(container.querySelector('#question-card-rd26-q19'), 'saved review opens the selected question part')
  assert.ok(compact(container.textContent!).includes(compact(source.sections[1].questions.find(q => q.number === 19)!.text.replace(/_+/g, ''))), 'saved review renders the individual question sentence around its inline input')
  await act(async () => reviewRoot.unmount())
  console.log('PASS: ResultsReview refreshes stale stored prompts while retaining answers')
}
