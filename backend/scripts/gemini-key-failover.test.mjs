import assert from 'node:assert/strict'
import test from 'node:test'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test'
process.env.ACCESS_TOKEN_SECRET = 'key-pool-test-access-secret-000'
process.env.REFRESH_TOKEN_SECRET = 'key-pool-test-refresh-secret-000'
for (const name of ['GEMINI_API_KEY', 'GEMINI_API_KEY_2', 'GEMINI_API_KEY_3', 'GEMINI_API_KEY_4', 'GEMINI_API_KEY_5', 'OPENAI_API_KEY', 'HF_ACCESS_TOKEN']) process.env[name] = ''
const { env } = await import('../dist/config/env.js')
const { GeminiKeyPool, configuredGeminiKeys, readGeminiFailure } = await import('../dist/services/geminiKeyPool.js')
const { generateExaminerAudio, transcribeSpeakingAudio } = await import('../dist/services/speakingAudio.service.js')
const { generateAiText } = await import('../dist/services/aiProvider.service.js')
const { prisma } = await import('../dist/lib/prisma.js')

test('primary stays first; cooldowns isolate models and expire without rotating healthy keys', () => {
  let now = 1000
  const pool = new GeminiKeyPool(() => now)
  const keys = ['primary', 'reserve-2', 'reserve-3']
  assert.deepEqual(pool.available('tts', keys), keys)
  pool.failed('primary', 'tts', { status: 429, retryAfterMs: 2000 })
  assert.deepEqual(pool.available('tts', keys), keys.slice(1))
  assert.deepEqual(pool.available('transcription', keys), keys)
  pool.failed('reserve-2', 'tts', { status: 429, retryAfterMs: 0 })
  assert.deepEqual(pool.available('tts', keys), ['reserve-3'])
  now += 2001
  assert.deepEqual(pool.available('tts', keys), ['primary', 'reserve-3'])
  pool.failed('primary', 'tts', { status: 401, retryAfterMs: 0 })
  assert.deepEqual(pool.available('transcription', keys), keys.slice(1), 'Invalid credentials are skipped for every model')
  now += 3_600_001
  assert.deepEqual(pool.available('tts', keys), keys)
})

test('provider retry hints and zero quota are parsed without exposing response content', async () => {
  const failure = await readGeminiFailure(Response.json({ error: {
    message: 'Sensitive request; limit: 0', details: [{ retryDelay: '2.5s' }],
  } }, { status: 429, headers: { 'retry-after': '5' } }))
  assert.deepEqual(failure, { status: 429, retryAfterMs: 5000, zeroQuota: true })
  const pool = new GeminiKeyPool(() => 1000)
  pool.failed('zero', 'tts', failure)
  assert.equal(pool.retryAfter('tts', 'zero'), 3_600_000)
})

test('Speaking fails over across three keys and skips exhausted keys on later questions', async t => {
  const saved = { ...env }
  t.after(() => Object.assign(env, saved))
  Object.assign(env, { GEMINI_API_KEY: 'tts-primary, tts-primary', GEMINI_API_KEY_2: 'tts-second', GEMINI_API_KEY_3: 'tts-third', GEMINI_TTS_MODEL: 'test-tts' })
  assert.deepEqual(configuredGeminiKeys(), ['tts-primary', 'tts-second', 'tts-third'])
  const attempts = []
  let secondExhausted = false
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(String(url), /test-tts:generateContent/)
    const key = options.headers['x-goog-api-key']
    attempts.push(key)
    const body = JSON.parse(options.body)
    assert.equal(body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Charon')
    if (key === 'tts-primary' || (key === 'tts-second' && secondExhausted)) return Response.json({ error: { message: 'quota exceeded' } }, { status: 429 })
    return Response.json({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: Buffer.from('voice').toString('base64') } }] } }] })
  })
  assert.ok(await generateExaminerAudio('Question one?', 'cedar'))
  assert.deepEqual(attempts, ['tts-primary', 'tts-second'])
  assert.ok(await generateExaminerAudio('Question two?', 'cedar'))
  assert.deepEqual(attempts, ['tts-primary', 'tts-second', 'tts-second'], 'Healthy reserve remains in use')
  secondExhausted = true
  assert.ok(await generateExaminerAudio('Question three?', 'cedar'))
  assert.deepEqual(attempts.slice(-2), ['tts-second', 'tts-third'])
  assert.ok(await generateExaminerAudio('Question four?', 'cedar'))
  assert.equal(attempts.at(-1), 'tts-third')
})

test('transcription and examiner generation share cooldowns for the same model', async t => {
  const saved = { ...env }
  t.after(() => Object.assign(env, saved))
  Object.assign(env, { GEMINI_API_KEY: 'shared-primary', GEMINI_API_KEY_2: 'shared-reserve', GEMINI_MODELS: 'test-shared-model' })
  const originalUsage = prisma.aiUsageEvent.create
  prisma.aiUsageEvent.create = async () => ({})
  t.after(() => { prisma.aiUsageEvent.create = originalUsage })
  const attempts = []
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const key = options.headers['x-goog-api-key']
    attempts.push(key)
    if (key === 'shared-primary') return Response.json({ error: {} }, { status: 429 })
    return Response.json({ candidates: [{ content: { parts: [{ text: '{"text":"My answer"}' }] } }] })
  })
  assert.equal(await transcribeSpeakingAudio(Buffer.from('recording').toString('base64'), 'audio/webm'), 'My answer')
  const input = { userId: 'fixture', purpose: 'speaking_examiner', systemPrompt: 'Ask one question.', userMessage: 'Next?', maxOutputTokens: 128 }
  assert.equal((await generateAiText(input)).provider, 'gemini')
  assert.deepEqual(attempts, ['shared-primary', 'shared-reserve', 'shared-reserve'])
})

test('all exhausted keys stop cleanly and do not keep spending requests', async t => {
  const saved = { ...env }
  t.after(() => Object.assign(env, saved))
  Object.assign(env, { GEMINI_API_KEY: 'empty-primary', GEMINI_API_KEY_2: 'empty-second', GEMINI_API_KEY_3: 'empty-third', GEMINI_TTS_MODEL: 'test-unavailable-tts' })
  let attempts = 0
  t.mock.method(globalThis, 'fetch', async () => { attempts++; return Response.json({ error: {} }, { status: 429 }) })
  assert.equal(await generateExaminerAudio('Question?', 'marin'), null)
  assert.equal(attempts, 6, 'Each of three keys is tried once for each of two models')
  assert.equal(await generateExaminerAudio('Another question?', 'marin'), null)
  assert.equal(attempts, 6, 'Cooldown prevents retry storms when every reserve is exhausted')
})

test('a healthy primary handles repeated prompts without using reserves', async t => {
  const saved = { ...env }
  t.after(() => Object.assign(env, saved))
  Object.assign(env, { GEMINI_API_KEY: 'healthy-primary', GEMINI_API_KEY_2: 'healthy-reserve', GEMINI_TTS_MODEL: 'test-healthy-tts' })
  const attempts = []
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    attempts.push(options.headers['x-goog-api-key'])
    return Response.json({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: Buffer.from('voice').toString('base64') } }] } }] })
  })
  for (let turn = 0; turn < 3; turn++) assert.ok(await generateExaminerAudio(`Question ${turn}?`, 'marin'))
  assert.deepEqual(attempts, ['healthy-primary', 'healthy-primary', 'healthy-primary'])
})

test('assessment reserves receive every original recording without changing the assessor', async t => {
  const saved = { ...env }
  const originalUsage = prisma.aiUsageEvent.create
  t.after(() => { Object.assign(env, saved); prisma.aiUsageEvent.create = originalUsage })
  Object.assign(env, { GEMINI_API_KEY: 'assessment-primary', GEMINI_API_KEY_2: 'assessment-reserve' })
  prisma.aiUsageEvent.create = async () => ({})
  const attempts = []
  const audio = [{ mimeType: 'audio/webm', data: Buffer.from('original recording').toString('base64') }]
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.ok(String(url).includes(env.GEMINI_ASSESSMENT_MODEL))
    attempts.push(options.headers['x-goog-api-key'])
    assert.deepEqual(JSON.parse(options.body).contents[0].parts.slice(1), audio.map(inlineData => ({ inlineData })))
    if (attempts.length === 1) return Response.json({ error: {} }, { status: 429 })
    return Response.json({ candidates: [{ content: { parts: [{ text: '{"assessment":"original performance"}' }] } }] })
  })
  const input = { userId: 'fixture', purpose: 'speaking_evaluation', systemPrompt: 'Assess original recordings.', userMessage: 'Original transcript', maxOutputTokens: 128, audio }
  assert.equal((await generateAiText(input)).provider, 'gemini')
  assert.deepEqual(attempts, ['assessment-primary', 'assessment-reserve'])
  const cancelled = new AbortController()
  cancelled.abort()
  await assert.rejects(generateAiText({ ...input, signal: cancelled.signal }), { name: 'AbortError' })
  assert.equal(attempts.length, 2, 'Cancelled tests never consume another reserve')
})
