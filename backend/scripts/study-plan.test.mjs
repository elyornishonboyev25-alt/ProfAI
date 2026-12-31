import test from 'node:test'
import assert from 'node:assert/strict'
import { createPlan, planInput, record, rollDay, snapshot, dayIn } from '../dist/services/studyPlan.js'
import { schedule, conversations, longForm } from '../dist/utils/studySchedule.js'

const today = dayIn('UTC')
const date = (n) => new Date(Date.parse(today) + n * 86400000).toISOString().slice(0, 10)
const goal = {
  exam: 0,
  band: 7.5,
  score: 1450,
  math: 750,
  parts: [8, 7.5, 6.5, 7],
  focus: [[], []],
  history: [0, 0],
  previous: [6, 1100],
  tz: 'UTC',
  dates: [date(100), null],
}
const task = (p, k) => snapshot(p).tasks.find((t) => t.k === k)
function submit(p, k = 'reading', correct = 11, total = 13) {
  const { resource, parts, minutes } = task(p, k)
  return record(p, { resource, parts, minutes, kind: 'test', correct, total })
}
test('checks selected exams, dates, timezone and combined target', () => {
  assert.equal(planInput.safeParse(goal).success, true)
  for (const change of [
    { exam: 2 },
    { tz: 'foo' },
    { dates: [today, null] },
    { parts: [7, 7, 6, 6] },
    { dates: ['2028-02-30', null] },
    { exam: 1, dates: [null, date(1)], score: 1390, math: 500 },
  ]) {
    assert.equal(planInput.safeParse({ ...goal, ...change }).success, false)
  }
  assert.equal(dayIn('Asia/Tashkent', new Date('2026-12-31T20:00:00Z')), '2027-01-01')
})
test('three distinct nonconsecutive days in each stage, no duplicate or wrong-mode credit', () => {
  const p = createPlan(goal)
  assert.equal(task(p, 'reading').minutes, -1)
  const first = task(p, 'reading')
  assert.equal(
    record(p, { kind: 'test', resource: first.resource, parts: [1], minutes: 20, total: 13, correct: 13 }),
    false,
  )
  let day = 0
  const next = () => rollDay(p, date(++day))
  for (const [stage, minimum, time] of [
    [0, 11, -1],
    [1, 11, 20],
    [2, 10, -1],
    [3, 21, 45],
    [4, 10, -1],
  ]) {
    assert.equal(p.stage, stage)
    const n = stage === 3 ? 26 : 13
    for (const score of [minimum, minimum - 1, minimum, minimum]) {
      if (stage === 3 && task(p, 'reading').parts.length === 1) {
        assert.ok(submit(p))
        assert.equal(p.wins, 2)
        next()
      }
      assert.equal(task(p, 'reading').minutes, time)
      assert.ok(submit(p, 'reading', score, n))
      assert.equal(submit(p, 'reading', n, n), false)
      assert.equal(p.stage, stage)
      next()
    }
  }
  assert.equal(p.stage, 5)
  assert.deepEqual(task(p, 'reading').parts, [1, 2, 3])
  assert.equal(task(p, 'reading').minutes, 60)
})
test('final month overrides every reading stage, including a brand new account', () => {
  const p = createPlan({ ...goal, dates: [date(31), null] })
  assert.equal(task(p, 'reading').minutes, -1)
  assert.equal(snapshot(p, 1).tasks.find((t) => t.k === 'reading').minutes, 60)
  assert.equal(snapshot(p, 31).tasks.length, 0)
})
test('reviews require submission and active foreground time, article requires vocabulary', () => {
  const p = createPlan(goal)
  const review = task(p, 'review').resource
  const pulse = (resource, n) => record(p, { kind: 'pulse', resource, reading: true }, n * 1000)
  assert.equal(pulse(review, 0), false)
  submit(p, 'listening', 35, 40)
  for (const [k, seconds] of [
    ['shadow', 300],
    ['review', 300],
    ['article', 600],
  ]) {
    const id = task(p, k).resource
    pulse(id, 0)
    for (let n = 0; n < seconds; n += 10) {
      pulse(id, 1000 + n)
      pulse(id, 1000 + n)
    }
    assert.equal(task(p, k).done, false)
    pulse(id, 1000 + seconds)
    if (k === 'article') {
      assert.equal(task(p, k).done, false)
      record(p, { resource: id, kind: 'words' })
    }
    assert.equal(task(p, k).done, true)
  }
})
test('skipping to video end earns no credit, continuous playback does', () => {
  const p = createPlan(goal)
  const { resource, seconds } = task(p, 'dialog')
  record(p, { kind: 'ended', resource, position: seconds }, 0)
  assert.equal(task(p, 'dialog').done, false)
  for (let position = 0; position < seconds; position += 10)
    record(p, { kind: 'pulse', resource, position }, position * 1000)
  record(p, { kind: 'ended', resource, position: seconds }, seconds * 1000)
  assert.equal(task(p, 'dialog').done, true)
})
test('both exams prioritise the nearest test and stay close to four hours', () => {
  for (const dates of [
    [60, 90],
    [90, 60],
    [30, 30],
    [18, 60],
    [60, 18],
  ]) {
    for (let stage = 0; stage <= 5; stage++) {
      for (let d = 0; d < 90; d++) {
        const tasks = schedule({ ...goal, stage, exam: 2, dates }, 0, d)
        if (dates[0] !== dates[1]) assert.equal(['math', 'sat'].includes(tasks[0].k), dates[1] < dates[0])
        const m = tasks.reduce((s, t) => s + t.m, 0)
        assert.ok(m >= 215 && m <= 265, String([dates, stage, d, m]))
        for (const kind of ['article', 'listening', 'reading', 'shadow', 'dialog', 'pod'])
          assert.equal(tasks.filter((t) => t.k === kind).length, 1)
      }
    }
  }
})
test('SAT diagnostics feed the next drill and review targets the submitted attempt', () => {
  const p = createPlan({ ...goal, exam: 1, dates: [null, date(60)] })
  const mock = task(p, 'sat')
  assert.equal(mock.m, 134)
  record(p, { kind: 'test', resource: mock.resource, attempt: 'mock-session-1', weak: 'reading-writing' })
  assert.equal(task(p, 'review').url, '/sat/results/mock-session-1')
  rollDay(p, date(2))
  assert.match(task(p, 'sat').url, /section=reading-writing/)
})
test('conversation prompts identify distinct videos, long form is duration filtered', () => {
  assert.equal(new Set(conversations.map((v) => v.youtubeId)).size, conversations.length)
  assert.ok(conversations.length === 351)
  assert.ok(longForm.length === 388 && longForm.every((v) => v.durationSec >= 900 && v.durationSec <= 2400))
})

test('IELTS rotates distinct daily videos across a full 300-day course', () => {
  const assigned = new Set()
  const course = { ...goal, dates: [301, 0], stage: 0 }
  for (let day = 0; day < 300; day++) {
    const tasks = schedule(course, day)
    for (const kind of ['pod', 'dialog']) {
      const video = tasks.find(t => t.k === kind)
      assert.ok(video && !assigned.has(video.resource))
      assert.ok(video.url.includes(video.resource.slice(4)))
      assert.ok(video.url.endsWith(kind === 'pod' ? 'track=listening' : 'track=speaking'))
      assigned.add(video.resource)
    }
  }
  assert.equal(assigned.size, 600)
})
