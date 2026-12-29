import { voiceUsageFixture } from './helpers/voiceUsage.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import express from 'express'
import { WebSocketServer } from 'ws'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test'
process.env.ACCESS_TOKEN_SECRET = 'assistant-test-access-secret-000'
process.env.REFRESH_TOKEN_SECRET = 'assistant-test-refresh-secret-000'
for (const key of ['GEMINI_API_KEY', 'GEMINI_API_KEY_2', 'GEMINI_API_KEY_3', 'GEMINI_API_KEY_4', 'GEMINI_API_KEY_5', 'OPENAI_API_KEY', 'HF_ACCESS_TOKEN']) process.env[key] = ''
const { app } = await import('../dist/app.js')
const { env } = await import('../dist/config/env.js')
const { prisma } = await import('../dist/lib/prisma.js')
prisma.botEnrollment.findMany = async () => []
prisma.botEnrollment.updateMany = async () => ({ count: 0 })
prisma.botClass.findMany = async () => []
prisma.accountLearningData.findMany = async () => []
prisma.novaSkillEvidence.findMany = async () => []
prisma.novaSessionDiagnostics.upsert = async () => ({})
const { fixtureAccessToken: signAccessToken, installSessionFixtures } = await import('./helpers/authSessions.mjs')
const { parseAssistantReply, partialAssistantReply, boundedHistory, buildCoachPrompt, assistantContextSchema } = await import('../dist/services/assistantPolicy.js')
const { validateAudioAssessment } = await import('../dist/services/speakingAssessment.service.js')
const { voiceInstructions } = await import('../dist/services/realtimeCoach.service.js')
const { loadAssistantRecords, answerAssistant } = await import('../dist/services/assistant.service.js')
const { generateAiText } = await import('../dist/services/aiProvider.service.js')
const { readEventStream } = await import('../dist/utils/eventStream.js')

// These integration tests exercise AI routes with a full-access test account.
// Billing itself is covered by coin-billing.test.mjs; never use a live database.
const voiceReservations = new Map()
prisma.voiceAllowanceSession.findMany = async () => []
prisma.voiceAllowanceSession.findFirst = async ({ where }) => [...voiceReservations.values()].find(row =>
  (!where.id || row.id === where.id) && (!where.userId || row.userId === where.userId) && row.endedAt === null &&
  (!where.expiresAt?.gt || row.expiresAt > where.expiresAt.gt)) ?? null
prisma.voiceAllowanceSession.create = async ({ data }) => {
  const row = { ...data, endedAt: null }; voiceReservations.set(row.id, row); return { ...row }
}
prisma.voiceAllowanceSession.update = async ({ where, data }) => Object.assign(voiceReservations.get(where.id), data)
prisma.$transaction = async (operation) => operation({
  botEnrollment: { findMany: async () => [] },
  $queryRaw: async () => [], coinWallet: { findUnique: async () => ({ balance: 1000 }) },
  user: { findUniqueOrThrow: async () => ({ role: 'ADMIN', email: 'test@example.invalid', nickname: null }) },
  premiumGrant: { findUnique: async () => null },
  billingSubscription: { findMany: async () => [] },
  voiceAllowanceSession: prisma.voiceAllowanceSession,
  featureUsage: voiceUsageFixture(),
})
installSessionFixtures(prisma)
prisma.user.findUnique = async ({ where }) => ({ id: where.id, role: 'USER' })
prisma.user.findUniqueOrThrow = async () => ({ role: 'ADMIN', email: 'test@example.invalid', nickname: null })
prisma.premiumGrant.findUnique = async () => null
prisma.billingSubscription.findMany = async () => []
prisma.freeTrial.findUnique = async () => null

test('stream decoding preserves split Unicode and incomplete JSON escapes', async () => {
  const value = JSON.stringify({ reply: 'Salom! O‘zbekcha 😊\n“Misol”', actions: [] })
  let previous = ''
  for (let i = 1; i <= value.length; i++) {
    const partial = partialAssistantReply(value.slice(0, i))
    assert.ok(partial.startsWith(previous), `reply regressed at ${i}`)
    previous = partial
  }
  assert.equal(previous, 'Salom! O‘zbekcha 😊\n“Misol”')
  assert.equal(partialAssistantReply('{"reply":"A\\u0'), 'A')
  assert.equal(partialAssistantReply('{"actions":[]'), '')
  const bytes = new TextEncoder().encode('data: {"text":"O‘zbek 😊"}\r\n\r\ndata: [DONE]\n\n')
  const body = new ReadableStream({ start(controller) { for (const byte of bytes) controller.enqueue(Uint8Array.of(byte)); controller.close() } })
  const events = []
  for await (const event of readEventStream(body)) events.push(event)
  assert.deepEqual(events, ['{"text":"O‘zbek 😊"}', '[DONE]'])
})

test('only valid actions and useful memories survive; Listening never gets a timer', () => {
  const result = parseAssistantReply(JSON.stringify({ reply: 'Ready.', actions: [
    { type: 'navigate', target: 'https://evil.invalid' },
    { type: 'open_test', payload: { track: 'listening', ordinal: 2, timerEnabled: true, durationMinutes: 30 } },
    { type: 'save_word', payload: { term: 'resilient', definition: 'Able to recover.' } },
  ], memoryUpdates: [{ key: 'api_key', value: 'private credential' }, { key: 'target_score', value: 'IELTS 7.5' }] }))
  assert.equal(result.actions.length, 2)
  assert.equal(result.actions[0].payload.timerEnabled, false)
  assert.equal(result.actions[0].payload.durationMinutes, undefined)
  assert.deepEqual(result.memoryUpdates, [{ key: 'target_score', value: 'IELTS 7.5' }])
  assert.throws(() => parseAssistantReply('{"reply":"unfinished'))
})

test('voice and text share grounding, language and honest assessment rules', () => {
  const context = assistantContextSchema.parse({ language: 'uz', workspace: 'ielts' })
  assert.match(buildCoachPrompt(context), /natural Uzbek/)
  assert.match(buildCoachPrompt(context), /Never infer pronunciation from text/)
  assert.match(buildCoachPrompt(context, 'voice'), /sufficiently detailed for a full lesson/)
  assert.match(voiceInstructions({ ...context, mode: 'examiner' }, {}), /Never correct, praise, coach or score/)
  const history = Array.from({ length: 100 }, (_, i) => ({ role: 'user', content: String(i).padEnd(1000, '.') }))
  assert.equal(boundedHistory(history, 2500).length, 2)
  assert.ok(boundedHistory(history)[0].content.startsWith('76'))
})

test('automatic reply language follows every new question while exam English remains fixed', () => {
  const automatic = assistantContextSchema.parse({ workspace: 'ielts' })
  assert.equal(automatic.language, 'auto')
  const prompt = buildCoachPrompt(automatic)
  assert.match(prompt, /on every turn/)
  assert.match(prompt, /Uzbek.*English.*Russian/)
  assert.match(prompt, /not a quoted passage, essay, code, screenshot or English exam example/)
  assert.match(prompt, /explicit request for a different response/)
  assert.match(prompt, /Never ask the learner to select a language/)
  assert.match(buildCoachPrompt({ ...automatic, mode: 'examiner' }), /Reply in English for the speaking examination/)
  for (const language of ['en', 'uz', 'ru']) {
    assert.equal(parseAssistantReply(JSON.stringify({ reply: 'Example', language })).replyLanguage, language)
  }
  assert.equal(parseAssistantReply(JSON.stringify({ reply: 'Legacy reply' })).replyLanguage, undefined)
  const invalidLanguage = parseAssistantReply(JSON.stringify({ reply: 'Useful reply', language: 'invalid' }))
  assert.equal(invalidLanguage.replyLanguage, undefined)
  assert.equal(invalidLanguage.reply, 'Useful reply', 'Invalid optional language metadata cannot discard useful text; the actual output guard validates prose')
})

test('history queries skip empty conversations before applying the account limit', async (t) => {
  const original = prisma.aiConversationThread.findMany
  const userId = 'history-owner'
  prisma.aiConversationThread.findMany = async (query) => {
    assert.deepEqual(query.where, { userId, messages: { some: {} } })
    assert.equal(query.take, 50)
    return [{ id: 'meaningful', title: 'Original title', messages: [{ role: 'user', content: 'Original test question remains unchanged.' }] }]
  }
  const server = app.listen(0)
  t.after(() => { prisma.aiConversationThread.findMany = original; server.closeAllConnections(); server.close() })
  const token = signAccessToken({ sub: userId, role: 'USER' })
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/ai-workspace/threads`, { headers: { Authorization: `Bearer ${token}` } })
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.items[0].messages[0].content, 'Original test question remains unchanged.')
})

test('audio grades use equal weights and reject invented answer evidence', () => {
  const history = [{ role: 'candidate', text: 'I enjoy reading books.' }]
  const result = { fluencyBand: 6, lexicalBand: 7, grammarBand: 6, pronunciationBand: 7, summary: 'Practice estimate.', strengths: ['Clear idea'], weaknesses: ['Develop the reason'], improvementPriorities: [{ area: 'Grammar', target: 7, action: 'Extend the answer.' }], evidence: [{ criterion: 'pronunciation', answerIndex: 0, quote: 'reading books', explanation: 'Stress was clear in this sample.', exercise: 'Repeat with natural rhythm.' }] }
  result.evidence.push(...['fluency', 'lexical', 'grammar'].map(criterion => ({ criterion, answerIndex: 0, quote: 'I enjoy reading books.', explanation: 'The answer uses a clear, relevant sentence.', exercise: 'Expand with a reason.' })))
  result.improvedAnswers = [{ answerIndex: 0, original: history[0].text, improved: 'I really enjoy reading.' }]
  assert.equal(validateAudioAssessment(JSON.stringify(result), history, [0]).overallBand, 6.5)
  assert.deepEqual(validateAudioAssessment(JSON.stringify(result), history, [0]).improvedAnswers, result.improvedAnswers)
  for (const improvedAnswers of [[], undefined, [{ ...result.improvedAnswers[0], original: 'Invented answer' }], [{ ...result.improvedAnswers[0], answerIndex: 1 }], [...result.improvedAnswers, ...result.improvedAnswers], [{ ...result.improvedAnswers[0], improved: ' ' }]]) {
    const assessed = validateAudioAssessment(JSON.stringify({ ...result, improvedAnswers }), history, [0])
    assert.deepEqual(assessed.improvedAnswers, [], 'Invalid optional rewrites must not be attached to the candidate answer')
    assert.equal(assessed.overallBand, 6.5, 'Missing coaching must not discard an otherwise grounded assessment')
  }
  assert.throws(() => validateAudioAssessment(JSON.stringify(result), history, [1]))
  assert.throws(() => validateAudioAssessment(JSON.stringify({ ...result, evidence: [{ ...result.evidence[0], quote: 'invented sentence' }] }), history, [0]))
})

test('memory editing, learning notes and diagnostics enforce owner boundaries and revision checks', async t => {
  const { NovaDiagnostics } = await import('../dist/services/novaDiagnostics.js')
  const original = { transaction: prisma.$transaction, evidence: prisma.novaSkillEvidence.findMany, sessions: prisma.voiceAllowanceSession.findFirst, metrics: prisma.novaSessionDiagnostics.findMany, saveMetrics: prisma.novaSessionDiagnostics.upsert }
  let memory = { id: 'private-memory', userId: 'owner-a', key: 'address_preference', value: 'Use siz', revision: 1, origin: 'user', previousValues: [] }
  const aiMemory = {
    findFirst: async ({ where }) => where.id === memory.id && where.userId === memory.userId ? memory : null,
    updateMany: async ({ where, data }) => { if (where.userId !== memory.userId || where.revision !== memory.revision) return { count: 0 }; memory = { ...memory, ...data, revision: memory.revision + 1 }; return { count: 1 } },
  }
  prisma.$transaction = async operation => original.transaction(tx => operation({ ...tx, aiMemory }))
  prisma.novaSkillEvidence.findMany = async ({ where }) => where.userId === 'owner-a' ? [{ topicKey: 'fractions', topic: 'Fractions', sourceTurnId: 'attempt', quote: '2/4=1/2', outcome: 'correct', assistance: 'hinted', confidence: .7, observedAt: new Date() }] : []
  const sessionId = '2ed49252-ce92-4368-829b-45bc32b3e527', metrics = []
  prisma.voiceAllowanceSession.findFirst = async ({ where }) => where.id === sessionId && where.userId === 'owner-a' ? { id: sessionId, userId: 'owner-a', endedAt: new Date() } : null
  prisma.novaSessionDiagnostics.upsert = async ({ create }) => { metrics.push(create); return create }
  prisma.novaSessionDiagnostics.findMany = async ({ where }) => metrics.filter(row => row.userId === where.userId)
  const server = app.listen(0), base = `http://127.0.0.1:${server.address().port}/api/v1`
  const headers = owner => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${signAccessToken({ sub: owner, role: 'USER' })}` })
  t.after(() => { prisma.$transaction = original.transaction; prisma.novaSkillEvidence.findMany = original.evidence; prisma.voiceAllowanceSession.findFirst = original.sessions; prisma.novaSessionDiagnostics.findMany = original.metrics; prisma.novaSessionDiagnostics.upsert = original.saveMetrics; server.closeAllConnections(); server.close() })
  const patch = (owner, revision) => fetch(`${base}/ai-workspace/memories/private-memory`, { method: 'PATCH', headers: headers(owner), body: JSON.stringify({ value: 'Use sen', revision }) })
  assert.equal((await patch('owner-b', 1)).status, 404)
  assert.equal((await patch('owner-a', 1)).status, 200)
  assert.equal((await patch('owner-a', 1)).status, 409)
  assert.equal(memory.value, 'Use sen'); assert.equal(memory.revision, 2)
  const notes = owner => fetch(`${base}/ai-workspace/skills`, { headers: headers(owner) }).then(response => response.json())
  assert.equal((await notes('owner-a')).items[0].lastPractice.quote, '2/4=1/2')
  assert.deepEqual((await notes('owner-b')).items, [])
  const snapshot = new NovaDiagnostics().snapshot()
  const post = owner => fetch(`${base}/ai/voice/diagnostics`, { method: 'POST', headers: headers(owner), body: JSON.stringify({ sessionId, provider: 'gemini', model: 'gemini-3.8-live', snapshot }) })
  assert.equal((await post('owner-b')).status, 404); assert.equal(metrics.length, 0)
  assert.equal((await post('owner-a')).status, 204)
  const other = await fetch(`${base}/ai/voice/diagnostics`, { headers: headers('owner-b') }).then(response => response.json())
  assert.deepEqual(other.items, [])
})

test('history API persists delivery metadata and scopes every read/write to its owner', async t => {
  const originals = { transaction: prisma.$transaction, owned: prisma.aiConversationThread.findFirst, list: prisma.aiConversationThread.findMany }
  const rows = []
  prisma.aiConversationThread.findFirst = async ({ where }) => where.id === 'nova-private' && where.userId === 'nova-owner' ? { id: where.id } : null
  prisma.aiConversationThread.findMany = async ({ where }) => where.userId === 'nova-owner' ? [{ id: 'nova-private', messages: rows }] : []
  prisma.$transaction = async work => originals.transaction(tx => work({ ...tx,
    aiConversationMessage: { findFirst: async ({ where }) => rows.find(row => row.id === where.id && row.threadId === where.threadId) ?? null, create: async ({ data }) => { rows.push(data); return data } },
    aiConversationThread: { update: async () => ({}) },
  }))
  const server = app.listen(0)
  t.after(() => {
    prisma.$transaction = originals.transaction; prisma.aiConversationThread.findFirst = originals.owned; prisma.aiConversationThread.findMany = originals.list
    server.closeAllConnections(); server.close()
  })
  const base = `http://127.0.0.1:${server.address().port}/api/v1/ai-workspace`
  const headers = owner => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${signAccessToken({ sub: owner, role: 'USER' })}` })
  const metadata = { expression: 'supportive', delivery: 'voice', status: 'interrupted', performance: {
    tone: 'supportive', expression: 'supportive', intensity: .3, gesture: 'none', delivery: { pace: 'slow', warmth: 'high', emphasis: 'light' },
  } }
  const body = JSON.stringify({ id: 'nova-message', role: 'assistant', content: 'One step at a time.', locale: 'en', metadata })
  assert.equal((await fetch(`${base}/threads/nova-private/messages`, { method: 'POST', headers: headers('other-owner'), body })).status, 404)
  assert.equal(rows.length, 0)
  assert.equal((await fetch(`${base}/threads/nova-private/messages`, { method: 'POST', headers: headers('nova-owner'), body })).status, 201)
  assert.deepEqual(rows[0].metadata, metadata)
  assert.equal((await fetch(`${base}/threads/nova-private/messages`, { method: 'POST', headers: headers('nova-owner'), body })).status, 201)
  assert.equal(rows.length, 1, 'A lost network acknowledgement can be retried without duplicating a finalized message')
  const loaded = await (await fetch(`${base}/threads`, { headers: headers('nova-owner') })).json()
  assert.deepEqual(loaded.items[0].messages[0].metadata, metadata)
  assert.deepEqual((await (await fetch(`${base}/threads`, { headers: headers('other-owner') })).json()).items, [])
  const invalid = JSON.stringify({ role: 'assistant', content: 'Invalid.', metadata: { ...metadata, performance: { ...metadata.performance, intensity: 4 } } })
  assert.equal((await fetch(`${base}/threads/nova-private/messages`, { method: 'POST', headers: headers('nova-owner'), body: invalid })).status, 400)
  assert.equal(rows.length, 1)
})

test('authenticated chat streams, keeps memory private and refuses foreign threads', async (t) => {
  const nativeFetch = globalThis.fetch
  const originals = { user: prisma.user.findUnique, memory: prisma.aiMemory.findMany, thread: prisma.aiConversationThread.findFirst, usage: prisma.aiUsageEvent.create }
  prisma.user.findUnique = async ({ where }) => ({ id: where.id, role: 'USER', fullName: 'Test Learner', profile: null, aiPreference: null })
  prisma.aiMemory.findMany = async () => [{ key: 'target_score', value: 'IELTS 7.5' }]
  prisma.aiConversationThread.findFirst = async ({ where }) => where.id === 'own-thread' ? { id: where.id } : null
  prisma.aiUsageEvent.create = async ({ data }) => data
  env.OPENAI_API_KEY = 'fake-test-key'
  env.AI_CHAT_PROVIDER = 'openai'
  env.AI_CHAT_MODEL = 'gpt-4.1-mini'
  const server = app.listen(0)
  const base = `http://127.0.0.1:${server.address().port}`
  let modelCalls = 0
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith(base)) return nativeFetch(url, options)
    modelCalls++
    const body = JSON.parse(options.body)
    assert.match(body.messages[0].content, /natural Uzbek/)
    assert.match(body.messages[1].content, /IELTS 7.5/)
    const text = JSON.stringify({ reply: 'Salom! Maqsadingizga mos mashq qilamiz.', actions: [], memoryUpdates: [] })
    const deltas = [text.slice(0, 14), text.slice(14)]
    return new Response(deltas.map((delta) => `data: ${JSON.stringify({ choices: [{ delta: { content: delta } }] })}\n\n`).join('') + 'data: [DONE]\n\n', { headers: { 'Content-Type': 'text/event-stream' } })
  }
  t.after(() => {
    globalThis.fetch = nativeFetch; env.OPENAI_API_KEY = ''; env.AI_CHAT_PROVIDER = 'auto'; env.AI_CHAT_MODEL = ''
    prisma.user.findUnique = originals.user; prisma.aiMemory.findMany = originals.memory; prisma.aiConversationThread.findFirst = originals.thread; prisma.aiUsageEvent.create = originals.usage
    server.closeAllConnections(); server.close()
  })
  const post = (path, body, auth = true) => nativeFetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${signAccessToken({ sub: 'test-user', role: 'USER' })}` } : {}) }, body: typeof body === 'string' ? body : JSON.stringify(body) })
  for (const path of ['/api/v1/ai/assistant/stream', '/api/v1/ai/voice/connect', '/api/v1/ai/speaking-audio/assess']) assert.equal((await post(path, '{bad-json', false)).status, 401)
  const body = { message: 'Salom', language: 'uz', workspace: 'ielts', threadId: 'own-thread' }
  const streamed = await post('/api/v1/ai/assistant/stream', body)
  const response = await streamed.text()
  assert.match(response, /event: reply/)
  assert.match(response, /event: done/)
  assert.match(response, /Salom! Maqsadingizga/)
  const refused = await post('/api/v1/ai/assistant/chat', { ...body, threadId: 'foreign-thread' })
  assert.equal(refused.status, 404)
  assert.equal(modelCalls, 1)
})

test('a partial streamed answer never falls through to a second provider', async (t) => {
  const nativeFetch = globalThis.fetch
  const usage = prisma.aiUsageEvent.create
  prisma.aiUsageEvent.create = async ({ data }) => data
  env.OPENAI_API_KEY = 'fake-test-key'; env.HF_ACCESS_TOKEN = 'fake-fallback-key'; env.AI_CHAT_PROVIDER = 'openai'
  let calls = 0
  globalThis.fetch = async () => { calls++; return new Response('data: {"choices":[{"delta":{"content":"partial"}}]}\n\ndata: {"error":{"message":"disconnected"}}\n\n') }
  t.after(() => { globalThis.fetch = nativeFetch; prisma.aiUsageEvent.create = usage; env.OPENAI_API_KEY = ''; env.HF_ACCESS_TOKEN = ''; env.AI_CHAT_PROVIDER = 'auto' })
  const text = []
  await assert.rejects(generateAiText({ userId: 'test-user', purpose: 'assistant_chat', systemPrompt: 'test', userMessage: 'test', maxOutputTokens: 100, onText: (value) => text.push(value) }))
  assert.deepEqual(text, ['partial']); assert.equal(calls, 1)
})

test('learner, memories and chat ownership are read concurrently', async (t) => {
  const original = { user: prisma.user.findUnique, memory: prisma.aiMemory.findMany, thread: prisma.aiConversationThread.findFirst }
  const started = []
  let release
  const gate = new Promise(resolve => { release = resolve })
  prisma.user.findUnique = async () => { started.push('user'); await gate; return { fullName: 'Learner' } }
  prisma.aiMemory.findMany = async () => { started.push('memory'); await gate; return [] }
  prisma.aiConversationThread.findFirst = async ({ where }) => { started.push('thread'); assert.equal(where.userId, 'record-owner'); await gate; return { id: where.id } }
  t.after(() => { prisma.user.findUnique = original.user; prisma.aiMemory.findMany = original.memory; prisma.aiConversationThread.findFirst = original.thread })
  const reading = loadAssistantRecords('record-owner', 'owned-thread')
  assert.deepEqual(started, ['user', 'memory', 'thread'], 'Every independent read begins before any read finishes')
  release()
  assert.equal((await reading).learner.fullName, 'Learner')
})

test('shared voice coaching works without reading attempts and ignores inherited test bindings', async t => {
  const savedEnv = { ...env }
  t.after(() => Object.assign(env, savedEnv))
  Object.assign(env, { OPENAI_API_KEY: 'voice-coaching-fixture', AI_CHAT_PROVIDER: 'openai', AI_CHAT_MODEL: 'voice-coach-fixture' })
  const originals = { user: prisma.user.findUnique, memories: prisma.aiMemory.findMany, usage: prisma.aiUsageEvent.create, rows: prisma.accountLearningData.findMany }
  t.after(() => { prisma.user.findUnique = originals.user; prisma.aiMemory.findMany = originals.memories; prisma.aiUsageEvent.create = originals.usage; prisma.accountLearningData.findMany = originals.rows })
  prisma.user.findUnique = async () => ({ fullName: 'Learner', profile: null, aiPreference: null })
  prisma.aiMemory.findMany = async () => []
  prisma.aiUsageEvent.create = async () => ({})
  let attemptReads = 0
  prisma.accountLearningData.findMany = async () => { attemptReads++; throw new Error('Attempt synchronization unavailable') }
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const body = JSON.parse(options.body)
    const data = JSON.parse(body.messages[1].content)
    assert.equal(data.study, null)
    assert.equal(data.studyPosition, undefined)
    assert.equal(data.writingDraft, null)
    return Response.json({ choices: [{ message: { content: JSON.stringify({ reply: 'The present simple describes habits and facts.', language: 'en', actions: [], memoryUpdates: [] }) } }] })
  })
  for (const inherited of [{}, { studyReference: { skill: 'writing', testId: 'active-writing', mode: 'exam' }, writingDraft: 'Unsubmitted essay.' }]) {
    const { assistantRequestSchema } = await import('../dist/services/assistantPolicy.js')
    const result = await answerAssistant('voice-learner', assistantRequestSchema.parse({ ...inherited, message: 'Explain the present simple.', language: 'en', delivery: 'voice' }))
    assert.equal(result.reply, 'The present simple describes habits and facts.')
    assert.equal(result.meta.model, 'voice-coach-fixture')
  }
  assert.equal(attemptReads, 0)
})

test('voice uses protected SDP negotiation, executes shared coaching and hangs up only its owner’s call', { timeout: 20000 }, async (t) => {
  let testStateReads = 0
  const originalAccountRows = prisma.accountLearningData.findMany
  t.after(() => { prisma.accountLearningData.findMany = originalAccountRows })
  prisma.accountLearningData.findMany = async () => {
    testStateReads++
    return [{ key: 'ielts_test_session_active', value: JSON.stringify({ isTestActive: true, testMode: 'simulation' }) }]
  }
  const inheritedTest = { studyReference: { skill: 'writing', testId: 'unfinished-writing', mode: 'exam' }, writingDraft: 'Unsubmitted test draft.' }
  const fake = express()
  let sessionConfig
  const nativeFetch = globalThis.fetch
  const originals = { user: prisma.user.findUnique, memory: prisma.aiMemory.findMany, usage: prisma.aiUsageEvent.create, transaction: prisma.$transaction, thread: prisma.aiConversationThread.findFirst }
  let releaseReservation
  let reservationEntered = false
  const reservationGate = new Promise(resolve => { releaseReservation = resolve })
  prisma.$transaction = async (operation) => originals.transaction(tx => operation({ ...tx,
    $queryRaw: async (...args) => {
      // Authentication also uses transactions; delay only the voice allowance lock.
      if (args[1] === 'voice:voice-user' && !reservationEntered) {
        reservationEntered = true
        await reservationGate
      }
      return tx.$queryRaw(...args)
    },
  }))
  prisma.user.findUnique = async ({ where }) => ({ id: where.id, role: 'USER', fullName: 'Test Learner', profile: null, aiPreference: null })
  let memoryReads = 0
  let pauseMemory
  let releaseMemory = () => {}
  prisma.aiMemory.findMany = async () => {
    memoryReads++
    assert.equal(reservationEntered, true, 'Records start alongside the pending allowance reservation')
    releaseReservation()
    if (pauseMemory) await pauseMemory
    return []
  }
  prisma.aiConversationThread.findFirst = async ({ where }) => where.id === 'own-thread' && where.userId === 'voice-user' ? { id: where.id } : null
  prisma.aiUsageEvent.create = async ({ data }) => data
  let ended = 0
  fake.post('/v1/realtime/calls/:id/hangup', (_req, res) => { ended++; res.sendStatus(200) })
  const fakeServer = fake.listen(0)
  const fakeBase = `http://127.0.0.1:${fakeServer.address().port}`
  const ws = new WebSocketServer({ server: fakeServer })
  let socket
  const received = []
  ws.on('connection', (connection) => { socket = connection; connection.on('message', (data) => received.push(JSON.parse(String(data)))) })
  env.OPENAI_API_KEY = 'fake-voice-key'; env.OPENAI_API_BASE = `${fakeBase}/v1`
  globalThis.fetch = async (url, options) => {
    if (String(url) === `${fakeBase}/v1/realtime/calls`) {
      assert.equal(options.headers.Authorization, 'Bearer fake-voice-key')
      sessionConfig = JSON.parse(options.body.get('session'))
      return new Response('v=0\r\ns=mock\r\n', { headers: { Location: `${fakeBase}/v1/realtime/calls/call_test` } })
    }
    if (String(url) === `${fakeBase}/v1/chat/completions`) return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ reply: 'Present Simple odat va takroriy harakatlarni ifodalaydi.', language: 'uz', actions: [], memoryUpdates: [] }) } }] }))
    return nativeFetch(url, options)
  }
  const server = app.listen(0)
  const base = `http://127.0.0.1:${server.address().port}`
  const post = (path, body, user = 'voice-user') => nativeFetch(`${base}/api/v1/ai/voice${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${signAccessToken({ sub: user, role: 'USER' })}` }, body: JSON.stringify(body) })
  t.after(() => { releaseReservation(); releaseMemory(); globalThis.fetch = nativeFetch; env.OPENAI_API_KEY = ''; env.OPENAI_API_BASE = 'https://api.openai.com/v1'; prisma.user.findUnique = originals.user; prisma.aiMemory.findMany = originals.memory; prisma.aiUsageEvent.create = originals.usage; prisma.$transaction = originals.transaction; prisma.aiConversationThread.findFirst = originals.thread; ws.clients.forEach((client) => client.terminate()); ws.close(); fakeServer.closeAllConnections(); fakeServer.close(); server.closeAllConnections(); server.close() })
  const response = await post('/connect', { sdp: 'v=0\r\ns=local-offer\r\n', context: { language: 'uz', ...inheritedTest } })
  assert.equal(response.status, 201, response.ok ? undefined : await response.text())
  const call = await response.json()
  assert.match(response.headers.get('server-timing'), /voice_preparation;dur=\d+.*voice_provider;dur=\d+.*voice_control;dur=\d+/)
  for (const value of Object.values(call.timings)) assert.ok(Number.isFinite(value) && value >= 0)
  assert.equal(call.session, undefined); assert.equal(call.client_secret, undefined)
  assert.equal(sessionConfig.audio.input.turn_detection.type, 'semantic_vad')
  assert.equal(sessionConfig.audio.input.turn_detection.eagerness, 'medium', 'Live coaching responds promptly without using the examiner long-pause setting')
  assert.equal(sessionConfig.audio.output.speed, 1.1)
  assert.match(sessionConfig.instructions, /brisk, natural conversational pace/)
  assert.equal(sessionConfig.audio.input.turn_detection.interrupt_response, true)
  assert.ok(sessionConfig.tools.some(tool => tool.name === 'ask_coach'))
  assert.ok(sessionConfig.tools.some(tool => tool.name === 'set_expression'))
  assert.equal((await post('/context', { id: call.id, context: { pathname: '/vocabulary', language: 'uz' } }, 'other-user')).status, 404)
  assert.equal((await post('/context', { id: call.id, context: { pathname: '/vocabulary', language: 'uz' } })).status, 204)
  const afterChange = memoryReads
  assert.equal((await post('/context', { id: call.id, context: { pathname: '/vocabulary', language: 'uz' } })).status, 204)
  assert.equal(memoryReads, afterChange, 'Unchanged context skips database and provider work')
  assert.equal((await post('/context', { id: call.id, context: { pathname: '/vocabulary', language: 'uz', threadId: 'foreign-thread' } })).status, 404)
  assert.equal((await post('/context', { id: call.id, context: { pathname: '/vocabulary', language: 'uz', threadId: 'own-thread', ...inheritedTest } })).status, 204)
  pauseMemory = new Promise(resolve => { releaseMemory = resolve })
  const beforeSlow = memoryReads
  const slowUpdate = post('/context', { id: call.id, context: { pathname: '/reading', language: 'uz' } })
  for (let i = 0; i < 100 && memoryReads === beforeSlow; i++) await new Promise(resolve => setTimeout(resolve, 5))
  assert.equal(memoryReads, beforeSlow + 1)
  // Returning to the current page invalidates the older in-flight change too.
  assert.equal((await post('/context', { id: call.id, context: { pathname: '/vocabulary', language: 'uz' } })).status, 204)
  pauseMemory = null
  releaseMemory()
  assert.equal((await slowUpdate).status, 204)
  for (let i = 0; i < 50 && !received.some((event) => event.type === 'session.update'); i++) await new Promise((resolve) => setTimeout(resolve, 10))
  assert.match(received.find((event) => event.type === 'session.update').session.instructions, /\/vocabulary/)
  assert.equal(received.some(event => event.type === 'session.update' && event.session.instructions.includes('"currentPage":"/reading"')), false, 'A stale lookup cannot replace the latest page')
  socket.send(JSON.stringify({ type: 'response.created', response: { id: 'tool_response' } }))
  socket.send(JSON.stringify({ type: 'response.function_call_arguments.done', name: 'ask_coach', call_id: 'tool_test', arguments: JSON.stringify({ request: 'Explain this grammar.' }) }))
  for (let i = 0; i < 50 && !received.some((event) => event.item?.type === 'function_call_output'); i++) await new Promise((resolve) => setTimeout(resolve, 10))
  const result = received.find((event) => event.item?.type === 'function_call_output')
  assert.equal(JSON.parse(result.item.output).profai_coach_result, true)
  assert.equal(JSON.parse(result.item.output).reply, 'Present Simple odat va takroriy harakatlarni ifodalaydi.', 'Active tests cannot replace an ordinary voice explanation with an exam refusal')
  assert.equal(received.filter((event) => event.type === 'response.create').length, 0, 'Tool output must wait for the active response to finish')
  socket.send(JSON.stringify({ type: 'response.done', response: { id: 'tool_response', status: 'completed' } }))
  for (let i = 0; i < 50 && !received.some((event) => event.type === 'response.create'); i++) await new Promise((resolve) => setTimeout(resolve, 10))
  assert.equal(received.filter((event) => event.type === 'response.create').length, 1, 'Fast tool output must resume speaking after response.done')
  pauseMemory = new Promise(resolve => { releaseMemory = resolve })
  const readsBeforeInterruptedTool = memoryReads
  socket.send(JSON.stringify({ type: 'response.created', response: { id: 'cancelled_tool_response' } }))
  socket.send(JSON.stringify({ type: 'response.function_call_arguments.done', response_id: 'cancelled_tool_response', name: 'ask_coach', call_id: 'cancelled_tool', arguments: JSON.stringify({ request: 'Explain this grammar again.' }) }))
  for (let i = 0; i < 50 && memoryReads === readsBeforeInterruptedTool; i++) await new Promise(resolve => setTimeout(resolve, 5))
  assert.ok(memoryReads > readsBeforeInterruptedTool)
  socket.send(JSON.stringify({ type: 'conversation.item.created', item: { role: 'user', content: [{ type: 'input_text', text: '[Nova control] Stop this reply and wait for my next question.' }] } }))
  socket.send(JSON.stringify({ type: 'response.done', response: { id: 'cancelled_tool_response', status: 'cancelled' } }))
  await new Promise(resolve => setTimeout(resolve, 20))
  pauseMemory = null; releaseMemory()
  await new Promise(resolve => setTimeout(resolve, 70))
  assert.equal(received.some(event => event.item?.call_id === 'cancelled_tool'), false, 'A late coaching result cannot escape after manual stop')
  assert.equal(received.filter(event => event.type === 'response.create').length, 1, 'Cancelled tool work cannot restart the model')
  await post('/end', { id: call.id }, 'other-user'); assert.equal(ended, 0)
  await post('/end', { id: call.id }); assert.equal(ended, 1)
  const exam = await post('/connect', { sdp: 'v=0\r\ns=local-offer\r\n', context: { language: 'en', mode: 'examiner' } })
  assert.equal(exam.status, 201)
  assert.equal(sessionConfig.audio.input.turn_detection.eagerness, 'low', 'Examiner practice still allows thinking pauses')
  assert.equal(sessionConfig.audio.output.speed, 1)
  await post('/end', { id: (await exam.json()).id })
  const previousReservations = new Set(voiceReservations.keys())
  const rejected = await post('/connect', { sdp: 'v=0\r\ns=local-offer\r\n', context: { threadId: 'foreign-thread' } })
  assert.equal(rejected.status, 404)
  const failedReservation = [...voiceReservations.values()].find(row => !previousReservations.has(row.id))
  assert.ok(failedReservation.endedAt, 'A failed parallel ownership check releases its reservation')
  assert.equal(failedReservation.providerCallId, undefined, 'No provider call starts before ownership and allowance pass')
  assert.equal(testStateReads, 0, 'Voice and shared follow-up coaching are independent of active tests')
})
