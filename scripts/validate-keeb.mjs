import assert from 'node:assert/strict'
import fs from 'node:fs'
import { JSDOM } from 'jsdom'
import { build } from 'esbuild'

const bundled = await build({ stdin: { contents: `
export { evaluateReadingAnswers } from './src/utils/ieltsUtils';
export { listKnownIeltsTests, resolveIeltsTestById } from './src/utils/ieltsTestCatalog';
export { getWritingFullTestCatalog, getWritingTaskById } from './src/data/writingTestData';
export { getIeltsFullTestCatalog, getIeltsReadingUnifiedCatalog, isAvailableIeltsTrackTest } from './src/utils/ieltsTrackCatalog';
`, resolveDir: process.cwd() }, bundle: true, write: false, platform: 'node', format: 'cjs', define: { 'import.meta.env': '{}' }, loader: { '.jpg': 'dataurl', '.png': 'dataurl' } })
const module = { exports: {} }
new Function('module', 'exports', bundled.outputFiles[0].text)(module, module.exports)
const c = module.exports
const tests = c.listKnownIeltsTests().filter(test => test.id.startsWith('keeb-'))
assert.equal(tests.filter(t => t.module === 'Reading').length, 10)
assert.equal(tests.filter(t => t.module === 'Listening').length, 6)
for (const test of tests) {
  const skill = test.module.toLowerCase()
  assert.equal(c.resolveIeltsTestById(test.id).id, test.id)
  assert.ok(c.isAvailableIeltsTrackTest(skill, test.id))
  const answers = {}
  const numbers = []
  for (const section of test.sections) {
    if (skill === 'listening') assert.ok(fs.statSync('public' + section.audioUrl).size > 500000)
    const dom = new JSDOM(section.sourceQuestionsHtml)
    const doc = dom.window.document
    for (const image of doc.images) assert.ok(fs.existsSync('public' + image.getAttribute('src')))
    assert.equal(doc.querySelectorAll('script, iframe, [onerror], [onclick]').length, 0)
    for (const q of section.questions) {
      const controls = [...doc.querySelectorAll('[data-source-question="' + q.id + '"]')]
      assert.ok(controls.length, q.id)
      const key = q.correctAnswer
      const multi = Array.isArray(key)
      const slots = multi ? key.length : 1
      for (let i = 0; i < slots; i++) numbers.push(q.number + i)
      if (q.options) {
        const options = controls.flatMap(el => el.options ? Array.from(el.options, o => o.value) : [el.value])
        for (const value of multi ? key : [key]) assert.ok(options.includes(value), q.id + ' ' + value)
      }
      answers[q.id] = multi ? [...key].reverse() : key.split(' / ')[0]
    }
    dom.window.close()
  }
  assert.deepEqual(numbers, Array.from({length:40}, (_,i) => i+1))
  const result = c.evaluateReadingAnswers(test.sections, answers)
  assert.equal(result.summary.correctAnswers, 40, test.id)
  assert.equal(c.evaluateReadingAnswers(test.sections, {}).summary.skippedAnswers, 40)
}
for (let i = 1; i <= 15; i++) {
  const task = c.getWritingTaskById('writing-topic-' + i)
  assert.equal(task.taskType, 'task1')
  assert.ok(task.prompt && fs.existsSync('public' + task.imageUrl))
  const svg = new JSDOM(fs.readFileSync('public' + task.imageUrl, 'utf8'), { contentType: 'image/svg+xml' })
  const labels = [...svg.window.document.querySelectorAll('text')]
  assert.ok(labels.length, task.id)
  if (i === 13) {
    const rows = new Set(labels.filter(el => ['Nigeria', 'Chad', 'Congo', 'Somalia'].includes(el.textContent)).map(el => el.getAttribute('y')))
    assert.equal(rows.size, 4, 'Oil production table must have four separate country rows')
    for (const y of rows) assert.equal(labels.filter(el => el.getAttribute('y') === y).length, 6)
  }
  svg.window.close()
}
console.log(tests.length, 'papers checked, 15 standalone tasks')
