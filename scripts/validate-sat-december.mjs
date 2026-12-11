import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { build } from 'esbuild'

const read = name => JSON.parse(readFileSync(`src/data/sat/${name}.json`, 'utf8'))
const allocation = read('december2026Forms'), questions = read('december2026Questions'), solutions = read('decemberHardMathSolutions')
const source = new Map(questions.map(question => [question.sourceQuestionId, question]))
const audit = read('december2026SourceAudit')
assert.equal(audit.publishedPoolSize, questions.length)
assert.equal(audit.forms, allocation.forms.length)
assert.equal(audit.answerKeyQuestionsAdded, 0)
for (const row of audit.records) {
  if (row.status === 'withheld') {
    assert.ok(row.reason && row.publishedQuestionId === null)
    assert.ok(!source.has(`dsatuz-${row.sourceId}`))
  } else assert.ok(source.has(row.publishedQuestionId), `Unaccounted source ${row.sourceId}`)
}
const skills = ['Words in Context', 'Text Structure and Purpose', 'Cross-Text Connections', 'Central Ideas and Details', 'Command of Evidence', 'Inferences', 'Boundaries', 'Form, Structure, and Sense', 'Transitions', 'Rhetorical Synthesis']
const skillCounts = [4,2,1,2,3,2,4,3,3,3]
const levels = ['Foundation', 'Medium', 'Advanced']
assert.equal(source.size, questions.length)
assert.deepEqual(allocation.forms.slice(0,3).map(form => form.title), ['December Prediction 1','December Prediction 2','December Prediction 3'])
assert.equal(allocation.forms.filter(form => form.collection === 'december-prediction').length, 3)
assert.deepEqual(allocation.forms.filter(form => form.collection === 'dsatuz-challenge').map(form => form.title),
  Array.from({ length: 45 }, (_, index) => `Full Mock ${41 + index}`))
const ordinarySources = new Set(), predictionTails = new Set()
for (const form of allocation.forms) {
  const used = new Set(), families = new Set()
  for (const id of ['rw1','rw2','math1','math2']) {
    const rows = form[id].map(key => {
      assert.ok(source.has(key), `Missing source ${key}`)
      assert.ok(!used.has(key), `${form.title} repeats ${key}`)
      used.add(key)
      const family=source.get(key).sourceFamily ?? key
      assert.ok(!families.has(family),`${form.title} repeats a parallel source variant`)
      families.add(family)
      if (form.collection !== 'december-prediction') ordinarySources.add(key)
      return source.get(key)
    })
    const math = id.startsWith('math')
    assert.equal(rows.length, math ? 22 : 27)
    assert.ok(rows.every(q => q.section === (math ? 'math' : 'reading-writing')))
    if (!math) {
      assert.deepEqual(skills.map(skill => rows.filter(q => q.skill === skill).length), skillCounts)
      for (let n=1;n<rows.length;n++) {
        assert.ok(skills.indexOf(rows[n-1].skill) <= skills.indexOf(rows[n].skill))
        if (rows[n-1].skill === rows[n].skill) assert.ok(levels.indexOf(rows[n-1].difficulty) <= levels.indexOf(rows[n].difficulty))
      }
      assert.ok(rows.slice(14,21).every(q => q.domain === 'Standard English Conventions'))
    } else {
      assert.equal(rows.filter(q => q.kind === 'student-response').length, 5)
      assert.equal(new Set(rows.map(q => q.domain)).size, 4)
      for (let n=1;n<rows.length;n++) assert.ok(levels.indexOf(rows[n-1].difficulty) <= levels.indexOf(rows[n].difficulty))
      if (id === 'math2') for (const q of rows.slice(18)) {
        assert.match(q.sourceQuestionId, /^hard-math-\d+$/)
        assert.ok(solutions[q.sourceQuestionId].score >= 8)
        if (form.collection === 'december-prediction') {
          assert.ok(!predictionTails.has(q.sourceQuestionId), 'The three predictions have distinct final Math questions')
          predictionTails.add(q.sourceQuestionId)
        }
      }
    }
  }
  assert.equal(used.size,98)
}
assert.equal(ordinarySources.size, questions.length, 'Every reviewed question belongs to an ordinary full mock')
for (const question of questions) {
  assert.ok(question.prompt.trim() && question.explanation.trim(), question.sourceQuestionId)
  assert.ok(question.sourceContent?.context.trim() || question.sourceContent?.task.trim() || question.visual?.asset)
  assert.ok(question.sourceContent?.explanation.trim())
  if (question.sourceQuestionId.startsWith('dsatuz-june-rw-') && /completes the text/.test(question.sourceContent.task)) {
    assert.match(question.sourceContent.context, /_{3,}/, `Missing response blank in ${question.sourceQuestionId}`)
  }
  if (question.kind === 'multiple-choice') {
    assert.deepEqual(question.choices.map(choice => choice.key), ['A','B','C','D'])
    assert.match(question.correctAnswer,/^[A-D]$/)
    assert.ok(question.choices.every(choice => choice.html?.trim()))
  } else assert.ok(question.acceptedAnswers.includes(question.correctAnswer))
  const content = JSON.stringify([question.sourceContent,question.choices,question.visual])
  assert.doesNotMatch(content,/<(?:script|iframe|form|button|input)\b|javascript:|{{ORIGINAL_VISUAL/i)
  for (const match of content.matchAll(/\/sat\/december-2026\/[a-f0-9]{24}\.(?:svg|png|webp)/g)) assert.ok(existsSync(`public${match[0]}`),match[0])
}

// Independently derive the two values whose key cells can be misread as IDs.
const corrected = source.get('hard-math-11')
assert.equal(corrected.correctAnswer,'403')
for (const x of [-7,0,3,100]) assert.equal((12*x+28)/4-403/13,3*(x-8))
const factors = n => Array.from({ length:n },(_,i)=>i+1).filter(d=>n%d===0)
const possibleMiddle = factors(70).flatMap(r => factors(34).map(q => 34*r/q+70*q/r)).filter(n=>Math.abs(n-Math.round(n))<1e-9)
assert.equal(Math.max(...possibleMiddle),2381)
assert.equal(source.get('hard-math-27').correctAnswer,'2381')

const bundled = await build({ entryPoints:['src/features/sat/catalog.ts','src/features/sat/practiceTest4.ts','src/features/sat/decemberPrediction.ts'],bundle:true,platform:'node',format:'esm',write:false,outdir:'unused' })
const load = index => import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[index].text).toString('base64')}`)
const catalog=await load(0), scoring=await load(1), campaign=await load(2)
for (const form of allocation.forms) {
  const test=catalog.SAT_TEST_CATALOG[form.mockId]
  assert.equal(test.title,form.title)
  assert.equal(test.questionCount,98)
  assert.equal(test.totalDurationSeconds,134*60)
  assert.deepEqual(test.modules.map(module=>module.durationSeconds),[1920,1920,2100,2100])
  for (const module of test.modules) assert.deepEqual(module.questions.map(q=>[q.id,q.number]),module.questions.map((_,i)=>[`${module.id}-${i+1}`,i+1]))
  const answers=Object.fromEntries(test.modules.flatMap(module=>module.questions.map(q=>[q.id,q.correctAnswer])))
  const report=scoring.scoreSATModules(test.modules,answers)
  assert.equal(report.correct,98)
  assert.equal(scoring.scoreSATModules(test.modules,{}).unanswered,98)
  assert.ok(catalog.getSATReviewTests().some(paper=>paper.id===test.id))
  assert.equal(catalog.getSATSectionTest(form.mockId,'math').questionCount,44)
  assert.equal(catalog.getSATSectionTest(form.mockId,'reading-writing').questionCount,54)
}
assert.equal(campaign.decemberPredictionInvitationActive(campaign.DECEMBER_PREDICTION_START-1),false)
assert.equal(campaign.decemberPredictionInvitationActive(campaign.DECEMBER_PREDICTION_START),true)
assert.equal(campaign.decemberPredictionInvitationActive(Date.parse('2026-12-05T23:59:59+05:00')),true)
assert.equal(campaign.decemberPredictionInvitationActive(campaign.DECEMBER_PREDICTION_END),false)
assert.equal(campaign.satCatalogTitle(catalog.getSATSectionTest(41,'math'),'math'),'December Prediction 1 · Math')
console.log(`December SAT: ${allocation.forms.length} full mocks, ${questions.length} reviewed sources, exact skill order and timing, hard Math 19–22, original assets, verified keys, scoring/review/section compatibility and Tashkent campaign boundaries passed.`)
