import assert from 'node:assert/strict'
import papers from '../../src/data/telegramIeltsSpeaking.json'
import { buildStages } from '../../src/components/speaking/ExaminerSession'
import { getFullMockCatalog } from '../../src/utils/ieltsMockCatalog'
import { getIeltsFullTestCatalog, getIeltsReadingUnifiedCatalog } from '../../src/utils/ieltsTrackCatalog'
import { getIeltsSpeakingFullMockCatalog } from '../../src/utils/ieltsSpeakingCatalog'
import { getWritingFullTestCatalog } from '../../src/data/writingTestData'

export async function run() {
  const mocks = getFullMockCatalog()
  assert.equal(mocks.length, 34)
  assert.ok(mocks.every(mock => mock.readyCount === mock.sections.filter(section => section.available).length))
  for (const paper of papers) {
    const seed = {
      sourceQuestionsOnly: true,
      part1: paper.parts.part1.questions.map(question => question.q),
      part2: paper.parts.part2,
      part3: paper.parts.part3.questions.map(question => question.q),
    }
    const stages = buildStages({ mode: 'full_mock', mockSeed: seed })
    assert.deepEqual(stages.map(stage => stage.part), [1, 2, 3])
    assert.deepEqual(stages[0].moves, seed.part1.map(text => ({ type: 'seed', text })))
    assert.equal(stages[1].moves.length, 1, 'No invented or blank Part 2 follow-up')
    assert.equal(stages[1].moves[0].type, 'cuecard')
    assert.deepEqual(stages[2].moves, seed.part3.map(text => ({ type: 'seed', text })))
    assert.ok(stages.every(stage => stage.moves.every(move => move.type !== 'followup')))
    assert.deepEqual(JSON.parse(JSON.stringify(stages)), stages, 'Saved sessions retain the exact original stages')
    const mock = mocks.find(mock => mock.index === paper.index)!
    assert.equal(mock.sections[3].launchPath, `/ielts/speaking/test/${paper.id}`)
    const legacy = buildStages({ mode: 'full_mock', mockSeed: { ...seed, sourceQuestionsOnly: false } })
    assert.ok(legacy[0].moves.some(move => move.type === 'followup'), 'Existing examiner behaviour remains available')
  }
  assert.equal(getIeltsFullTestCatalog('listening').length, 34 + 6)
  assert.equal(getIeltsReadingUnifiedCatalog().length, 35 + 10)
  assert.equal(getIeltsSpeakingFullMockCatalog().filter(test => !test.cambridge).length, 35)
  assert.equal(getWritingFullTestCatalog().filter(test => !test.cambridge).length, 35)
  console.log('PASS: 34 Full Mocks retain their original section identities; Speaking stages contain no generated extra questions')
}
