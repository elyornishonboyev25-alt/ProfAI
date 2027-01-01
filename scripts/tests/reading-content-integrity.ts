import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import sources from '../fixtures/reading-content-sources.json'
import { getIeltsReadingUnifiedCatalog, isAvailableIeltsTrackTest } from '../../src/utils/ieltsTrackCatalog'
import { resolveIeltsTestById } from '../../src/utils/ieltsTestCatalog'
import { evaluateReadingAnswers } from '../../src/utils/ieltsUtils'
import { getFullMockById } from '../../src/utils/ieltsMockCatalog'
import { sourceBlocks, resolveAnswerEvidence } from '../../src/utils/answerEvidence'

export function run() {
  // This fixture records the original 105 passages; Cambridge has its own source suite.
  const catalog = getIeltsReadingUnifiedCatalog().filter(entry => entry.source !== 'cambridge' && !entry.testId.startsWith('keeb-'))
  assert.equal(catalog.length, 35, 'retiring a slot never renumbers later tests')
  assert.equal(catalog.filter(card => isAvailableIeltsTrackTest('reading', card.testId)).length, 34)
  const tests = catalog.map(card => resolveIeltsTestById(card.testId)!)
  assert.equal(isAvailableIeltsTrackTest('reading', catalog[9].testId), false)
  assert.equal(catalog[9].testId, 'reading-roadmap-full-10', 'withdraw only site Test 10')
  assert.ok(getFullMockById('full-mock-35'), 'later mocks remain reachable')
  for (const [index, test] of tests.entries()) {
    if (index === 9) continue // archived 41-slot paper is retained solely for review
    const numbers = test.sections.flatMap(s => s.questions.flatMap(q => Array.from({ length: Array.isArray(q.correctAnswer) ? q.correctAnswer.length : 1 }, (_, n) => q.number + n)))
    assert.deepEqual(numbers, Array.from({ length: 40 }, (_, n) => n + 1), `${test.id}: exactly 40 consecutive slots`)
  }
  const sections = new Map(tests.flatMap(t => t.sections.map(s => [s.id, s] as const)))
  assert.equal(sections.size, 105)
  assert.deepEqual([...sections.keys()].sort(), sources.passages.map(p => p.id).sort(), 'all catalog passages have a recorded reference')
  for (const [id, source] of Object.entries(sources.restored)) {
    const text = sourceBlocks(sections.get(id)!).map(p => p.text).join('\n\n')
    assert.equal(createHash('sha256').update(text).digest('hex'), source.textSha256, `${id}: matches the complete checked source transcription`)
  }
  const moved = tests[15]
  assert.match(moved.sections[1].title, /dingo/i)
  assert.match(moved.sections[2].title, /Pacific/i)
  assert.equal(moved.sections[1].questions[0].number, 14)
  assert.equal(moved.sections[2].questions[0].number, 27)
  for (const test of tests) {
    const old = structuredClone(test)
    old.sections.reverse()
    old.sections.forEach(s => { s.content = 'Obsolete truncated snapshot'; s.sourceQuestionsHtml = '' })
    const restored = resolveIeltsTestById(test.id, { answers: {}, detailedBreakdown: { paperSnapshot: old } } as never)!
    assert.deepEqual(restored.sections, test.sections, `${test.id}: saved reviews use complete source content and canonical order`)
  }
  const question = (id: string) => tests.flatMap(t => t.sections).flatMap(s => s.questions).find(q => q.id === id)!
  const keys: Record<string, string> = { 'day1-q10': 'soldiers', 'day3-q37': 'FALSE', 'day20-katherine-q6': 'TRUE', 'tg-r31-q2': 'NOT GIVEN', 'tg-r31-q5': 'NOT GIVEN', 'day30-mindmusic-q20': 'entertained', 'rd30-q24': 'working environment' }
  for (const [id, value] of Object.entries(keys)) assert.equal(question(id).correctAnswer, value, id)
  const museum = tests.flatMap(t => t.sections).find(s => s.questions.some(q => q.id === 'day3-q39'))!
  assert.equal(evaluateReadingAnswers([museum], { 'day3-q39': 'NO', 'day3-q40': 'YES' }).summary.correctAnswers, 2, 'legacy YES/NO selections retain their earned marks')
  const rubber = tests[30].sections[0]
  const tomato = sections.get('tomato-domestication-p2-v9')!
  const examples = resolveAnswerEvidence(tomato, tomato.questions.find(q => q.id === 'tomato-v9-q16')!)
  assert.deepEqual([...new Set(examples.ranges.map(r => examples.blocks.find(b => b.id === r.blockId)?.label))], ['E'], 'tomato Q16 evidence uses the actual uncultivated plant examples')
  for (const answer of ['pneumatic tyre', 'pneumatic tire', 'first pneumatic tyre']) assert.equal(evaluateReadingAnswers([rubber], { 'tg-r31-q12': answer }).summary.correctAnswers, 1)
  const mary = tests[4].sections[0]
  const dinosaur = tests[25].sections[0]
  for (const section of [mary, dinosaur]) {
    assert.match(section.sourceQuestionsHtml!, /<svg\b/)
    assert.match(section.sourceQuestionsHtml!, /<path\b/)
    assert.doesNotMatch(section.sourceQuestionsHtml!, /<image\b|data:image|<img\b/i, 'original diagram is an entirely local vector drawing')
    for (const q of section.questions) assert.ok(section.sourceQuestionsHtml!.includes(`data-source-question="${q.id}"`), `${q.id}: source control retains stable binding`)
  }
  for (const index of [24, 25, 29]) assert.ok(tests[index].sections[0].sourceQuestionsHtml, 'flowcharts and timelines retain source context')
  console.log('PASS: 35 catalog slots, 34 active 40-question papers, all 105 source references, 13 complete transcriptions, saved reviews, original diagrams and verified keys')
}
