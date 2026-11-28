import { GoogleAuth } from 'google-auth-library'
import { env } from '../config/env.js'
import type { GenerateAiTextInput } from './aiProvider.service.js'

export const VERTEX_WRITING_MODEL = 'claude-sonnet-5-5'

export class VertexWritingError extends Error {
  constructor(public code: string, public retryAfterMs = 0) {
    super('The Writing model is temporarily unavailable.')
    this.name = 'VertexWritingError'
  }
}

let cachedAuth: { project: string; credentialsJson: string; auth: GoogleAuth } | undefined

function getAuth() {
  const project = env.VERTEX_WRITING_PROJECT_ID
  const credentialsJson = env.VERTEX_WRITING_CREDENTIALS_JSON.trim()
  if (cachedAuth?.project === project && cachedAuth.credentialsJson === credentialsJson) return cachedAuth.auth

  let credentials
  if (credentialsJson) {
    // This optional hosting secret accepts service-account credentials only.
    // Workload Identity Federation and credential files use standard ADC instead.
    try {
      const parsed = JSON.parse(credentialsJson)
      if (parsed?.type !== 'service_account' || typeof parsed.client_email !== 'string' || typeof parsed.private_key !== 'string') {
        throw new Error('Invalid credential type')
      }
      credentials = { type: 'service_account', client_email: parsed.client_email, private_key: parsed.private_key }
    } catch {
      throw new VertexWritingError('VERTEX_WRITING_AUTH')
    }
  }
  const auth = new GoogleAuth({ projectId: project, scopes: ['https://www.googleapis.com/auth/cloud-platform'], credentials })
  cachedAuth = { project, credentialsJson, auth }
  return auth
}

// Writing currently describes its response using Gemini's upper-case type names.
// Claude requires standard JSON Schema and closed objects at every nesting level.
function toClaudeSchema(schema: Record<string, unknown>): Record<string, unknown> {
  const type = typeof schema.type === 'string' ? schema.type.toLowerCase() : undefined
  const properties = schema.properties as Record<string, Record<string, unknown>> | undefined
  return {
    ...(type ? { type } : {}),
    ...(typeof schema.description === 'string' ? { description: schema.description } : {}),
    ...(Array.isArray(schema.enum) ? { enum: schema.enum } : {}),
    ...(properties ? {
      properties: Object.fromEntries(Object.entries(properties).map(([key, value]) => [key, toClaudeSchema(value)])),
      required: Array.isArray(schema.required) ? schema.required : Object.keys(properties),
      additionalProperties: false,
    } : {}),
    ...(schema.items ? { items: toClaudeSchema(schema.items as Record<string, unknown>) } : {}),
  }
}

type Request = (url: string, init: RequestInit, timeoutMs: number) => Promise<Response>

async function authenticate(url: string, signal?: AbortSignal) {
  const getHeaders = async () => (await getAuth().getClient()).getRequestHeaders(url)
  if (!signal) return getHeaders()
  signal.throwIfAborted()
  let abort: () => void = () => {}
  const cancelled = new Promise<never>((_resolve, reject) => {
    abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    if (signal.aborted) abort()
  })
  try { return await Promise.race([getHeaders(), cancelled]) }
  finally { signal.removeEventListener('abort', abort) }
}

export async function requestVertexWriting(input: GenerateAiTextInput, request: Request) {
  if (input.purpose !== 'writing_evaluation' || input.audio?.length) throw new VertexWritingError('VERTEX_WRITING_UNSUPPORTED')
  if (!env.VERTEX_WRITING_PROJECT_ID) throw new VertexWritingError('VERTEX_WRITING_NOT_CONFIGURED')
  input.signal?.throwIfAborted()

  const location = env.VERTEX_WRITING_LOCATION
  const host = location === 'global' ? 'aiplatform.googleapis.com'
    : location === 'us' ? 'aiplatform.us.rep.googleapis.com' : 'aiplatform.eu.rep.googleapis.com'
  const url = `https://${host}/v1/projects/${encodeURIComponent(env.VERTEX_WRITING_PROJECT_ID)}/locations/${location}/publishers/anthropic/models/${VERTEX_WRITING_MODEL}:rawPredict`
  let headers
  try {
    headers = await authenticate(url, input.signal)
  } catch {
    input.signal?.throwIfAborted()
    throw new VertexWritingError('VERTEX_WRITING_AUTH')
  }
  input.signal?.throwIfAborted()

  const images = (input.images ?? []).map(image => {
    const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(image)
    if (!match) throw new VertexWritingError('INVALID_IMAGE')
    return { type: 'image', source: { type: 'base64', media_type: match[1], data: match[2] } }
  })
  input.onModelRequest?.()
  const response = await request(url, {
    method: 'POST', signal: input.signal,
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      anthropic_version: 'vertex-2023-10-16',
      max_tokens: input.maxOutputTokens,
      stream: false,
      system: input.systemPrompt,
      messages: [{ role: 'user', content: [{ type: 'text', text: input.userMessage }, ...images] }],
      // Sonnet 5.5 rejects temperature and manual thinking budgets.
      thinking: { type: 'adaptive' },
      output_config: {
        effort: 'high',
        ...(input.jsonMode !== false && input.geminiResponseSchema ? {
          format: { type: 'json_schema', schema: toClaudeSchema(input.geminiResponseSchema) },
        } : {}),
      },
    }),
  }, Math.max(env.AI_PROVIDER_TIMEOUT_MS, 65_000))

  if (!response.ok) {
    const retry = response.headers.get('retry-after')
    const retryMs = retry ? (/^\d+(?:\.\d+)?$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - Date.now()) : 0
    await response.body?.cancel().catch(() => {})
    throw new VertexWritingError(`VERTEX_WRITING_${response.status}`, Number.isFinite(retryMs) ? Math.max(0, Math.min(3_600_000, retryMs)) : 0)
  }
  const payload = await response.json().catch(() => null) as {
    model?: string
    content?: Array<{ type?: string; text?: string }>
    stop_reason?: string
    usage?: { input_tokens?: number; output_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number }
  } | null
  if (payload?.stop_reason === 'refusal') throw new VertexWritingError('VERTEX_WRITING_REFUSED')
  if (payload?.stop_reason !== 'end_turn') throw new VertexWritingError('VERTEX_WRITING_INCOMPLETE')
  const text = Array.isArray(payload.content) ? payload.content.filter(block => block.type === 'text' && typeof block.text === 'string').map(block => block.text).join('').trim() : ''
  if (!text) throw new VertexWritingError('VERTEX_WRITING_EMPTY')
  input.onText?.(text)
  const usage = payload.usage
  return {
    text, model: payload.model || VERTEX_WRITING_MODEL,
    inputTokens: typeof usage?.input_tokens === 'number'
      ? usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) : null,
    // Claude's output_tokens already includes billed thinking tokens.
    outputTokens: usage?.output_tokens ?? null,
  }
}
