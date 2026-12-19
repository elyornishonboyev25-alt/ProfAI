import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/owner_learning_test'
process.env.ACCESS_TOKEN_SECRET = 'owner-learning-access-secret-at-least-24'
process.env.REFRESH_TOKEN_SECRET = 'owner-learning-refresh-secret-at-least-24'
const { default: express } = await import('express')
const { default: routes } = await import('../dist/routes/ownerLearning.routes.js')
const { prisma } = await import('../dist/lib/prisma.js')
const { summarizeLearning } = await import('../dist/services/ownerLearning.service.js')
const { fixtureAccessToken, installSessionFixtures } = await import('./helpers/authSessions.mjs')
const now = new Date(), old = new Date(Date.now() - 90 * 86400000)
const learner = { id: 'learner', fullName: 'Learner', email: 'learner@example.test', nickname: 'student', createdAt: old, xp: 50, level: 2, currentStreak: 1 }
const sourceDate = new Date(now.getTime() - 1500)
const source = { id: 'assessment', sourceKey: 'speaking-local-1', sourceType: 'IELTS_SPEAKING_MOCK', title: 'IELTS Speaking 1', examType: 'IELTS', skill: 'IELTS_SPEAKING', score: 7, maxScore: 9, accuracy: null, durationSec: 600, completedAt: sourceDate, breakdown: {} }
const assessments = [source, { ...source, id: 'sat', sourceKey: 'sat-1', title: 'SAT Practice 1', examType: 'SAT', skill: 'SAT_OVERALL', score: 1400, maxScore: 1600, durationSec: 7200, completedAt: old }]
const speaking = { id: 'speaking-server', mode: 'full_mock', modeLabel: source.title, overallBand: 7, fluencyBand: 7.5, lexicalBand: 7, grammarBand: 7, pronunciationBand: 6.5, durationSec: 600, wordCount: 1000, createdAt: now }
let server, base, restoreSessions
const restores = []
function replace(target, key, value) { const previous = target[key]; restores.push(() => { target[key] = previous }); target[key] = value }
let queries = []
before(async () => {
  replace(prisma, '$transaction', async work => typeof work === 'function' ? work(prisma) : Promise.all(work))
  restoreSessions = installSessionFixtures(prisma)
  replace(prisma.user, 'findUnique', async ({ where }) => {
    if (where.id === 'missing') return null
    const email = where.id === 'owner' ? ' ELYORNISHONBOYEV000@GMAIL.COM ' : where.id === 'firdavs' ? 'firdavsalimqulov998@gmail.com' : learner.email
    return { ...learner, id: where.id, role: where.id === 'admin' ? 'ADMIN' : 'USER', email, nickname: where.id === 'erkinov' ? 'erkinov' : learner.nickname }
  })
  replace(prisma.user, 'findMany', async args => { queries.push(args); return [{ ...learner, authSessions: [] }] })
  replace(prisma.user, 'count', async () => 21)
  replace(prisma.assessmentResult, 'findMany', async args => { assert.equal(args.where.userId, 'learner'); return assessments })
  replace(prisma.testAttempt, 'findMany', async () => [{ id: 'reading', testId: 'reading-1', percentage: 75, totalQuestions: 40, correctAnswers: 30, timeSpentSec: 2400, completedAt: now, test: { title: 'Reading 1', category: 'IELTS', subjects: ['Reading'] } }])
  replace(prisma.speakingSession, 'findMany', async () => [speaking])
  replace(prisma.xpEvent, 'findMany', async () => [{ earnedAt: now, eventKey: 'SPEAKING:local-1' }])
  replace(prisma.xpEvent, 'createMany', async () => ({ count: 0 }))
  replace(prisma.aiConversationThread, 'findMany', async () => [{ id: 'chat', title: 'Practice conversation', contextMode: 'general', createdAt: now, updatedAt: now, _count: { messages: 8 } }])
  replace(prisma.voiceAllowanceSession, 'findMany', async () => [
    { id: 'voice', startedAt: new Date(now.getTime() - 120000), endedAt: now, expiresAt: new Date(now.getTime() + 600000), leaseExpiresAt: now, reservedSeconds: 1000, providerCallId: 'connected' },
    { id: 'unused-reservation', startedAt: now, endedAt: now, expiresAt: now, leaseExpiresAt: now, reservedSeconds: 1000, providerCallId: null },
  ])
  replace(prisma.aiUsageEvent, 'groupBy', async () => [{ purpose: 'chat', status: 'SUCCESS', _count: { _all: 4 }, _max: { createdAt: now } }])
  const day = new Date(now.getTime() + 5 * 3600000).toISOString().slice(0, 10)
  replace(prisma.accountLearningData, 'findMany', async () => [
    { key: 'learning-activity:v1:2026-12', value: JSON.stringify({ article: { id: 'article', title: 'Learning languages', category: 'articles', updatedAt: now, durationSec: 90, timing: 'page' }, podcast: { id: 'podcast', title: 'Science podcast', category: 'podcast', updatedAt: now, durationSec: 45, timing: 'playback' } }) },
    { key: 'smarttest-activity-log-v2:learner', value: JSON.stringify({ [day]: { articles: 2, podcast: 1 } }) },
    { key: 'speaking-sessions', value: JSON.stringify([{ id: 'local-1', modeLabel: source.title, date: sourceDate, durationSec: 600, overallBand: 7 }]) },
    { key: 'smarttest-reading-analysis-history-v1:learner', value: JSON.stringify([{ attemptKey: 'reading-save', testTitle: 'Reading 1', savedAt: now, bandScore: 7, totalQuestions: 40 }]) },
    { key: 'smarttest-writing-analysis-v1:learner', value: '{invalid json' },
  ])
  const app = express(); app.use('/owner/learners', routes)
  app.use((error, _req, res, next) => { if (res.headersSent) return next(error); return res.status(500).json({ message: error.message }) })
  server = await new Promise(resolve => { const listening = app.listen(0, '127.0.0.1', () => resolve(listening)) })
  base = `http://127.0.0.1:${server.address().port}`
})
after(async () => { restoreSessions(); restores.reverse().forEach(restore => restore()); await new Promise(resolve => server.close(resolve)) })
const request = (path, sub = 'owner') => fetch(base + path, { headers: sub ? { Authorization: `Bearer ${fixtureAccessToken({ sub, role: sub === 'admin' ? 'ADMIN' : 'USER' })}` } : {} })
const get = async path => { const res = await request(path); assert.equal(res.status, 200, await res.clone().text()); return res.json() }

test('only the saved Elyor email can access both endpoints, including other site owners and admins', async () => {
  for (const path of ['/owner/learners', '/owner/learners/learner']) {
    assert.equal((await request(path, null)).status, 401)
    for (const sub of ['learner', 'firdavs', 'erkinov', 'admin']) assert.equal((await request(path, sub)).status, 403, sub)
    const res = await request(path)
    assert.equal(res.status, 200)
    assert.match(res.headers.get('cache-control'), /no-store/)
  }
})
test('lists every account including users without tracked sessions, with search and stable pagination', async () => {
  const data = await get('/owner/learners?q=student&page=2')
  assert.equal(data.total, 21); assert.equal(data.items[0].id, 'learner')
  assert.equal(data.items[0].lastSeenAt, null)
  const query = queries.at(-1)
  assert.equal(query.skip, 20); assert.equal(query.take, 20)
  assert.equal(query.where.OR[2].nickname.contains, 'student')
  assert.equal(query.select.passwordHash, undefined)
})
test('shows results, criteria, AI counts and playback while preserving score scales and deduplicating speaking by source identity', async () => {
  const data = await get('/owner/learners/learner')
  assert.equal(data.summary.tests, 2); assert.equal(data.summary.speaking, 1)
  assert.equal(data.summary.aiChats, 1); assert.equal(data.summary.aiVoice, 1)
  assert.equal(data.items.find(row => row.id === 'attempt:reading').score, 7)
  assert.equal(data.items.find(row => row.id === 'assessment:sat').score, 1400)
  assert.equal(data.items.find(row => row.id === 'assessment:assessment').details.fluency, 7.5)
  assert.equal(data.items.find(row => row.id === 'chat:chat').details.messages, 8)
  assert.equal(data.items.find(row => row.id === 'chat:chat').durationSec, null)
  assert.equal(data.items.find(row => row.id === 'voice:voice').durationSec, 120)
  assert.ok(data.items.find(row => row.kind === 'playback'))
  assert.equal(data.summary.categories.articles.durationSec, 120)
  assert.equal(data.summary.categories.podcast.durationSec, 60)
  assert.equal(JSON.stringify(data).includes('transcript'), false)
})
test('filters all history before pagination, applies time periods, and rejects malformed filters', async () => {
  assert.ok((await get('/owner/learners/learner?category=articles')).items.every(row => row.category === 'articles'))
  const recent = await get('/owner/learners/learner?days=7')
  assert.equal(recent.summary.tests, 1)
  assert.equal(recent.items.some(row => row.id === 'assessment:sat'), false)
  const page = await get('/owner/learners/learner?page=2')
  assert.equal(page.items.length, 0); assert.ok(page.total > 0)
  for (const path of ['/owner/learners?page=0', '/owner/learners/learner?category=secret', '/owner/learners/learner?days=3', '/owner/learners/learner?page=0']) assert.equal((await request(path)).status, 400)
  assert.equal((await request('/owner/learners/missing')).status, 404)
})
test('summary avoids counting page and result durations twice and retains repeated real attempts', () => {
  const row = { category: 'tests', kind: 'result', at: now.toISOString(), durationSec: 100 }
  const summary = summarizeLearning([row, { ...row, durationSec: 50 }, { ...row, kind: 'visit', durationSec: 120 }])
  assert.equal(summary.tests, 2); assert.equal(summary.durationSec, 150)
})
