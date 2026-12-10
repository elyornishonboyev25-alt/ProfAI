import assert from 'node:assert/strict'
import test from 'node:test'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'postgresql://fixture:fixture@127.0.0.1:1/speaking_model_fixture'
process.env.ACCESS_TOKEN_SECRET = 'speaking-model-access-secret-only'
process.env.REFRESH_TOKEN_SECRET = 'speaking-model-refresh-secret-only'
for (const name of ['GEMINI_API_KEY', 'GEMINI_API_KEY_2', 'GEMINI_API_KEY_3', 'GEMINI_API_KEY_4', 'GEMINI_API_KEY_5', 'OPENAI_API_KEY', 'HF_ACCESS_TOKEN', 'GEMINI_SPEAKING_ASSESSMENT_MODEL', 'GEMINI_SPEAKING_ASSESSMENT_FALLBACK_MODELS']) process.env[name] = ''
const { env } = await import('../dist/config/env.js')
const { prisma } = await import('../dist/lib/prisma.js')
const { generateAiText } = await import('../dist/services/aiProvider.service.js')
const { speakingAssessmentResponseSchema, speakingRewriteResponseSchema, validateAudioAssessment } = await import('../dist/services/speakingAssessment.service.js')

const audio = [{ mimeType: 'audio/webm', data: Buffer.from('original recording').toString('base64') }]
const input = { userId: 'fixture', purpose: 'speaking_evaluation', systemPrompt: 'Evaluate original performance.', userMessage: 'Original candidate answers', maxOutputTokens: 1024, audio }
const success = () => Response.json({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] })

function configure(t, suffix) {
  const saved = { ...env }, originalUsage = prisma.aiUsageEvent.create
  Object.assign(env, { GEMINI_API_KEY: `model-${suffix}`, GEMINI_API_KEY_2: '', GEMINI_API_KEY_3: '', GEMINI_API_KEY_4: '', GEMINI_API_KEY_5: '', GEMINI_SPEAKING_ASSESSMENT_MODEL: 'gemini-3-flash-preview', GEMINI_SPEAKING_ASSESSMENT_FALLBACK_MODELS: 'gemini-2.5-flash', GEMINI_ASSESSMENT_MODEL: 'gemini-3.1-pro-preview', GEMINI_ASSESSMENT_FALLBACK_MODELS: '', GEMINI_MODELS: 'gemini-chat-fixture' })
  prisma.aiUsageEvent.create = async () => ({})
  t.after(() => { Object.assign(env, saved); prisma.aiUsageEvent.create = originalUsage })
}

test('explicit free-tier Speaking selection preserves audio, deliberate assessment and model provenance', async t => {
  configure(t, 'primary')
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(String(url), /gemini-3-flash-preview:generateContent/)
    const body = JSON.parse(options.body)
    assert.deepEqual(body.contents[0].parts.slice(1), audio.map(inlineData => ({ inlineData })))
    assert.deepEqual(body.generationConfig.thinkingConfig, { thinkingLevel: 'high' })
    return success()
  })
  assert.equal((await generateAiText(input)).model, 'gemini-3-flash-preview')
})

test('a quota failure uses only the explicitly configured audio-capable reserve model', async t => {
  configure(t, 'fallback')
  const models = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    models.push(String(url).match(/models\/(.+):generateContent/)[1])
    assert.deepEqual(JSON.parse(options.body).contents[0].parts.slice(1), audio.map(inlineData => ({ inlineData })))
    return models.length === 1 ? Response.json({ error: { message: 'quota exceeded, limit: 0' } }, { status: 429 }) : success()
  })
  assert.equal((await generateAiText(input)).model, 'gemini-2.5-flash')
  assert.deepEqual(models, ['gemini-3-flash-preview', 'gemini-2.5-flash'])
})

test('Speaking model configuration cannot reroute Writing, chat or examiner questions', async t => {
  configure(t, 'isolated')
  const models = []
  t.mock.method(globalThis, 'fetch', async url => { models.push(String(url).match(/models\/(.+):generateContent/)[1]); return success() })
  for (const purpose of ['writing_evaluation', 'assistant_chat', 'speaking_examiner']) await generateAiText({ ...input, purpose, audio: undefined })
  assert.deepEqual(models, ['gemini-3.1-pro-preview', 'gemini-chat-fixture', 'gemini-chat-fixture'])
})

test('unconfigured Speaking retains the original Pro assessment policy', async t => {
  configure(t, 'unset')
  env.GEMINI_SPEAKING_ASSESSMENT_MODEL = ''
  t.mock.method(globalThis, 'fetch', async url => { assert.match(String(url), /gemini-3\.1-pro-preview:generateContent/); return success() })
  assert.equal((await generateAiText(input)).model, 'gemini-3.1-pro-preview')
})

test('all free-tier assessment failures remain unassessed instead of becoming a text or offline band', async t => {
  configure(t, 'failed')
  let requests = 0
  t.mock.method(globalThis, 'fetch', async () => { requests++; return Response.json({ error: { message: 'quota exceeded, limit: 0' } }, { status: 429 }) })
  await assert.rejects(generateAiText(input), { code: 'GEMINI_QUOTA_UNAVAILABLE' })
  assert.equal(requests, 2)
})

test('Speaking schema requires numeric target bands, all answer feedback and original audio evidence', () => {
  const schema = speakingAssessmentResponseSchema(3, true)
  assert.equal(schema.properties.improvementPriorities.items.properties.target.type, 'NUMBER')
  assert.equal(schema.properties.improvementPriorities.items.properties.target.maximum, 9)
  assert.equal(schema.properties.answerFeedback.minItems, 3)
  assert.equal(schema.properties.evidence.items.properties.answerIndex.maximum, 2)
  assert.ok(schema.properties.evidence.items.properties.criterion.enum.includes('pronunciation'))
  const transcript = speakingAssessmentResponseSchema(1, false)
  assert.equal(transcript.properties.pronunciationBand.maximum, 0)
  assert.equal(transcript.properties.pronunciationTargets.maxItems, 0)
  assert.ok(!transcript.properties.evidence.items.properties.criterion.enum.includes('pronunciation'))
  const rewrite = speakingRewriteResponseSchema(4, 3)
  assert.deepEqual(rewrite.required, ['improvedAnswers'])
  assert.equal(rewrite.properties.improvedAnswers.minItems, 3)
  assert.equal(rewrite.properties.improvedAnswers.items.properties.answerIndex.maximum, 3)
  assert.throws(() => validateAudioAssessment(JSON.stringify({ fluencyBand: 7, lexicalBand: 7, grammarBand: 7, pronunciationBand: 7, summary: 'Fixture', strengths: [], weaknesses: [], improvementPriorities: [{ area: 'Vocabulary', target: 'Learn idioms', action: 'Practise.' }], evidence: [] }), [{ role: 'candidate', text: 'Actual answer.' }], [0]), 'A malformed target cannot be turned into an invented band')
})
