import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import React, { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import SourceQuestionLayout from '@/components/ielts/SourceQuestionLayout'
import { findCambridgeIeltsTest } from '@/data/cambridgeIeltsTests'
import { checkAnswer, evaluateReadingAnswers } from '@/utils/ieltsUtils'
import { getQuestionSlotCount } from '@/utils/ieltsQuestionSlots'
import i18n from '@/i18n'

export async function run() {
  await i18n.changeLanguage('en')
  const fetchBefore = globalThis.fetch
  globalThis.fetch = (async (url: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public${url}`, 'utf8')) })) as typeof fetch
  const section = findCambridgeIeltsTest('cambridge-14-test-1-reading')!.sections[0]
  const pool = section.questions.find(question => question.number === 4)!
  assert.equal(pool.type, 'short-answer')
  assert.equal(getQuestionSlotCount(pool), 2)
  let submitted: Record<string, string | string[]> = {}
  let saved: Record<string, string | string[]> = {}
  let flagCount = 0
  function Exercise({ review = false }: { review?: boolean }) {
    const [answers, setAnswers] = useState(review ? saved : {})
    const [flags, setFlags] = useState(new Set<string>())
    const report = evaluateReadingAnswers([section], answers)
    const results = new Map(report.questionResults.map(result => [result.questionId, { status: result.status, correctAnswer: result.correctAnswer }]))
    return <SourceQuestionLayout html={section.sourceQuestionsHtml!} questions={section.questions} answers={answers}
      onAnswer={(id, value) => { submitted = { ...submitted, [id]: value }; setAnswers(previous => ({ ...previous, [id]: value })) }}
      onFlagQuestion={id => { flagCount++; setFlags(new Set([id])) }} flaggedQuestionIds={flags}
      review={review} showCorrectAnswers={review} reviewQuestions={results} />
  }
  const root = createRoot(document.getElementById('root')!)
  try {
    await act(async () => { root.render(<Exercise />); await new Promise(resolve => setTimeout(resolve, 50)) })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)) })
    assert.ok(document.querySelector('.cambridge-source-drawing svg path'), 'the supplied source is drawn as native SVG')
    assert.equal(document.querySelectorAll('[data-cambridge-panel] img,[data-cambridge-panel] image,[data-cambridge-panel] canvas').length, 0)
    const fields = [...document.querySelectorAll<HTMLInputElement>(`input[data-source-question="${pool.id}"]`)]
    assert.equal(fields.length, 2)
    // Both events occur before React commits either update, as with a fast paste.
    await act(async () => {
      for (const [index, answer] of ['traffic', 'crime'].entries()) {
        fields[index].value = answer
        fields[index].dispatchEvent(new window.Event('input', { bubbles: true }))
      }
    })
    assert.deepEqual(submitted[pool.id], ['traffic', 'crime'], 'independent slots must not overwrite one another')
    assert.match(fields[1].getAttribute('aria-label')!, /^Question 5:/)
    const marks = (value: string[]) => evaluateReadingAnswers([section], { [pool.id]: value }).questionResults.find(result => result.questionId === pool.id)!.score
    assert.equal(marks(['crime', 'traffic']), 2)
    assert.equal(marks(['traffic', 'traffic']), 1)
    assert.equal(marks(['traffic', 'unrelated']), 1)
    await act(async () => (document.querySelector(`[data-source-flag="${pool.id}"] button`) as HTMLButtonElement).click())
    assert.equal(flagCount, 1)
    saved = JSON.parse(JSON.stringify(submitted))
    await act(async () => root.render(<Exercise key="saved-review" review />))
    const restored = [...document.querySelectorAll<HTMLInputElement>(`input[data-source-question="${pool.id}"]`)]
    assert.deepEqual(restored.map(field => field.value), ['traffic', 'crime'])
    assert.ok(restored.every(field => field.disabled && field.dataset.reviewStatus === 'correct'))
    assert.ok(document.querySelector('[data-cambridge-panel] svg path'), 'saved review keeps its original source drawing')
    const listening = findCambridgeIeltsTest('cambridge-11-test-2-listening')!.sections[1]
    const chooseTwo = listening.questions.find(question => question.scoring === 'unordered-slots')!
    const correct = chooseTwo.correctAnswer as string[]
    const wrong = chooseTwo.options!.find(option => !correct.includes(option))!
    const listeningMarks = (value: string[]) => evaluateReadingAnswers([{ ...listening, audioUrl: '/audio/cambridge-ielts/12-test-2.mp3', questions: [chooseTwo] }], { [chooseTwo.id]: value }).summary.correctAnswers
    assert.equal(listeningMarks([correct[0], wrong]), 1, 'one valid Listening selection earns one mark')
    assert.equal(listeningMarks([correct[0], correct[0]]), 1)
    assert.equal(listeningMarks([...correct].reverse()), 2)
    const huarango = findCambridgeIeltsTest('cambridge-15-test-4-reading')!.sections[0].questions.find(question => question.number === 6)!
    assert.equal(checkAnswer('its', huarango.correctAnswer, undefined, true), false)
    assert.equal(checkAnswer('its branches', huarango.correctAnswer, undefined, true), true)
    assert.equal(checkAnswer('cafe', 'café / cafe', undefined, true), true)
    assert.equal(checkAnswer('caf', 'café / cafe', undefined, true), false)
    console.log('PASS: real Cambridge source SVG, two independent answer slots, unordered partial credit, flags, saved review, original optional-word variants and accents')
  } finally {
    await act(async () => root.unmount())
    globalThis.fetch = fetchBefore
  }
}
