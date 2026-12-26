import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router-dom'
import IELTSWritingTests from '@/pages/IELTSWritingTests'
import { TestLibraryContext } from '@/components/catalog/TestLibraryContext'
import { getWritingFullTestCatalog } from '@/data/writingTestData'
import { orderProductiveLibrary } from '@/data/cambridgeProductiveTests'
import { getWritingTaskCategory, readWritingCatalogFilters, writingCategories, writingTaskTopic } from '@/utils/writingCatalogCategories'
import i18n from '@/i18n'

function LocationProbe() {
  const location = useLocation()
  return <output data-location>{location.pathname}{location.search}{location.hash}</output>
}

export async function run() {
  localStorage.clear()
  await i18n.changeLanguage('en')
  const catalog = getWritingFullTestCatalog()
  const tasks = catalog.flatMap(test => test.tasks)
  const ordered = orderProductiveLibrary(catalog)
  const categoryRows = (category: string, mode: string) => ordered.flatMap(({ test, number }) => test.tasks
    .filter(task => task.taskType === mode && getWritingTaskCategory(task)?.id === category)
    .map(task => ({ task, number })))
  const expected: Record<string, number[]> = {
    'change-chart': [2, 3, 4, 6, 8, 12, 14, 16, 18, 19, 22, 26, 27, 32, 33, 34, 35],
    'comparative-chart': [9, 11, 17, 24, 29, 30], map: [7, 21, 25],
    processes: [1, 10, 13, 15, 20, 28], mixed: [5, 23, 31],
    opinion: [3, 5, 6, 7, 8, 10, 19, 24, 25, 26, 27, 32, 33, 34],
    discussion: [11, 13, 20, 23, 35], 'advantages-disadvantages': [4, 22, 28, 29],
    'problem-solution': [9, 17, 21, 30], 'two-part': [1, 2, 14, 18],
    'positive-negative': [31], 'causes-effects': [12, 15, 16],
  }
  for (const task of tasks.filter(task => task.available)) assert.ok(getWritingTaskCategory(task), `Classify new catalog task explicitly: ${task.id}`)
  for (const [category, numbers] of Object.entries(expected)) {
    assert.deepEqual(tasks.filter(task => task.id.startsWith('writing-full-') && getWritingTaskCategory(task)?.id === category).map(task => task.fullTestIndex), numbers, category)
  }
  for (const [id, category] of Object.entries({
    'cambridge-11-test-1-writing-task-1': 'comparative-chart',
    'cambridge-11-test-2-writing-task-1': 'change-chart',
    'cambridge-11-test-4-writing-task-1': 'mixed',
    'cambridge-12-test-2-writing-task-1': 'map',
    'cambridge-12-test-4-writing-task-1': 'processes',
    'cambridge-16-test-2-writing-task-2': 'two-part',
    'cambridge-18-test-4-writing-task-2': 'advantages-disadvantages',
    'cambridge-21-test-4-writing-task-2': 'two-part',
  })) assert.equal(getWritingTaskCategory(tasks.find(task => task.id === id)!)?.id, category, id)
  assert.equal(getWritingTaskCategory({ ...tasks[0], id: 'writing-full-999-task-1' }), undefined, 'unknown prompts are not guessed')
  assert.deepEqual(readWritingCatalogFilters('?writingTask=task1&writingType=opinion'), { mode: 'task1', category: 'all' })
  assert.deepEqual(readWritingCatalogFilters('?writingTask=invalid&writingType=map'), { mode: 'full', category: 'all' })
  assert.deepEqual(readWritingCatalogFilters('?writingTask=task2&writingType=two-part'), { mode: 'task2', category: 'two-part' })
  assert.equal(writingTaskTopic(tasks[0]), 'Smoked fish')
  const cambridgeTask = tasks.find(task => task.id === 'cambridge-11-test-1-writing-task-1')!
  assert.equal(writingTaskTopic(cambridgeTask), cambridgeTask.promptLead, 'Cambridge topics describe the question')
  const element = document.getElementById('root')!
  const root = createRoot(element)
  let renderKey = 0
  const render = async (premium: boolean, path = '/ielts/tests#writing') => {
    const page = <><IELTSWritingTests embedded /><LocationProbe /></>
    await act(async () => root.render(<MemoryRouter key={++renderKey} initialEntries={[path]}>
      {premium ? <TestLibraryContext.Provider value={{ search: '', onSearchChange() {} }}>{page}</TestLibraryContext.Provider> : page}
    </MemoryRouter>))
  }
  const click = async (selector: string) => {
    const button = document.querySelector<HTMLButtonElement>(selector)
    assert.ok(button, selector)
    await act(async () => button.click())
  }
  const chooseType = async (value: string) => {
    const select = document.querySelector<HTMLSelectElement>('.writing-type-field select')!
    await act(async () => { select.value = value; select.dispatchEvent(new Event('change', { bubbles: true })) })
  }
  const cards = () => [...document.querySelectorAll('.ielts-catalog-card')]
  try {
    for (const premium of [false, true]) {
      await render(premium, '/ielts/tests?keep=1#writing')
      assert.equal(document.querySelector('.catalog-filter-popover'), null, 'filters start collapsed')
      await click('.catalog-filter-trigger')
      assert.equal(document.querySelectorAll('.writing-mode-switch button').length, 3)
      assert.equal(document.querySelector('.writing-mode-switch button[aria-pressed="true"] strong')?.textContent, 'Full Test')
      assert.match(cards()[0].textContent!, /Writing Full Test 1/)
      await click('.writing-mode-switch button:nth-child(2)')
      assert.equal(document.querySelectorAll('.writing-type-field option').length, 6)
      assert.match(document.querySelector('[data-location]')!.textContent!, /keep=1&writingTask=task1#writing/)
      for (const category of writingCategories('task1')) {
        await chooseType(category.id)
        const matches = categoryRows(category.id, 'task1')
        assert.equal(document.querySelector<HTMLSelectElement>('.writing-type-field select')?.selectedOptions[0].textContent, `${category.label} (${matches.length})`)
        assert.ok(cards().length > 0 && cards().length <= matches.length)
        for (const card of cards()) {
          const testNumber = Number(card.querySelector('h3')!.textContent!.match(/Test (\d+)/)![1])
          assert.ok(matches.some(row => row.number === testNumber), `${category.id} includes test ${testNumber}`)
        }
      }
      await click('.writing-mode-switch button:nth-child(3)')
      assert.equal(document.querySelectorAll('.writing-type-field option').length, 8)
      assert.equal(document.querySelector<HTMLSelectElement>('.writing-type-field select')?.value, 'all', 'switching task clears incompatible category')
      for (const category of writingCategories('task2')) {
        await chooseType(category.id)
        assert.match(cards()[0].querySelector('h3')!.textContent!, new RegExp(`Test ${categoryRows(category.id, 'task2')[0].number}$`))
      }
      await click('.catalog-filter-reset')
      assert.match(cards()[0].textContent!, /Writing Full Test 1/)
      await render(premium, '/ielts/tests?writingTask=task1&writingType=map#writing')
      assert.match(cards()[0].querySelector('h3')!.textContent!, /Test 6$/)
      assert.equal(document.querySelector('.catalog-filter-trigger b')?.textContent, '2')
      await click('.catalog-filter-trigger')
      assert.equal(document.querySelector<HTMLSelectElement>('.writing-type-field select')?.value, 'map')
      if (premium) {
        await click('[data-status="cambridge"]')
        await click('.tl-cambridge-book:nth-child(2)')
        assert.equal(cards().length, 1, 'Cambridge book and question type filters intersect')
        assert.match(cards()[0].querySelector('h3')!.textContent!, /Test 6$/)
        await click('[data-status="all"]')
        await click('[data-status="completed"]')
        assert.equal(cards().length, 0)
        await click('.tl-empty button')
        assert.match(cards()[0].textContent!, /Writing Full Test 1/)
        assert.equal(document.querySelector('.writing-type-field'), null, 'empty state clears content filters too')
      }
    }
    await act(async () => { await i18n.changeLanguage('uz') })
    if (!document.querySelector('.catalog-filter-popover')) await click('.catalog-filter-trigger')
    assert.equal(document.querySelector('.catalog-filter-footer button')?.textContent, 'Tayyor')
    await act(async () => document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    assert.equal(document.querySelector('.catalog-filter-popover'), null)
    assert.equal(document.activeElement, document.querySelector('.catalog-filter-trigger'))
    await click('.catalog-filter-trigger')
    await act(async () => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })))
    assert.equal(document.querySelector('.catalog-filter-popover'), null, 'outside pointer closes the popover')
    console.log(`PASS: all ${tasks.length} tasks classified; Cambridge order; 12 category filters; both layouts; URL restoration; reset and Uzbek copy`)
  } finally {
    await act(async () => root.unmount())
  }
}
