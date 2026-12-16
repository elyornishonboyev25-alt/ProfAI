import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { build } from 'esbuild'

const bundle = await build({ stdin: { contents: `
export * from './src/data/cambridgeProductiveTests';
export { getWritingFullTestCatalog, getWritingFullTestById, getWritingTaskById } from './src/data/writingTestData';
export { getIeltsSpeakingFullMockCatalog, findIeltsSpeakingFullMock } from './src/utils/ieltsSpeakingCatalog';
`, resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'cjs', write: false,
  define: { 'import.meta.env': '{}' } })
const module = { exports: {} }
new Function('module', 'exports', bundle.outputFiles[0].text)(module, module.exports)
const c = module.exports
const papers = c.cambridgeProductivePapers
const writing = c.getWritingFullTestCatalog()
const speaking = c.getIeltsSpeakingFullMockCatalog()
const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const unique = (items, key, label) => {
  const seen = new Map()
  for (const item of items) {
    const signature = key(item)
    assert.ok(!seen.has(signature), `${label}: ${seen.get(signature)} and ${item.id}`)
    seen.set(signature, item.id)
  }
}
unique(writing, test => test.id, 'Duplicate Writing ID')
unique(speaking, test => test.id, 'Duplicate Speaking ID')
unique(writing, test => test.tasks.map(task => normalize(`${task.promptLead} ${task.promptQuestion ?? ''}`)).join('|'), 'Duplicate complete Writing paper')
unique(speaking, test => normalize(JSON.stringify([
  test.parts.part1.questions.map(q => q.q), test.parts.part2.title, test.parts.part2.bullets, test.parts.part3.questions.map(q => q.q),
])), 'Duplicate complete Speaking paper')
assert.equal(papers.length, 44, 'All eleven supplied books contain four complete papers')
assert.deepEqual([...new Set(papers.map(p => p.book))], [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21])
for (const book of new Set(papers.map(p => p.book))) assert.deepEqual(papers.filter(p => p.book === book).map(p => p.test), [1, 2, 3, 4])
const advertising = /iyuce|Edit by|MirslIELTS|1718867188|IELTS Daisy|shohrukhposts|realexamielts|cambridgematerials|Sample Writing answers|UNPARSED|imporiant|advantates|aitention/i
for (const paper of papers) {
  const index = (paper.book - 11) * 4 + paper.test
  const w = c.getWritingFullTestById(`cambridge-${paper.book}-test-${paper.test}-writing`)
  const s = c.findIeltsSpeakingFullMock(`cambridge-${paper.book}-test-${paper.test}-speaking`)
  assert.ok(w?.available && s?.available)
  assert.equal(w.index, index)
  assert.equal(s.index, index)
  assert.deepEqual(w.cambridge, { book: paper.book, test: paper.test })
  assert.deepEqual(s.cambridge, w.cambridge)
  assert.match(paper.source.sha256, /^[a-f0-9]{64}$/)
  assert.ok(paper.source.writingPages.length >= 2)
  assert.ok(paper.source.writingPages.every(Number.isInteger) && Number.isInteger(paper.source.speakingPage))
  assert.deepEqual(s.source.pages, paper.source.speakingPages ?? [paper.source.speakingPage])
  if (paper.writing.task1.visualSource.segments) {
    const visual = paper.writing.task1.visualSource
    assert.equal(visual.segments.length, 2)
    for (const segment of visual.segments) {
      assert.ok(paper.source.writingPages.includes(segment.page))
      assert.ok(segment.crop.every(Number.isInteger) && segment.position.every(Number.isInteger))
      const [left, top, right, bottom] = segment.crop
      const [x, y] = segment.position
      assert.ok(right > left && bottom > top && x >= 0 && y >= 0)
      assert.ok(x + right - left <= visual.width && y + bottom - top <= visual.height, 'Complete original panels fit without cropping or resizing')
    }
  }
  assert.equal(w.tasks.length, 2)
  assert.deepEqual(w.tasks.map(task => task.durationMinutes), [20, 40])
  assert.deepEqual(w.tasks.map(task => task.suggestedWordCount.min), [150, 250])
  w.tasks.forEach(task => {
    assert.equal(c.getWritingTaskById(task.id), task)
    assert.ok(task.promptLead.length > 30)
    assert.doesNotMatch(task.prompt, advertising)
    assert.equal(task.source.publisher, 'Cambridge University Press')
  })
  assert.equal(w.tasks[0].promptLead, paper.writing.task1.lead)
  assert.equal(w.tasks[1].promptQuestion, paper.writing.task2.question)
  assert.equal(w.tasks[0].diagram, undefined, 'Original source artwork must not be redrawn')
  assert.equal(w.tasks[0].chart, undefined)
  assert.equal(w.tasks[0].visual, undefined)
  const asset = readFileSync(`public${w.tasks[0].imageUrl}`)
  const hash = createHash('sha256').update(asset).digest('hex')
  assert.equal(asset.subarray(0, 4).toString(), 'RIFF')
  assert.equal(asset.subarray(8, 12).toString(), 'WEBP')
  assert.equal(hash, paper.writing.task1.visualSource.sha256)
  assert.ok(w.tasks[0].imageUrl.includes(hash.slice(0, 12)), 'Saved attempts use immutable image URLs')
  assert.ok(paper.writing.task1.visualSource.width > 500 && paper.writing.task1.visualSource.height > 300)
  assert.doesNotMatch(w.tasks[0].visualContext, advertising)
  assert.equal(s.parts.part1.questions.length, 4)
  assert.equal(s.parts.part2.bullets.length, 4)
  assert.equal(s.parts.part3.questions.length, 6)
  assert.equal(s.parts.part2.followUp, '', 'No invented source follow-ups')
  assert.equal(s.parts.part2.sample, '', 'No invented source answers')
  assert.deepEqual(s.parts.part1.questions.map(q => q.q), paper.speaking.part1.questions)
  assert.deepEqual(s.parts.part3.questions.map(q => q.q), paper.speaking.part3.flatMap(group => group.questions))
  for (const question of [...s.parts.part1.questions, ...s.parts.part3.questions]) {
    assert.equal(question.sample, '')
    assert.ok(question.q.includes('?') || question.q.endsWith('.'))
    assert.doesNotMatch(question.q, advertising)
  }
}
assert.equal(readdirSync('public/images/ielts-writing/cambridge').length, papers.length)
for (const [catalog, label] of [[writing, 'Writing'], [speaking, 'Speaking']]) {
  const ordered = c.orderProductiveLibrary(catalog)
  assert.deepEqual(ordered.slice(0, 44).map(row => row.number), Array.from({ length: 44 }, (_, i) => i + 1))
  assert.equal(ordered[44].number, 45)
  assert.equal(ordered[44].test.id, `${label.toLowerCase()}-full-1`)
  assert.equal(catalog[0].id, `${label.toLowerCase()}-full-1`, 'Legacy full mock links remain stable')
}
console.log('PASS: 44 original Academic Writing papers, 44 complete Speaking papers (440 questions + 44 cue cards), immutable source crops, complete multi-page sources, book numbering, legacy IDs and no duplicate full papers.')
