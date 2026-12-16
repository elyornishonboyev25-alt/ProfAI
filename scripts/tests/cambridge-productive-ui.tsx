import assert from 'node:assert/strict'
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { TestLibraryContext } from '@/components/catalog/TestLibraryContext'
import IELTSWritingTests from '@/pages/IELTSWritingTests'
import IELTSSpeakingTests from '@/pages/IELTSSpeakingTests'
import IELTSWritingFullTestInterface from '@/components/IELTSWritingFullTestInterface'
import WritingResultModal from '@/components/WritingResultModal'
import { buildStages } from '@/components/speaking/ExaminerSession'
import { cambridgeSpeakingTests, cambridgeWritingTests } from '@/data/cambridgeProductiveTests'
import { saveWritingAnalysis, getWritingAnalysisHistory } from '@/utils/writingAnalysisStorage'
import { accountStorageFor } from '@/utils/accountStorage'
import { useAuthStore } from '@/store/authStore'
import type { WritingEvaluation } from '@/services/geminiAI'
import i18n from '@/i18n'

export async function run() {
  localStorage.clear()
  useAuthStore.setState({ user: null })
  await i18n.changeLanguage('en')
  const container = document.getElementById('root')!
  let root = createRoot(container)
  const render = async (node: ReactNode) => {
    await act(async () => root.unmount())
    root = createRoot(container)
    await act(async () => root.render(<MemoryRouter><TestLibraryContext.Provider value={{ search: '', onSearchChange: () => {} }}>{node}</TestLibraryContext.Provider></MemoryRouter>))
  }
  const click = async (selector: string) => {
    const button = container.querySelector<HTMLButtonElement>(selector)
    assert.ok(button, `Missing ${selector}`)
    await act(async () => button.click())
  }
  try {
    for (const [skill, page] of [['Writing', <IELTSWritingTests embedded />], ['Speaking', <IELTSSpeakingTests embedded />]] as const) {
      await render(page)
      assert.match(container.querySelector('.tl-card h3')!.textContent!, new RegExp(`${skill} Full Test 1$`))
      await click('[data-status="cambridge"]')
      assert.equal(container.querySelectorAll('.tl-cambridge-book').length, 11)
      assert.equal(container.querySelectorAll('.tl-cambridge-test-slots > span').length, 44)
      assert.equal(container.querySelectorAll('.tl-cambridge-test-slots .is-ready').length, 44)
      await click('.tl-cambridge-book:nth-child(1)')
      assert.equal(container.querySelectorAll('.tl-card').length, 4)
      assert.deepEqual([...container.querySelectorAll('.tl-card h3')].map(node => node.textContent), [1, 2, 3, 4].map(n => `${skill} Full Test ${n}`))
      await click('.tl-cambridge-book:nth-child(11)')
      assert.equal(container.querySelectorAll('.tl-card').length, 4)
      assert.match(container.querySelector('.tl-card')!.textContent!, /Cambridge IELTS 21 · Test 1/)
      assert.match(container.querySelector('.tl-card h3')!.textContent!, new RegExp(`${skill} Full Test 41$`))
      for (const [bookIndex, book, start] of [[5, 15, 17], [10, 20, 37]]) {
        await click(`.tl-cambridge-book:nth-child(${bookIndex})`)
        assert.equal(container.querySelectorAll('.tl-card').length, 4, `Complete Cambridge ${book} source papers`)
        assert.equal(container.querySelectorAll(`.tl-cambridge-book:nth-child(${bookIndex}) .is-ready`).length, 4)
        assert.deepEqual([...container.querySelectorAll('.tl-card h3')].map(node => node.textContent), Array.from({ length: 4 }, (_, i) => `${skill} Full Test ${start + i}`))
      }
    }
    for (const mock of cambridgeSpeakingTests) {
      const stages = buildStages({ mode: 'full_mock', mockSeed: {
        sourceQuestionsOnly: true,
        part1: mock.parts.part1.questions.map(q => q.q), part2: mock.parts.part2,
        part3: mock.parts.part3.questions.map(q => q.q),
      } })
      assert.deepEqual(stages.map(stage => stage.part), [1, 2, 3])
      assert.deepEqual(stages[0].moves.map(move => 'text' in move ? move.text : ''), mock.parts.part1.questions.map(q => q.q))
      assert.equal(stages[1].moves.length, 1)
      assert.equal(stages[1].moves[0].type, 'cuecard')
      assert.deepEqual(stages[2].moves.map(move => 'text' in move ? move.text : ''), mock.parts.part3.questions.map(q => q.q))
    }
    const evaluation: WritingEvaluation = { overallBand: 7, taskAchievement: 7, coherenceCohesion: 7, lexicalResource: 7,
      grammaticalRange: 7, errors: [], summary: 'Source image regression fixture', source: 'ai' } as WritingEvaluation
    for (const test of cambridgeWritingTests.filter(test => test.cambridge?.test === 1 || [15, 19, 20].includes(test.cambridge?.book ?? 0))) {
      const book = test.cambridge!.book
      const task = test.tasks[0]
      const checkSource = () => {
        const image = container.querySelector<HTMLImageElement>(`img[src="${task.imageUrl}"]`)
        assert.ok(image, `Immutable original ${book} Test ${test.cambridge!.test} visual`)
        const cleanup = book === 19 && test.cambridge!.test > 1
        if (cleanup) {
          const filterId = image.style.filter.match(/^url\(["']?#([^"')]+)["']?\)$/)?.[1]
          assert.ok(filterId, `Scan correction stays attached to the original image: ${image.style.filter}`)
          const filter = document.getElementById(filterId)
          assert.ok(filter)
          assert.deepEqual([...filter.children].map(node => node.tagName.toLowerCase()), ['fecolormatrix'], 'Colour correction cannot redraw, blur or move artwork')
          assert.equal(filter.getAttribute('color-interpolation-filters'), 'sRGB')
        } else assert.equal(image.style.filter, '', 'Other source artwork stays unchanged')
      }
      accountStorageFor('guest').setItem(`profai:writing:draft:guest:${test.id}:session`, JSON.stringify({ timerEnabled: false, deadline: null }))
      await render(<IELTSWritingFullTestInterface fullTest={test} onExit={() => {}} />)
      checkSource()
      assert.ok(container.textContent?.includes(task.promptLead!))
      assert.equal(container.querySelector('svg[data-supplied-writing-diagram]'), null, 'Cambridge artwork is not redrawn')
      saveWritingAnalysis(undefined, task.id, task.title, 'task1', 160, 1200, true, 'Saved original answer.', evaluation, undefined, task)
      const saved = getWritingAnalysisHistory()[0]
      await render(<WritingResultModal entry={{ ...saved, testId: 'retired-source-id' }} onClose={() => {}} />)
      checkSource()
    }
    console.log('PASS: all 44 Writing/Speaking Cambridge book slots and numbering; exact examiner questions; original Task 1 images in resumed tests and saved review for all eleven books, including every Cambridge 15/20 paper.')
  } finally { await act(async () => root.unmount()) }
}
