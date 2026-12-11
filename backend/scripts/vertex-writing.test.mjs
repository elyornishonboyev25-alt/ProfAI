import assert from 'node:assert/strict'
import test from 'node:test'

process.env.NODE_ENV = 'test'
process.env.WRITING_AI_PROVIDER = 'auto'
process.env.ANTHROPIC_API_KEY = ''
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test'
process.env.ACCESS_TOKEN_SECRET = 'vertex-writing-test-access-000'
process.env.REFRESH_TOKEN_SECRET = 'vertex-writing-test-refresh-000'
for (const key of ['GEMINI_API_KEY', 'GEMINI_API_KEY_2', 'GEMINI_API_KEY_3', 'GEMINI_API_KEY_4', 'GEMINI_API_KEY_5', 'OPENAI_API_KEY', 'HF_ACCESS_TOKEN', 'VERTEX_WRITING_PROJECT_ID', 'VERTEX_WRITING_CREDENTIALS_JSON']) process.env[key] = ''

const { GoogleAuth } = await import('google-auth-library')
const { env } = await import('../dist/config/env.js')
const { prisma } = await import('../dist/lib/prisma.js')
const { generateAiText } = await import('../dist/services/aiProvider.service.js')
const { assessWriting } = await import('../dist/services/writingAssessment.service.js')
const { writingRetry } = await import('../dist/services/writingSubmission.service.js')

const essay = 'These student learns English. They practise with their classmates every day because learning another language helps them communicate with people from different countries and gives them access to new opportunities.'
const feedback = { taskAchievement: 'The position is relevant but needs a developed example.', coherenceCohesion: 'The reason follows the position logically.', lexicalResource: 'Vocabulary communicates the ideas with some repetition.', grammaticalRange: 'Plural agreement is inaccurate in the first sentence.' }
const assessment = {
  criterionEvidence: Object.fromEntries(Object.keys(feedback).map(key => [key, { quotes: [essay.slice(0, 28)], nextStep: 'Practise one developed example and check subject-verb agreement.' }])),
  taskAchievement: 6, coherenceCohesion: 7, lexicalResource: 6, grammaticalRange: 5,
  criterionFeedback: feedback, summary: 'A relevant answer; develop your supporting example and check agreement.',
  strengths: ['A clear main idea.'], improvements: ['Add one specific example.'],
  errors: [{ original: 'These student learns', corrected: 'These students learn', explanation: 'Use a plural noun and base verb after these.', category: 'grammar' }],
  correctedVersion: 'The model must not replace the original essay with this text.',
  improvedVersion: 'These students learn English. They practise with classmates daily, as another language helps them communicate internationally and access new opportunities.',
}
const input = { userId: 'student-a', purpose: 'writing_evaluation', systemPrompt: 'Use public IELTS descriptors.', userMessage: essay, maxOutputTokens: 16384 }
function message(text = JSON.stringify(assessment), extra = {}) {
  return { model: 'claude-sonnet-5-5', stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: 'Never display private reasoning.' }, { type: 'text', text }], usage: { input_tokens: 6000, output_tokens: 4000 }, ...extra }
}

function setup(t) {
  const originalChatProvider = env.AI_CHAT_PROVIDER, originalChatModel = env.AI_CHAT_MODEL, originalGeminiModels = env.GEMINI_MODELS
  env.VERTEX_WRITING_PROJECT_ID = 'profai-writing-test'
  env.VERTEX_WRITING_LOCATION = 'global'
  env.VERTEX_WRITING_CREDENTIALS_JSON = ''
  // Other configured providers must not silently take over selected Writing work.
  env.GEMINI_API_KEY = 'fixture-gemini-key'
  env.GEMINI_MODELS = 'gemini-2.5-flash'
  env.AI_CHAT_PROVIDER = 'auto'
  env.AI_CHAT_MODEL = ''
  env.GEMINI_ASSESSMENT_FALLBACK_MODELS = ''
  env.OPENAI_API_KEY = 'fixture-openai-key'
  env.OPENAI_ASSESSMENT_MODEL = 'backup-assessor'
  t.after(() => {
    env.VERTEX_WRITING_PROJECT_ID = ''; env.VERTEX_WRITING_LOCATION = 'global'; env.VERTEX_WRITING_CREDENTIALS_JSON = ''
    env.GEMINI_API_KEY = ''; env.OPENAI_API_KEY = ''; env.OPENAI_ASSESSMENT_MODEL = ''
    env.AI_CHAT_PROVIDER = originalChatProvider; env.AI_CHAT_MODEL = originalChatModel; env.GEMINI_MODELS = originalGeminiModels
  })
  const usage = []
  const originalUsage = prisma.aiUsageEvent.create
  prisma.aiUsageEvent.create = async ({ data }) => { usage.push(data); return data }
  t.after(() => { prisma.aiUsageEvent.create = originalUsage })
  t.mock.method(GoogleAuth.prototype, 'getClient', async function () {
    return { getRequestHeaders: async () => ({ Authorization: 'Bearer fixture-server-token' }) }
  })
  t.mock.method(console, 'warn', () => {})
  return usage
}

for (const taskType of ['task1', 'task2']) {
  test(`${taskType}: one Sonnet response supplies band reasons and grounded inline corrections`, async t => {
    const usage = setup(t)
    let requests = 0
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      requests++
      assert.equal(String(url), 'https://aiplatform.googleapis.com/v1/projects/profai-writing-test/locations/global/publishers/anthropic/models/claude-sonnet-5-5:rawPredict')
      assert.equal(options.headers.Authorization, 'Bearer fixture-server-token')
      const body = JSON.parse(options.body)
      assert.equal(body.anthropic_version, 'vertex-2023-10-16')
      assert.equal(body.stream, false)
      assert.equal(body.temperature, undefined)
      assert.deepEqual(body.thinking, { type: 'adaptive' })
      assert.equal(body.output_config.effort, 'high')
      assert.equal(body.output_config.format.type, 'json_schema')
      const schema = body.output_config.format.schema
      assert.equal(schema.type, 'object')
      assert.equal(schema.additionalProperties, false)
      assert.equal(schema.properties.criterionFeedback, undefined)
      assert.equal(schema.properties.correctedVersion, undefined)
      assert.equal(schema.properties.improvedVersion, undefined)
      assert.equal(body.max_tokens, 8192)
      assert.equal(schema.properties.errors.items.additionalProperties, false)
      assert.equal(schema.properties.grammaticalRange.type, 'number')
      assert.match(body.system, /estimated practice bands/)
      const submitted = JSON.parse(body.messages[0].content[0].text)
      assert.equal(submitted.response, essay)
      assert.equal(submitted.taskType, taskType)
      assert.equal(submitted.visualContext, '2000: 10; 2010: 20')
      return Response.json(message())
    })
    const result = await assessWriting('student-a', { taskType, prompt: 'Explain the supplied task.', response: essay, visualContext: '2000: 10; 2010: 20' })
    assert.equal(requests, 1)
    assert.equal(result.overallBand, 6)
    assert.deepEqual(result.criterionFeedback, feedback)
    assert.equal(result.correctedVersion, essay.replace('These student learns', 'These students learn'))
    assert.deepEqual(result.errors, assessment.errors)
    assert.equal(result.correctedAssessment, undefined)
    assert.equal(result.assessment.provider, 'vertex')
    assert.equal(result.assessment.model, 'claude-sonnet-5-5')
    assert.equal(result.assessment.analysisVersion, 'compact-source-checked-v3')
    assert.equal(usage.length, 1)
    assert.equal(usage[0].inputTokens, 6000)
    assert.equal(usage[0].outputTokens, 4000)
    assert.equal(usage[0].fallbackUsed, false)
    assert.equal('systemPrompt' in usage[0], false)
    assert.equal('userMessage' in usage[0], false)
  })
}

test('chat and Speaking keep their existing Gemini routing when Writing uses Sonnet', async t => {
  setup(t)
  let requests = 0
  t.mock.method(globalThis, 'fetch', async url => {
    requests++
    assert.match(String(url), /^https:\/\/generativelanguage\.googleapis\.com\//)
    return Response.json({ candidates: [{ content: { parts: [{ text: '{"reply":"unchanged"}' }] } }] })
  })
  for (const purpose of ['assistant_chat', 'speaking_evaluation']) {
    assert.equal((await generateAiText({ ...input, purpose })).provider, 'gemini')
  }
  assert.equal(requests, 2)
})

test('Vertex permission failures do not leak provider bodies or grade with a fallback', async t => {
  const usage = setup(t)
  let requests = 0
  t.mock.method(globalThis, 'fetch', async () => {
    requests++
    return Response.json({ error: { message: 'private essay and provider credential' } }, { status: 403 })
  })
  await assert.rejects(generateAiText(input), error => {
    assert.equal(error.code, 'VERTEX_WRITING_403')
    assert.doesNotMatch(error.message, /private essay|credential/)
    assert.equal(writingRetry(error, 1).status, 'WAITING_CONFIGURATION')
    return true
  })
  assert.equal(requests, 1)
  assert.equal(usage[0].status, 'FAILED')
  assert.equal(usage[0].provider, 'vertex')
})

test('quota Retry-After is honored by the durable Writing worker', async t => {
  setup(t)
  t.mock.method(globalThis, 'fetch', async () => Response.json({}, { status: 429, headers: { 'retry-after': '90' } }))
  await assert.rejects(generateAiText(input), error => {
    assert.equal(error.code, 'VERTEX_WRITING_429')
    assert.equal(error.retryAfterMs, 90_000)
    assert.ok(writingRetry(error, 1).delayMs >= 90_000)
    return true
  })
})

for (const stop_reason of ['max_tokens', 'refusal']) {
  test(`a ${stop_reason} response cannot become an assessment`, async t => {
    setup(t)
    t.mock.method(globalThis, 'fetch', async () => Response.json(message(undefined, { stop_reason })))
    await assert.rejects(assessWriting('student-a', { taskType: 'task2', prompt: 'Discuss learning.', response: essay }), { code: stop_reason === 'refusal' ? 'VERTEX_WRITING_REFUSED' : 'VERTEX_WRITING_INCOMPLETE' })
  })
}

test('malformed feedback is rejected after one response and never becomes a fabricated score', async t => {
  setup(t)
  let requests = 0
  t.mock.method(globalThis, 'fetch', async () => { requests++; return Response.json(message('{}')) })
  await assert.rejects(assessWriting('student-a', { taskType: 'task2', prompt: 'Discuss learning.', response: essay }), { code: 'WRITING_RESULT_INCOMPLETE' })
  assert.equal(requests, 1)
})

test('missing ADC and invalid hosting credentials produce safe configuration errors', async t => {
  setup(t)
  t.mock.method(globalThis, 'fetch', async () => assert.fail('No inference request without authentication'))
  t.mock.method(GoogleAuth.prototype, 'getClient', async () => { throw new Error('private local credential path') })
  await assert.rejects(generateAiText(input), { code: 'VERTEX_WRITING_AUTH' })
  env.VERTEX_WRITING_CREDENTIALS_JSON = '{invalid secret'
  await assert.rejects(generateAiText(input), { code: 'VERTEX_WRITING_AUTH' })
})

test('cancellation prevents paid inference and regional endpoints stay on Google hosts', async t => {
  setup(t)
  let requests = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    requests++
    assert.equal(String(url), 'https://aiplatform.eu.rep.googleapis.com/v1/projects/profai-writing-test/locations/eu/publishers/anthropic/models/claude-sonnet-5-5:rawPredict')
    return Response.json(message())
  })
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(generateAiText({ ...input, signal: controller.signal }), { name: 'AbortError' })
  assert.equal(requests, 0)
  env.VERTEX_WRITING_LOCATION = 'eu'
  assert.equal((await generateAiText(input)).model, 'claude-sonnet-5-5')
  assert.equal(requests, 1)
})

test('cancellation also interrupts an outstanding credential lookup', async t => {
  setup(t)
  const controller = new AbortController()
  let authenticating
  const started = new Promise(resolve => { authenticating = resolve })
  t.mock.method(GoogleAuth.prototype, 'getClient', () => { authenticating(); return new Promise(() => {}) })
  t.mock.method(globalThis, 'fetch', async () => assert.fail('Cancelled authentication must not reach inference'))
  const operation = generateAiText({ ...input, signal: controller.signal })
  const rejected = assert.rejects(operation, { name: 'AbortError' })
  await started
  controller.abort()
  await rejected
})
