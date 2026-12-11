import { env } from '../config/env.js'
import { prisma } from '../lib/prisma.js'
import { readEventStream } from '../utils/eventStream.js'
import { setTimeout as delay } from 'node:timers/promises'
import { configuredGeminiKeys, geminiKeyPool, readGeminiFailure } from './geminiKeyPool.js'
import { requestVertexWriting } from './vertexWritingProvider.js'
import { requestAnthropicWriting } from './anthropicWritingProvider.js'
import { ClaudeWritingError } from './claudeWritingProtocol.js'

export type AiProviderName = 'gemini' | 'openai' | 'hf' | 'vertex' | 'anthropic'

export type AiGenerationPurpose =
  | 'assistant_chat'
  | 'writing_evaluation'
  | 'word_explanation'
  | 'speaking_examiner'
  | 'speaking_evaluation'
  | 'speaking_response_analysis'
  | 'weekly_plan'
  | 'coach_report'
  | 'center_performance_analysis'
  | 'legacy_ai_chat'

export type AiGenerationResult = {
  text: string
  provider: AiProviderName
  model: string
  inputTokens: number | null
  outputTokens: number | null
  fallbackUsed: boolean
}

type ProviderResult = Omit<AiGenerationResult, 'provider' | 'fallbackUsed'>

export type GenerateAiTextInput = {
  /** Internal Speaking coaching hint; scored assessments retain high reasoning. */
  speakingTask?: 'assessment' | 'rewrite'
  userId: string
  onModelRequest?: () => void
  purpose: AiGenerationPurpose
  systemPrompt: string
  userMessage: string
  maxOutputTokens: number
  images?: string[]
  jsonMode?: boolean
  geminiResponseSchema?: Record<string, unknown>
  signal?: AbortSignal
  onText?: (text: string) => void
  audio?: Array<{ mimeType: string; data: string }>
}

type ProviderAvailability = {
  gemini: boolean
  openai: boolean
  hf: boolean
  hasImages?: boolean
}

class ProviderRequestError extends Error {
  code: string

  constructor(code: string, message: string, public retryAfterMs = 0) {
    super(message)
    this.name = 'ProviderRequestError'
    this.code = code
  }
}

export class AiGenerationError extends Error {
  statusCode: number
  code: string

  constructor(statusCode: number, code: string, message: string, public retryAfterMs = 0) {
    super(message)
    this.name = 'AiGenerationError'
    this.statusCode = statusCode
    this.code = code
  }
}

function splitConfiguredValues(values: string[]) {
  return [...new Set(values.flatMap((value) => value.split(',')).map((value) => value.trim()).filter(Boolean))]
}

function getGeminiKeys() {
  return configuredGeminiKeys()
}

function getGeminiModels(purpose: AiGenerationPurpose) {
  if (purpose === 'speaking_evaluation' && env.GEMINI_SPEAKING_ASSESSMENT_MODEL) {
    return splitConfiguredValues([env.GEMINI_SPEAKING_ASSESSMENT_MODEL, env.GEMINI_SPEAKING_ASSESSMENT_FALLBACK_MODELS])
  }
  if (['speaking_examiner', 'speaking_response_analysis'].includes(purpose) && env.GEMINI_SPEAKING_MODELS) {
    return splitConfiguredValues([env.GEMINI_SPEAKING_MODELS])
  }
  if (isAssessmentPurpose(purpose)) return splitConfiguredValues([env.GEMINI_ASSESSMENT_MODEL, env.GEMINI_ASSESSMENT_FALLBACK_MODELS])
  return splitConfiguredValues([env.GEMINI_MODELS])
}

// Keep only allowlisted diagnostics. Provider bodies may contain request data;
// never return them to clients or write them to logs.
export async function geminiFailure(response: Response) {
  const { retryAfterMs, zeroQuota } = await readGeminiFailure(response)
  return new ProviderRequestError(zeroQuota ? 'GEMINI_QUOTA_UNAVAILABLE' : `GEMINI_${response.status}`,
    zeroQuota ? 'The configured Gemini project has no assessment quota.' : 'Gemini rejected the request.', retryAfterMs)
}

export function isAssessmentPurpose(purpose: AiGenerationPurpose) {
  return purpose === 'writing_evaluation' || purpose === 'speaking_evaluation'
}

export function selectedWritingProvider(): 'anthropic' | 'vertex' | undefined {
  if (env.WRITING_AI_PROVIDER !== 'auto') return env.WRITING_AI_PROVIDER
  if (env.ANTHROPIC_API_KEY) return 'anthropic'
  if (env.VERTEX_WRITING_PROJECT_ID) return 'vertex'
}

export function assessmentThinkingConfig(model: string, purpose: AiGenerationPurpose, speakingTask?: GenerateAiTextInput['speakingTask']) {
  if (!isAssessmentPurpose(purpose)) return {}
  if (/^gemini-[34](?:\.|-)/.test(model)) return { thinkingConfig: { thinkingLevel: purpose === 'speaking_evaluation' && speakingTask === 'rewrite' ? 'low' : 'high' } }
  if (/^gemini-2\.5-pro(?:-|$)/.test(model)) return { thinkingConfig: { thinkingBudget: 8192 } }
  return {}
}

export function buildAiProviderOrder(availability: ProviderAvailability): AiProviderName[] {
  const order: AiProviderName[] = []
  if (availability.gemini) order.push('gemini')
  if (availability.openai) order.push('openai')
  // The configured Hugging Face chat endpoint is text-only. Do not silently
  // discard student screenshots when a multimodal provider is unavailable.
  if (availability.hf && !availability.hasImages) order.push('hf')
  return order
}

function parseDataUrl(dataUrl: string) {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
  if (!match) throw new ProviderRequestError('INVALID_IMAGE', 'Unsupported image payload.')
  return { mimeType: match[1], data: match[2] }
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = env.AI_PROVIDER_TIMEOUT_MS) {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: init.signal ? AbortSignal.any([init.signal, controller.signal]) : controller.signal })
  } catch (error) {
    if (init.signal?.aborted) throw error
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ProviderRequestError('PROVIDER_TIMEOUT', 'AI provider timed out.')
    }
    throw new ProviderRequestError('PROVIDER_NETWORK', 'AI provider network request failed.')
  } finally {
    clearTimeout(timeoutId)
  }
}

async function requestGemini(input: GenerateAiTextInput): Promise<ProviderResult> {
  const keys = getGeminiKeys()
  const models = input.purpose === 'assistant_chat' && env.AI_CHAT_MODEL && (env.AI_CHAT_PROVIDER === 'gemini' || env.AI_CHAT_PROVIDER === 'auto')
    ? [env.AI_CHAT_MODEL] : getGeminiModels(input.purpose)
  let lastError = new ProviderRequestError('GEMINI_UNAVAILABLE', 'Gemini is unavailable.')

  for (const model of models) {
    const readyKeys = geminiKeyPool.available(model, keys)
    if (!readyKeys.length && keys.length) {
      const next = keys.map(key => geminiKeyPool.failure(model, key)).filter(value => value !== undefined).sort((a, b) => a.retryAfterMs - b.retryAfterMs)[0]
      if (next) lastError = new ProviderRequestError(next.zeroQuota ? 'GEMINI_QUOTA_UNAVAILABLE' : `GEMINI_${next.status}`, 'Gemini capacity is cooling down.', next.retryAfterMs)
    }
    for (const [keyIndex, key] of readyKeys.entries()) {
      if (geminiKeyPool.retryAfter(model, key)) continue
      const imageParts = (input.images ?? []).map((image) => {
        const parsed = parseDataUrl(image)
        return { inlineData: parsed }
      })
      // Application metadata (e.g. a Speaking answerIndex) is not a Blob field.
      // Explicitly serialize the provider contract even when callers pass richer objects.
      const audioParts = (input.audio ?? []).map(({ mimeType, data }) => ({ inlineData: { mimeType, data } }))
      const operation = input.onText ? 'streamGenerateContent?alt=sse' : 'generateContent'
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${operation}`

      let response: Response
      let schema = input.geminiResponseSchema
      const request = (responseSchema?: Record<string, unknown>) => { input.onModelRequest?.(); return fetchWithTimeout(url, {
          signal: input.signal,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': key,
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: input.userMessage }, ...imageParts, ...audioParts] }],
            systemInstruction: { parts: [{ text: input.systemPrompt }] },
            generationConfig: {
              temperature: 0.45,
              maxOutputTokens: input.maxOutputTokens,
              // Scoring receives deliberate reasoning; conversational Speaking
              // tasks need prompt responses and do not change chat's settings.
              ...(['speaking_examiner', 'speaking_response_analysis'].includes(input.purpose) && /^gemini-[34](?:\.|-)/.test(model)
                ? { thinkingConfig: { thinkingLevel: 'low' } }
                : assessmentThinkingConfig(model, input.purpose, input.speakingTask)),
              ...(input.jsonMode === false ? {} : { responseMimeType: 'application/json' }),
              ...(responseSchema ? { responseSchema } : {}),
            },
          }),
        }, isAssessmentPurpose(input.purpose) ? Math.max(env.AI_PROVIDER_TIMEOUT_MS, input.purpose === 'speaking_evaluation' ? 90_000 : 65_000) : env.AI_PROVIDER_TIMEOUT_MS) }
      try {
        response = await request(schema)
        if (response.status === 400 && schema) {
          console.warn('Gemini rejected the structured response request', { model })
          await response.body?.cancel().catch(() => {})
          schema = undefined
          response = await request(schema)
        }
        if (!response.ok) {
          const status = response.status
          lastError = await geminiFailure(response)
          geminiKeyPool.failed(key, model, { status, retryAfterMs: lastError.retryAfterMs, zeroQuota: lastError.code === 'GEMINI_QUOTA_UNAVAILABLE' })
          // A reserve key can answer immediately. Do not spend the user's
          // deadline waiting for an exhausted primary credential to recover.
          if (keyIndex < readyKeys.length - 1) continue
          // Configuration and zero quota require an operator action. Retry only
          // short transient overloads, honoring the provider's waiting period.
          if (!['GEMINI_503', 'GEMINI_502', 'GEMINI_500'].includes(lastError.code) || lastError.retryAfterMs > 3000) continue
          await delay(Math.max(1000, lastError.retryAfterMs) + Math.random() * 250, undefined, { signal: input.signal })
          response = await request(schema)
          if (!response.ok) {
            const retryStatus = response.status
            lastError = await geminiFailure(response)
            geminiKeyPool.failed(key, model, { status: retryStatus, retryAfterMs: lastError.retryAfterMs, zeroQuota: lastError.code === 'GEMINI_QUOTA_UNAVAILABLE' })
            continue
          }
        }
      } catch (error) {
        if (input.signal?.aborted) throw error
        lastError = error instanceof ProviderRequestError ? error : new ProviderRequestError('GEMINI_NETWORK', 'Gemini request failed.')
        continue
      }

      if (input.onText && response.body) {
        let text = ''
        let inputTokens: number | null = null
        let outputTokens: number | null = null
        for await (const data of readEventStream(response.body)) {
          const payload = JSON.parse(data)
          if (payload.error) throw new ProviderRequestError('GEMINI_STREAM', 'AI response was interrupted.')
          const delta = (payload.candidates?.[0]?.content?.parts ?? [])
            .filter((part: { text?: string; thought?: boolean }) => typeof part.text === 'string' && !part.thought)
            .map((part: { text: string }) => part.text).join('')
          text += delta
          if (delta) input.onText(text)
          inputTokens = payload.usageMetadata?.promptTokenCount ?? inputTokens
          outputTokens = payload.usageMetadata?.candidatesTokenCount ?? outputTokens
        }
        if (!text.trim()) throw new ProviderRequestError('GEMINI_EMPTY', 'Gemini returned an empty response.')
        return { text: text.trim(), model, inputTokens, outputTokens }
      }

      const payload = (await response.json().catch(() => null)) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number }
      } | null
      const text = payload?.candidates?.[0]?.content?.parts
        ?.filter((part) => typeof part.text === 'string' && !part.thought)
        .map((part) => part.text)
        .join('')
        .trim()

      if (!text) {
        lastError = new ProviderRequestError('GEMINI_EMPTY', 'Gemini returned an empty response.')
        continue
      }

      return {
        text,
        model,
        inputTokens: payload?.usageMetadata?.promptTokenCount ?? null,
        outputTokens: payload?.usageMetadata?.candidatesTokenCount ?? null,
      }
    }
  }

  throw lastError
}

function parseOpenAiCompatiblePayload(payload: unknown) {
  const parsed = payload as {
    choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>
    usage?: { prompt_tokens?: number; completion_tokens?: number }
  }
  const content = parsed.choices?.[0]?.message?.content
  const text = typeof content === 'string'
    ? content
    : Array.isArray(content)
      ? content.map((item) => item.text ?? '').join('\n')
      : ''
  return {
    text: text.trim(),
    inputTokens: parsed.usage?.prompt_tokens ?? null,
    outputTokens: parsed.usage?.completion_tokens ?? null,
  }
}

async function requestOpenAi(input: GenerateAiTextInput): Promise<ProviderResult> {
  const model = isAssessmentPurpose(input.purpose) && env.OPENAI_ASSESSMENT_MODEL ? env.OPENAI_ASSESSMENT_MODEL : input.purpose === 'assistant_chat' && env.AI_CHAT_MODEL && env.AI_CHAT_PROVIDER === 'openai'
    ? env.AI_CHAT_MODEL : env.OPENAI_MODEL
  const userContent = input.images?.length
    ? [
        { type: 'text', text: input.userMessage },
        ...input.images.map((image) => ({ type: 'image_url', image_url: { url: image } })),
      ]
    : input.userMessage
  input.onModelRequest?.()
  const response = await fetchWithTimeout(`${env.OPENAI_API_BASE.replace(/\/$/, '')}/chat/completions`, {
    signal: input.signal,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      ...(/^(?:gpt-5|gpt-6|o[1-9])/.test(model) ? { max_completion_tokens: input.maxOutputTokens } : { temperature: 0.45, max_tokens: input.maxOutputTokens }),
      ...(input.onText ? { stream: true, stream_options: { include_usage: true } } : {}),
      ...(input.jsonMode === false ? {} : { response_format: { type: 'json_object' } }),
      messages: [
        { role: 'system', content: input.systemPrompt },
        { role: 'user', content: userContent },
      ],
    }),
  })

  if (!response.ok) {
    throw new ProviderRequestError(`OPENAI_${response.status}`, 'OpenAI rejected the request.')
  }
  if (input.onText && response.body) {
    let text = ''
    let inputTokens: number | null = null
    let outputTokens: number | null = null
    for await (const data of readEventStream(response.body)) {
      if (data === '[DONE]') break
      const payload = JSON.parse(data)
      if (payload.error) throw new ProviderRequestError('OPENAI_STREAM', 'AI response was interrupted.')
      const delta = payload.choices?.[0]?.delta?.content
      if (typeof delta === 'string') { text += delta; input.onText(text) }
      inputTokens = payload.usage?.prompt_tokens ?? inputTokens
      outputTokens = payload.usage?.completion_tokens ?? outputTokens
    }
    if (!text.trim()) throw new ProviderRequestError('OPENAI_EMPTY', 'OpenAI returned an empty response.')
    return { text: text.trim(), model, inputTokens, outputTokens }
  }
  const parsed = parseOpenAiCompatiblePayload(await response.json().catch(() => null))
  if (!parsed.text) throw new ProviderRequestError('OPENAI_EMPTY', 'OpenAI returned an empty response.')
  return { ...parsed, model }
}

async function requestHuggingFace(input: GenerateAiTextInput): Promise<ProviderResult> {
  const model = isAssessmentPurpose(input.purpose) && env.HF_ASSESSMENT_MODEL ? env.HF_ASSESSMENT_MODEL : env.HF_MODEL
  input.onModelRequest?.()
  const response = await fetchWithTimeout(`${env.HF_API_BASE.replace(/\/$/, '')}/chat/completions`, {
    signal: input.signal,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.HF_ACCESS_TOKEN}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.35,
      max_tokens: input.maxOutputTokens,
      messages: [
        { role: 'system', content: input.systemPrompt },
        { role: 'user', content: input.userMessage },
      ],
    }),
  })

  if (!response.ok) {
    throw new ProviderRequestError(`HF_${response.status}`, 'Hugging Face rejected the request.')
  }
  const parsed = parseOpenAiCompatiblePayload(await response.json().catch(() => null))
  if (!parsed.text) throw new ProviderRequestError('HF_EMPTY', 'Hugging Face returned an empty response.')
  return { ...parsed, model }
}

async function recordUsage(data: {
  userId: string
  purpose: AiGenerationPurpose
  provider: AiProviderName | 'none'
  model: string
  status: 'SUCCESS' | 'FAILED'
  requestChars: number
  responseChars?: number
  inputTokens?: number | null
  outputTokens?: number | null
  latencyMs: number
  fallbackUsed: boolean
  errorCode?: string
}) {
  await prisma.aiUsageEvent.create({ data }).catch(() => {
    // AI remains available during a rolling deployment where application code
    // may start shortly before the usage-ledger migration is applied.
  })
}

export function generateAiText(input: GenerateAiTextInput & { purpose: 'writing_evaluation' }): Promise<AiGenerationResult>
export function generateAiText(input: GenerateAiTextInput & { purpose: Exclude<AiGenerationPurpose, 'writing_evaluation'> }): Promise<Omit<AiGenerationResult, 'provider'> & { provider: Exclude<AiProviderName, 'vertex' | 'anthropic'> }>
export function generateAiText(input: GenerateAiTextInput): Promise<AiGenerationResult>
export async function generateAiText(input: GenerateAiTextInput): Promise<AiGenerationResult> {
  input = { ...input, signal: AbortSignal.any([AbortSignal.timeout(Math.max(isAssessmentPurpose(input.purpose) ? 110_000 : 60_000, env.AI_PROVIDER_TIMEOUT_MS)), ...(input.signal ? [input.signal] : [])]) }
  const startedAt = Date.now()
  const requestChars = input.systemPrompt.length + input.userMessage.length
  let order = buildAiProviderOrder({
    gemini: getGeminiKeys().length > 0 && getGeminiModels(input.purpose).length > 0,
    openai: env.OPENAI_API_KEY.trim().length > 0,
    hf: env.HF_ACCESS_TOKEN.trim().length > 0,
    hasImages: Boolean(input.images?.length),
  })
  // Selecting Sonnet for Writing must not silently grade with a different model.
  // Chat, Speaking, audio and every other purpose retain their existing routing.
  const writingProvider = selectedWritingProvider()
  if (input.purpose === 'writing_evaluation' && writingProvider) order = [writingProvider]
  if (input.audio?.length) order = order.filter((provider) => provider === 'gemini')
  if (isAssessmentPurpose(input.purpose)) order = order.filter((provider) => provider === 'gemini' || provider === 'vertex' || provider === 'anthropic'
    || (provider === 'openai' && Boolean(env.OPENAI_ASSESSMENT_MODEL)) || (provider === 'hf' && Boolean(env.HF_ASSESSMENT_MODEL)))
  if (input.purpose === 'assistant_chat' && env.AI_CHAT_PROVIDER !== 'auto') {
    const preferred = env.AI_CHAT_PROVIDER
    order = [preferred, ...order.filter((provider) => provider !== preferred)].filter((provider) => order.includes(provider))
  }

  if (order.length === 0) {
    await recordUsage({
      userId: input.userId,
      purpose: input.purpose,
      provider: 'none',
      model: 'none',
      status: 'FAILED',
      requestChars,
      latencyMs: Date.now() - startedAt,
      fallbackUsed: false,
      errorCode: 'AI_NOT_CONFIGURED',
    })
    throw new AiGenerationError(503, 'AI_NOT_CONFIGURED', 'AI is not configured on the server yet.')
  }

  let lastError = new ProviderRequestError('AI_PROVIDER_FAILED', 'AI provider request failed.')
  let emitted = false
  let attemptedProvider: AiProviderName = order[0]
  let attemptedIndex = 0
  const providerInput = { ...input, onText: input.onText ? (value: string) => { emitted = true; input.onText!(value) } : undefined }
  for (const [index, provider] of order.entries()) {
    attemptedProvider = provider; attemptedIndex = index
    input.signal?.throwIfAborted()
    try {
      const response = provider === 'anthropic'
        ? await requestAnthropicWriting(providerInput, fetchWithTimeout)
        : provider === 'vertex'
          ? await requestVertexWriting(providerInput, fetchWithTimeout)
          : provider === 'gemini'
            ? await requestGemini(providerInput)
            : provider === 'openai'
              ? await requestOpenAi(providerInput)
              : await requestHuggingFace(providerInput)
      const result: AiGenerationResult = {
        ...response,
        provider,
        fallbackUsed: index > 0,
      }
      await recordUsage({
        userId: input.userId,
        purpose: input.purpose,
        provider,
        model: result.model,
        status: 'SUCCESS',
        requestChars,
        responseChars: result.text.length,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        latencyMs: Date.now() - startedAt,
        fallbackUsed: result.fallbackUsed,
      })
      return result
    } catch (error) {
      if (input.signal?.aborted) throw error
      lastError = error instanceof ProviderRequestError
        ? error
        : error instanceof ClaudeWritingError
          ? new ProviderRequestError(error.code, error.message, error.retryAfterMs)
          : new ProviderRequestError('AI_PROVIDER_FAILED', 'AI provider request failed.')
      if (isAssessmentPurpose(input.purpose)) {
        console.warn('Assessment provider failed', { purpose: input.purpose, provider, code: lastError.code, retryAfterMs: lastError.retryAfterMs })
      }
      // Never splice a second model's answer into a partially delivered reply.
      if (emitted) break
    }
  }

  await recordUsage({
    userId: input.userId,
    purpose: input.purpose,
    provider: attemptedProvider,
    model: 'unavailable',
    status: 'FAILED',
    requestChars,
    latencyMs: Date.now() - startedAt,
    fallbackUsed: attemptedIndex > 0,
    errorCode: lastError.code,
  })
  throw new AiGenerationError(503, lastError.code, 'Assessment capacity is temporarily unavailable.', lastError.retryAfterMs)
}
