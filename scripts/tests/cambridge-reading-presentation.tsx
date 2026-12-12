import assert from 'node:assert/strict'
import React, { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import SourceQuestionLayout, { sanitizeSourcePaper } from '@/components/ielts/SourceQuestionLayout'
import { cambridgeIeltsPairs, findCambridgeIeltsTest } from '@/data/cambridgeIeltsTests'
import { getCambridgeReadingPresentation, presentCambridgeReadingSection } from '@/data/cambridgeReadingPresentation'
import { checkAnswer, evaluateReadingAnswers } from '@/utils/ieltsUtils'
import { getQuestionSlotCount } from '@/utils/ieltsQuestionSlots'
import i18n from '@/i18n'

export async function run() {
  await i18n.changeLanguage('en')
  let sections = 0
  const missingChoices: string[] = []
  for (const pair of cambridgeIeltsPairs) {
    let slots = 0
    for (const original of pair.reading.paper.sections) {
      const section = presentCambridgeReadingSection(original)
      assert.ok(getCambridgeReadingPresentation(original.id), original.id)
      assert.match(section.title, /^Passage [123]: .+/)
      const template = document.createElement('template')
      template.innerHTML = sanitizeSourcePaper(section.sourceQuestionsHtml!)
      const content = template.content
      assert.equal(content.querySelectorAll('[data-cambridge-panel],img,image,canvas').length, 0, original.id)
      assert.ok(content.querySelector('.cambridge-native-group .q-instructions'))
      assert.doesNotMatch(content.textContent!, /Questions.*: answer \d+|@realexam|irLanguage|MGoLU|p\.\s*12[0-9]/i)
      const ids = new Set([...content.querySelectorAll<HTMLElement>('[data-source-question]')].map(el => el.dataset.sourceQuestion))
      assert.deepEqual([...ids].sort(), section.questions.map(q => q.id).sort(), `${original.id}: every question needs native controls`)
      for (const question of section.questions) {
        assert.doesNotMatch(question.text, /^Questions.*answer\s*\d+$/)
        const controls = [...content.querySelectorAll<HTMLInputElement | HTMLSelectElement>(`[data-source-question="${question.id}"]`)]
        const count = getQuestionSlotCount(question)
        slots += count
        if (!controls.some(el => el.tagName === 'INPUT' && ['radio', 'checkbox'].includes(el.type))) {
          assert.equal(controls.length, question.answerParts ?? count, question.id)
        }
        const selects = controls.filter(el => el.tagName === 'SELECT') as HTMLSelectElement[]
        const radios = controls.filter(el => el.tagName === 'INPUT' && ['radio', 'checkbox'].includes(el.type)) as HTMLInputElement[]
        const values = selects.length ? [...selects[0].options].map(el => el.value).filter(Boolean) : radios.map(el => el.value)
        const expected = Array.isArray(question.correctAnswer) ? question.correctAnswer : [question.correctAnswer]
        if (values.length) for (const answer of expected) {
          if (!values.some(value => checkAnswer(value, answer, question.options, true))) missingChoices.push(`${question.id}: ${answer} (${values})`)
        }
      }
      sections++
    }
    assert.equal(slots, 40, pair.reading.paper.id)
  }
  assert.equal(sections, 132)
  assert.deepEqual(missingChoices, [], 'Every correct answer must be selectable')
  const original = findCambridgeIeltsTest('cambridge-15-test-4-reading')!.sections[0]
  const section = presentCambridgeReadingSection(original)
  const question = section.questions.find(q => q.number === 7)!
  assert.equal(question.answerParts, 2)
  assert.equal(getQuestionSlotCount(question), 1)
  const marks = (answer: string | string[]) => evaluateReadingAnswers([section], { [question.id]: answer }).questionResults.find(q => q.questionId === question.id)!.score
  assert.equal(marks(['leaves', 'bark']), 1)
  assert.equal(marks(['bark', 'leaves']), 1)
  assert.equal(marks(['leaves', 'leaves']), 0)
  assert.equal(marks(['leaves', '']), 0)
  assert.equal(marks('leaves bark'), 1, 'legacy saved answers still earn one mark')
  let saved: Record<string, string | string[]> = {}
  function Exercise({ review = false }: { review?: boolean }) {
    const [answers, setAnswers] = useState(review ? saved : {})
    const analysis = evaluateReadingAnswers([section], answers)
    return <SourceQuestionLayout html={section.sourceQuestionsHtml!} questions={section.questions} answers={answers}
      onAnswer={(id, value) => { saved = { ...saved, [id]: value }; setAnswers(previous => ({ ...previous, [id]: value })) }}
      review={review} showCorrectAnswers={review}
      reviewQuestions={new Map(analysis.questionResults.map(q => [q.questionId, { status: q.status, correctAnswer: q.correctAnswer }]))} />
  }
  const root = createRoot(document.getElementById('root')!)
  try {
    await act(async () => root.render(<Exercise />))
    const fields = [...document.querySelectorAll<HTMLInputElement>(`[data-source-question="${question.id}"]`)]
    assert.equal(fields.length, 2)
    await act(async () => {
      for (const [index, value] of ['leaves', 'bark'].entries()) {
        fields[index].value = value
        fields[index].dispatchEvent(new window.Event('input', { bubbles: true }))
      }
    })
    assert.deepEqual(saved[question.id], ['leaves', 'bark'])
    assert.match(fields[1].getAttribute('aria-label')!, /^Question 7 \(2\/2\):/)
    await act(async () => root.render(<Exercise key="saved-review" review />))
    const restored = [...document.querySelectorAll<HTMLInputElement>(`[data-source-question="${question.id}"]`)]
    assert.deepEqual(restored.map(field => field.value), ['leaves', 'bark'])
    assert.ok(restored.every(field => field.disabled && field.dataset.reviewStatus === 'correct'))
    // Old saved snapshots retain their IDs and receive the same native layout.
    const snapshot = { ...original, sourceQuestionsHtml: '<div data-cambridge-panel="old-snapshot"></div>' }
    assert.match(presentCambridgeReadingSection(snapshot).sourceQuestionsHtml!, /cambridge-native-reading/)
    for (const [id, part, diagram] of [['cambridge-11-test-1-reading', 1, 'falkirk-wheel'], ['cambridge-11-test-2-reading', 0, 'mary-rose'], ['cambridge-16-test-4-reading', 0, 'roman-qanat']] as const) {
      const html = presentCambridgeReadingSection(findCambridgeIeltsTest(id)!.sections[part]).sourceQuestionsHtml!
      assert.match(sanitizeSourcePaper(html), new RegExp(`data-reading-diagram="${diagram}"`))
    }
  } finally {
    await act(async () => root.unmount())
  }
  console.log('PASS: all 44 Cambridge Reading papers, 132 native layouts, selectable answers, original SVG figures, multipart one-mark answer and saved review')
}
