import React, { act } from 'react'
import assert from 'node:assert/strict'
import { createRoot } from 'react-dom/client'
import Source from '../../src/components/sat/SATSourceContent'
import RichText from '../../src/components/sat/SATRichText'
import content from '../../src/data/sat/december2026Questions.json'
import { DECEMBER_SAT_TESTS, refreshDecemberSATPresentation } from '../../src/features/sat/december2026'

export async function run() {
  const container = document.getElementById('root')!
  const root = createRoot(container)
  await act(async () => root.render(<Source html='<p>While researching a topic, a student has taken the following notes:<br />- First note.<br />Its continuation.<br />- Second <em>note</em>.</p>' />))
  assert.equal(container.querySelectorAll('ul > li').length, 2)
  assert.equal(container.querySelector('li')?.textContent, 'First note. Its continuation.')
  assert.equal(container.querySelectorAll('li em').length, 1)
  await act(async () => root.render(<RichText text={'While researching a topic, a student has taken the following notes:\n- First note.\nIts continuation.\n- Second note.'} />))
  assert.equal(container.querySelectorAll('ul > li').length, 2)
  await act(async () => root.render(<Source html='<p>Safe text</p><script>throw 1</script><input type="number" /><math><mfrac><mn>1</mn><mn>2</mn></mfrac></math>' />))
  assert.equal(container.querySelectorAll('script,input').length, 0)
  assert.equal(container.querySelector('mfrac')?.children.length, 2)

  const grammar = content.filter(q => q.sourceQuestionId.startsWith('dsatuz-hard-grammar-'))
  assert.equal(grammar.length, 146)
  assert.ok(grammar.every(q => !('visual' in q) && q.sourceContent.context.includes('______') && q.choices.every(c => !c.html.includes('<img'))))
  assert.ok(content.filter(q => q.skill === 'Rhetorical Synthesis').every(q => q.sourceContent.context.includes('<ul')))
  assert.ok(content.filter(q => ['dsatuz-june-math-168','dsatuz-june-math-172'].includes(q.sourceQuestionId)).every(q => q.choices.every(c => c.html.includes('<table>') && !c.html.includes('<img'))))
  const supernova = grammar.find(q => q.sourceQuestionId.endsWith('-10'))!
  assert.equal(supernova.correctAnswer, 'B')
  assert.deepEqual(supernova.choices.map(c => c.text), ['results','resulting','had resulted','resulted'])
  const alder = grammar.find(q => q.sourceQuestionId.endsWith('-101'))!
  assert.equal(alder.choices[2].text, 'documented;')
  const scatter = content.find(q => q.sourceQuestionId === 'hard-math-101')!
  await act(async () => root.render(<Source html={scatter.choices[0].html} />))
  assert.equal(container.querySelector('mfrac > :last-child')?.textContent, '1,301')
  assert.ok(scatter.visual?.asset && scatter.sourceContent.task.includes('649'))
  assert.ok(content.every(q => q.sourceContent.context.replace(/<img[^>]*>/g,'').trim() || q.sourceContent.task.trim()))
  assert.ok(content.filter(q => q.sourceContent.task.includes('underlined')).every(q => q.sourceContent.context.includes('<u')))

  const paper = structuredClone(DECEMBER_SAT_TESTS[41])
  const question = paper.modules[0].questions[0]
  const expected = structuredClone(question)
  question.sourceContent = { context:'<img src="old-passage.webp" />', task:'Old question presentation', explanation:'' }
  question.visual = { asset:'old-passage.webp', alt:'Old passage' }
  question.prompt = 'Old presentation'
  const refreshed = refreshDecemberSATPresentation(paper)
  const restored = refreshed.modules[0].questions[0]
  assert.equal(restored.prompt, expected.prompt)
  assert.equal(restored.correctAnswer, expected.correctAnswer)
  assert.equal(restored.id, expected.id)
  assert.deepEqual(restored.visual, expected.visual)
  assert.deepEqual(refreshed.modules.map(m => m.questions.map(q => q.sourceQuestionId)), paper.modules.map(m => m.questions.map(q => q.sourceQuestionId)))
  assert.deepEqual(refreshed.modules.map(m => m.durationSeconds), paper.modules.map(m => m.durationSeconds))
  question.correctAnswer = 'incompatible saved grading key'
  assert.equal(refreshDecemberSATPresentation(paper).modules[0].questions[0].prompt, 'Old presentation')
  await act(async () => root.unmount())
  console.log('SAT presentation: typed passages/choices, preserved fractions and underlines, semantic bullets, sanitization and stable saved-paper grading passed.')
}
