import assert from 'node:assert/strict'
import { mockListeningTests } from '../../src/data/listeningPassages'
import { getIeltsFullTestCatalog, isAvailableIeltsTrackTest } from '../../src/utils/ieltsTrackCatalog'
import { getFullMockCatalog, getFullMockById } from '../../src/utils/ieltsMockCatalog'
import { resolveIeltsTestById } from '../../src/utils/ieltsTestCatalog'
import { getIeltsTestVocabulary } from '../../src/utils/ieltsTestVocabulary'
import { evaluateReadingAnswers } from '../../src/utils/ieltsUtils'
import { buildListeningDayTest, buildListeningFullTest } from '../../src/utils/generatedIeltsTests'
import { getCatalogMockResults } from '../../src/utils/ieltsCatalogResults'
import { accountStorageFor } from '../../src/utils/accountStorage'

export async function run() {
  assert.equal(mockListeningTests.length, 34)
  const catalog = getIeltsFullTestCatalog('listening')
  assert.equal(catalog.length, 34 + 6)
  assert.equal(catalog.some(entry => entry.index === 19), false)
  assert.equal(isAvailableIeltsTrackTest('listening', 'ielts-listening-19'), false)
  assert.equal(getIeltsTestVocabulary('ielts-listening-19'), null)
  for (const id of ['ielts-listening-19', 'listening-full-19', 'listening-day-19']) {
    assert.equal(resolveIeltsTestById(id), null)
    assert.equal(resolveIeltsTestById(id, { answers: {}, detailedBreakdown: { paperSnapshot: {
      id, title: 'Old paper', type: 'Academic', module: 'Listening', duration: 40, totalQuestions: 40,
      sections: [{ id: 'lt19-part1', title: 'Old questions', questions: [] }],
    } } }), null, 'A withdrawn paper cannot reopen through a saved snapshot')
  }
  assert.equal(getFullMockCatalog().length, 34)
  assert.equal(getFullMockById('full-mock-19'), null)
  assert.equal(buildListeningDayTest(19), null)
  assert.ok(catalog.some(entry => entry.index === 17), 'An incomplete recording keeps its original catalog slot')
  for (const id of ['ielts-listening-17', 'listening-full-17', 'listening-day-17']) assert.equal(isAvailableIeltsTrackTest('listening', id), false)
  assert.equal(buildListeningDayTest(17), null)
  assert.equal(buildListeningFullTest(17), null)
  const heldMock = getFullMockById('full-mock-17')!
  assert.equal(heldMock.sections[0].available, false)
  assert.equal(heldMock.sections[0].launchPath, null)
  const test17 = resolveIeltsTestById('ielts-listening-17')!
  const old17 = JSON.parse(JSON.stringify(test17))
  old17.sections[3].groups[0].blocks.find((block: { text?: string }) => block.text?.includes('2,000 km wide')).text = 'The area consists of a dry grassland plain up to 2000 km²'
  const reviewed17 = resolveIeltsTestById(test17.id, { answers: { 'lt17-q31': 'ice' }, detailedBreakdown: { paperSnapshot: old17 } })!
  assert.ok(reviewed17.sections[3].groups?.[0].blocks.some(block => block.kind === 'text' && block.text.includes('2,000 km wide')), 'Saved Analyze repairs the incorrect area unit without changing question identity')
  const test2 = resolveIeltsTestById('ielts-listening-2')!
  const old2 = JSON.parse(JSON.stringify(test2))
  old2.sections[2].title = 'Moa Dinosaur'
  old2.sections[1].questions[0].text = 'Chocolate beans are ___ and then bags are shipped.'
  const reviewed2 = resolveIeltsTestById(test2.id, { answers: {}, detailedBreakdown: { paperSnapshot: old2 } })!
  assert.equal(reviewed2.sections[2].title, 'The Moa')
  assert.ok(reviewed2.sections[1].questions[0].text.startsWith('Cocoa beans'))
  const test3 = resolveIeltsTestById('ielts-listening-3')!
  const old3 = JSON.parse(JSON.stringify(test3))
  old3.sections[0].questions[3].correctAnswer = 'B'
  old3.sections[2].questions[9].correctAnswer = 'photocopy'
  old3.sections[3].questions[6].correctAnswer = 'mental ability'
  const reviewed3 = resolveIeltsTestById(test3.id, { answers: { 'lt3-jan2026-q4': 'A' }, detailedBreakdown: { paperSnapshot: old3 } })!
  assert.equal(evaluateReadingAnswers([reviewed3.sections[0]], { 'lt3-jan2026-q4': 'A' }).summary.correctAnswers, 1)
  assert.equal(evaluateReadingAnswers([reviewed3.sections[0]], { 'lt3-jan2026-q4': 'B' }).summary.correctAnswers, 0)
  for (const [number, answer] of [[28, 'journals'], [30, 'photocopies'], [37, 'mental abilities']] as const) {
    assert.equal(evaluateReadingAnswers(reviewed3.sections, { [`lt3-jan2026-q${number}`]: answer }).summary.correctAnswers, 1, `Recorded answer for Q${number} must be accepted`)
  }
  assert.equal(buildListeningDayTest(20)?.sections[0].id, mockListeningTests.find(test => test.id === 'ielts-listening-20')?.sections[1].id)
  const storage = accountStorageFor('listening-retirement-test')
  storage.setItem('smarttest:full-mock-results:v1', JSON.stringify({
    'full-mock-35': { listening: { testId: 'ielts-listening-35', band: 7, completedAt: '2026-12-05' } },
    'full-mock-19': { listening: { testId: 'ielts-listening-19', band: 8, completedAt: '2026-12-04' } },
  }))
  assert.deepEqual(getCatalogMockResults('listening-retirement-test', 'listening').map(result => result.testId), ['ielts-listening-35'])
  storage.removeItem('smarttest:full-mock-results:v1')
  for (const number of [18, 20, 24, 31, 35]) {
    assert.equal(catalog.find(entry => entry.index === number)?.testId, `ielts-listening-${number}`)
    assert.equal(getFullMockById(`full-mock-${number}`)?.sections[0].launchPath, `/test/listening/ielts-listening-${number}`)
  }
  const test31 = resolveIeltsTestById('ielts-listening-31')!
  const test9 = resolveIeltsTestById('ielts-listening-9')!
  const old9 = JSON.parse(JSON.stringify(test9))
  old9.sections[0].groups[0].blocks.find((block: { text?: string }) => block.text?.startsWith('Mailing address:')).text = 'Mailing address: 117 Garden Road, Prestwin'
  old9.sections[2].questions[3].correctAnswer = 'A'
  const reviewed9 = resolveIeltsTestById(test9.id, { answers: { 'lt9-q24': 'C' }, detailedBreakdown: { paperSnapshot: old9 } })!
  assert.ok(reviewed9.sections[0].groups?.[0].blocks.some(block => block.kind === 'text' && block.text.includes('117 Green Road')))
  assert.equal(evaluateReadingAnswers(reviewed9.sections, { 'lt9-q24': 'C' }).summary.correctAnswers, 1)
  assert.equal(evaluateReadingAnswers(reviewed9.sections, { 'lt9-q24': 'A' }).summary.correctAnswers, 0)
  const test10 = resolveIeltsTestById('ielts-listening-10')!
  const old10 = JSON.parse(JSON.stringify(test10))
  old10.continuousAudioUrl = '/audio/ielts-listening/listening-full-test-10.mp3'
  const reviewed10 = resolveIeltsTestById(test10.id, { answers: {}, detailedBreakdown: { paperSnapshot: old10 } })!
  assert.ok(reviewed10.continuousAudioUrl?.endsWith('listening-full-test-10-ordered.mp3'), 'Saved review plays corrected Parts 1–4 audio')
  const part = test31.sections[0]
  const old = JSON.parse(JSON.stringify(test31))
  old.sections[0].sourceQuestionsHtml = part.sourceQuestionsHtml!.replace('Address: 102 ', 'Address: ').replace('Street, Northbridge', '102 Street, Northbridge')
  const repaired = resolveIeltsTestById(test31.id, { answers: {}, detailedBreakdown: { paperSnapshot: old } })!
  assert.ok(repaired.sections[0].sourceQuestionsHtml?.includes('Address: 102 '))
  const q2 = repaired.sections[0].questions.find(q => q.number === 2)!
  assert.equal(evaluateReadingAnswers([repaired.sections[0]], { [q2.id]: 'Market' }).summary.correctAnswers, 1)
  const test24 = resolveIeltsTestById('ielts-listening-24')!
  assert.equal(test24.sections[0].title, 'Hiring a Public Room')
  assert.notEqual(test24.sections[0].id, 'lt24-part1', 'Replacement questions get a new identity for saved attempts')
  assert.ok(test24.sections[0].audioUrl?.includes('public-room'))
  for (const [index, answer] of ['Charlton', '115', 'cash', 'parking', 'music', 'entry', 'stage', 'code', 'floor', 'decorations'].entries()) {
    assert.equal(evaluateReadingAnswers([test24.sections[0]], { [test24.sections[0].questions[index].id]: answer }).summary.correctAnswers, 1)
  }
  console.log('PASS: withdrawn Listening 19, stable Full Mock identities, saved Q2 repair and new Part 1 answer key')
}
