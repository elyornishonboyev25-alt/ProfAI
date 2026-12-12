import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import TestLibraryCatalog from '@/components/catalog/TestLibraryCatalog'
import { TestLibraryContext } from '@/components/catalog/TestLibraryContext'
import type { CompactIeltsTestRow } from '@/components/catalog/CompactIeltsCatalog'
import type { IELTSTest } from '@/types/ieltsTypes'
import {
  CAMBRIDGE_BOOKS, areWholeIeltsTestsEqual, buildCambridgeTrackCatalog,
  getCambridgeTestNumber, validateCambridgePairs, type CambridgeIeltsPair,
} from '@/utils/cambridgeIelts'
import { cambridgeIeltsPairs } from '@/data/cambridgeIeltsTests'
import { getIeltsFullTestCatalog, getIeltsReadingUnifiedCatalog } from '@/utils/ieltsTrackCatalog'
import { resolveIeltsTestById } from '@/utils/ieltsTestCatalog'
import i18n from '@/i18n'

// Original synthetic material exercises imports without republishing book content.
function paper(module: 'Reading' | 'Listening', id: string, variant = '11-1'): IELTSTest {
  const counts = module === 'Reading' ? [13, 13, 14] : [10, 10, 10, 10]
  let number = 0
  return {
    id, title: 'Synthetic catalog fixture', module, type: 'Academic', duration: module === 'Reading' ? 60 : 30, totalQuestions: 40,
    sections: counts.map((count, part) => ({
      id: `${id}-part-${part}`, title: `Fixture part ${part + 1}`, content: `Original fixture ${variant} passage ${part + 1}.`,
      audioUrl: '/audio/fixture.mp3',
      questions: Array.from({ length: count }, () => {
        const n = ++number
        return { id: `${id}-q-${n}`, number: n, text: `Fixture ${variant} question ${n}`, type: 'short-answer', correctAnswer: `fixture ${n}` }
      }),
    })),
  }
}
function pair(book: number, test: number): CambridgeIeltsPair {
  return {
    reading: { book, test, source: 'User-supplied fixture reading', paper: paper('Reading', `cambridge-${book}-test-${test}-reading`, `${book}-${test}`) },
    listening: { book, test, source: 'User-supplied fixture listening', paper: paper('Listening', `cambridge-${book}-test-${test}-listening`, `${book}-${test}`) },
  }
}
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value))

export async function run() {
  await i18n.changeLanguage('en')
  assert.equal(CAMBRIDGE_BOOKS.length, 11)
  assert.deepEqual(CAMBRIDGE_BOOKS.map(item => item.book), Array.from({ length: 11 }, (_, i) => i + 11))
  assert.deepEqual(CAMBRIDGE_BOOKS.flatMap(book => book.tests).map(getCambridgeTestNumber), Array.from({ length: 44 }, (_, i) => i + 1))
  assert.equal(getCambridgeTestNumber({ book: 17, test: 1 }), 25)
  assert.throws(() => getCambridgeTestNumber({ book: 10, test: 1 }))
  assert.throws(() => getCambridgeTestNumber({ book: 22, test: 1 }))
  assert.throws(() => getCambridgeTestNumber({ book: 11, test: 0 }))
  const first = pair(11, 1), last = pair(21, 4)
  validateCambridgePairs([first, last])
  assert.throws(() => validateCambridgePairs([first, first]), /Duplicate/)
  const duplicateSource = pair(11, 2)
  duplicateSource.reading.paper.sections.forEach((section, index) => {
    section.content = first.reading.paper.sections[index].content
    section.questions.forEach((question, position) => { question.text = first.reading.paper.sections[index].questions[position].text })
  })
  assert.throws(() => validateCambridgePairs([first, duplicateSource]), /duplicate complete reading/)
  assert.throws(() => validateCambridgePairs([{ ...first, listening: pair(11, 2).listening }]), /sources differ/)
  const missingPart = clone(first)
  missingPart.listening.paper.sections.pop()
  assert.throws(() => validateCambridgePairs([missingPart]), /complete/)
  const noAudio = clone(first)
  noAudio.listening.paper.sections.forEach(section => { delete section.audioUrl })
  assert.throws(() => validateCambridgePairs([noAudio]), /audio/)
  noAudio.listening.status = 'needs-audio'
  validateCambridgePairs([noAudio])
  const availableOldListening = paper('Listening', 'old-ready-listening')
  const pendingCatalog = buildCambridgeTrackCatalog('listening', [{ id: availableOldListening.id, testId: availableOldListening.id, index: 1, title: 'Old ready test', premiumOnly: false }], [noAudio], () => availableOldListening)
  assert.deepEqual(pendingCatalog.replacedIds, [], 'pending audio must not remove an available old recording')
  assert.deepEqual(pendingCatalog.entries.map(entry => entry.index), [1, 45])
  const noPassage = clone(first)
  delete noPassage.reading.paper.sections[0].content
  assert.throws(() => validateCambridgePairs([noPassage]), /passage/)
  const noKey = clone(first)
  noKey.reading.paper.sections[0].questions[0].correctAnswer = ''
  assert.throws(() => validateCambridgePairs([noKey]), /complete/)

  for (const track of ['reading', 'listening'] as const) {
    const source = first[track].paper
    const duplicate = paper(source.module as 'Reading' | 'Listening', `old-${track}-duplicate`)
    assert.ok(areWholeIeltsTestsEqual(source, duplicate), 'stable IDs do not determine equality')
    const htmlSource = clone(source), htmlDuplicate = clone(duplicate)
    const sourceQuestion = htmlSource.sections[0].questions[0], duplicateQuestion = htmlDuplicate.sections[0].questions[0]
    htmlSource.sections[0].sourceQuestionsHtml = `<input name="${sourceQuestion.id}" data-source-question="${sourceQuestion.id}" id="question-card-${sourceQuestion.id}">`
    htmlDuplicate.sections[0].sourceQuestionsHtml = `<input name="${duplicateQuestion.id}" data-source-question="${duplicateQuestion.id}" id="question-card-${duplicateQuestion.id}">`
    assert.ok(areWholeIeltsTestsEqual(htmlSource, htmlDuplicate), 'source form bindings follow question numbers, not database IDs')
    const partial = clone(duplicate)
    partial.id = `old-${track}-partial`
    partial.sections.at(-1)!.questions[0].text = 'A different final part question'
    assert.ok(!areWholeIeltsTestsEqual(source, partial), 'a shared Part 1 never removes a mixed paper')
    const changedKey = clone(duplicate)
    changedKey.sections[0].questions[0].correctAnswer = 'different key'
    assert.ok(!areWholeIeltsTestsEqual(source, changedKey), 'conflicting keys require review')
    const incomplete = clone(duplicate)
    incomplete.sections.pop()
    assert.ok(!areWholeIeltsTestsEqual(source, incomplete))
    const existing = [duplicate, partial].map((test, index) => ({
      id: test.id, testId: test.id, index: index + 1, title: 'Old fixture', premiumOnly: false,
    }))
    const lookup = (id: string) => [duplicate, partial].find(test => test.id === id) ?? null
    const result = buildCambridgeTrackCatalog(track, existing, [last, first], lookup)
    assert.deepEqual(result.entries.map(entry => entry.index), [1, 44, 45])
    assert.deepEqual(result.replacedIds, [duplicate.id])
    assert.equal(result.entries[2].testId, partial.id, 'saved test IDs remain unchanged after renumbering')
    assert.equal(result.entries[2].coverNumber, 2, 'renumbering preserves existing cover assets')
    const current = track === 'reading' ? getIeltsReadingUnifiedCatalog() : getIeltsFullTestCatalog(track)
    const empty = buildCambridgeTrackCatalog(track, current, [], resolveIeltsTestById)
    assert.deepEqual(empty.entries.map(entry => [entry.testId, entry.index]), current.map(entry => [entry.testId, entry.index]))
  }
  validateCambridgePairs(cambridgeIeltsPairs)

  const root = createRoot(document.getElementById('root')!)
  const rows: CompactIeltsTestRow[] = [
    { id: 'fixture-reading-1', title: 'Reading Full Test 1', number: 1, subtitle: 'Cambridge IELTS 11 · Test 1', badge: 'Full test', available: true, cambridge: { book: 11, test: 1 } },
    { id: 'fixture-reading-25', title: 'Reading Full Test 25', number: 25, subtitle: 'Cambridge IELTS 17 · Test 1', badge: 'Full test', available: true, cambridge: { book: 17, test: 1 } },
    { id: 'fixture-legacy', title: 'Reading Full Test 45', number: 45, coverNumber: 1, subtitle: 'Existing test', badge: 'Full test', available: true },
  ]
  const render = async (section: 'reading' | 'listening' | 'writing', value = rows) => act(async () => {
    root.render(<MemoryRouter><TestLibraryContext.Provider value={{ search: '', onSearchChange: () => {} }}>
      <TestLibraryCatalog section={section} rows={value} searchTerm="" onSearchChange={() => {}} onBack={() => {}} onLaunch={() => {}} />
    </TestLibraryContext.Provider></MemoryRouter>)
  })
  const click = async (selector: string) => {
    const node = document.querySelector<HTMLButtonElement>(selector)
    assert.ok(node, `Missing ${selector}`)
    await act(async () => node.click())
  }
  try {
    await render('reading')
    await click('[data-status="cambridge"]')
    assert.equal(document.querySelectorAll('.tl-cambridge-book').length, 11)
    assert.equal(document.querySelectorAll('.tl-cambridge-test-slots > span').length, 44)
    assert.equal(document.querySelectorAll('.tl-card').length, 2, 'Cambridge excludes the legacy tail')
    await click('.tl-cambridge-book:nth-child(7)')
    assert.equal(document.querySelectorAll('.tl-card').length, 1)
    assert.match(document.querySelector('.tl-card')!.textContent!, /Reading Full Test 25.*Cambridge IELTS 17 · Test 1/)
    await click('.tl-cambridge-book:nth-child(11)')
    assert.equal(document.querySelectorAll('.tl-card').length, 0, 'unprovided books have no launchable placeholder tests')
    await click('[data-status="all"]')
    assert.equal(document.querySelectorAll('.tl-card').length, 3)
    assert.equal(document.querySelectorAll<HTMLImageElement>('.tl-card-landscape')[2].getAttribute('src'), '/assets/test-library/reading/1.webp')
    await render('listening', [])
    await click('[data-status="cambridge"]')
    assert.equal(document.querySelectorAll('.tl-cambridge-book').length, 11)
    assert.match(document.querySelector('.tl-empty')!.textContent!, /Cambridge tests are being prepared/)
    assert.equal(document.querySelectorAll('.tl-launch').length, 0)
    await render('listening', [rows[0], { ...rows[1], id: 'fixture-pending-audio', available: false, subtitle: 'Cambridge IELTS 17 · Test 1 · Audio pending' }])
    await click('.tl-cambridge-heading button')
    assert.equal(document.querySelectorAll('.tl-card').length, 2, 'Imported question papers remain visible while audio is pending')
    assert.equal(document.querySelectorAll('.tl-launch:disabled').length, 1, 'Pending audio cannot launch')
    await click('.tl-cambridge-book:nth-child(7)')
    assert.equal(document.querySelectorAll('.tl-card').length, 1)
    assert.match(document.querySelector('.tl-card')!.textContent!, /Audio pending/)
    assert.equal(document.querySelectorAll('.tl-cambridge-book:nth-child(7) .is-ready').length, 0)
    await render('writing')
    assert.equal(document.querySelector('[data-status="cambridge"]'), null)
    console.log('PASS: Cambridge 11–21, tests 1–44 pairing, complete-paper deduplication, legacy IDs/covers, 11 book groups, book filtering and truthful empty state')
  } finally {
    await act(async () => root.unmount())
  }
}
