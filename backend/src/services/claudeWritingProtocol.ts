import { env } from '../config/env.js'
import type { GenerateAiTextInput } from './aiProvider.service.js'

export const CLAUDE_WRITING_MODEL = 'claude-haiku-5-5'

export class ClaudeWritingError extends Error {
  constructor(public code: string, public retryAfterMs = 0) {
    super('The Writing model is temporarily unavailable.')
    this.name = 'ClaudeWritingError'
  }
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

export type ClaudeWritingRequest = (url: string, init: RequestInit, timeoutMs: number) => Promise<Response>

export async function requestClaudeWriting(input: GenerateAiTextInput, request: ClaudeWritingRequest, config: {
  url: string
  headers: Record<string, string>
  errorPrefix: 'ANTHROPIC_WRITING' | 'VERTEX_WRITING'
  vertex?: boolean
}) {
  const fail = (suffix: string, retryAfterMs = 0) => new ClaudeWritingError(`${config.errorPrefix}_${suffix}`, retryAfterMs)
  if (input.purpose !== 'writing_evaluation' || input.audio?.length) throw fail('UNSUPPORTED')
  input.signal?.throwIfAborted()
  const images = (input.images ?? []).map(image => {
    const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(image)
    if (!match) throw new ClaudeWritingError('INVALID_IMAGE')
    return { type: 'image', source: { type: 'base64', media_type: match[1], data: match[2] } }
  })
  input.onModelRequest?.()
  const response = await request(config.url, {
    method: 'POST', signal: input.signal,
    redirect: 'error',
    headers: { ...config.headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...(config.vertex ? { anthropic_version: 'vertex-2023-10-16' } : { model: CLAUDE_WRITING_MODEL }),
      max_tokens: input.maxOutputTokens,
      stream: false,
      system: input.systemPrompt,
      messages: [{ role: 'user', content: [{ type: 'text', text: input.userMessage }, ...images] }],
      // Haiku 5.5 uses adaptive thinking without sampling parameters or manual budgets.
      thinking: { type: 'adaptive' },
      output_config: {
        effort: 'medium',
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
    throw fail(String(response.status), Number.isFinite(retryMs) ? Math.max(0, Math.min(3_600_000, retryMs)) : 0)
  }
  const payload = await response.json().catch(() => null) as {
    model?: string
    content?: Array<{ type?: string; text?: string }>
    stop_reason?: string
    usage?: { input_tokens?: number; output_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number }
  } | null
  if (payload?.stop_reason === 'refusal') throw fail('REFUSED')
  if (payload?.stop_reason !== 'end_turn') throw fail('INCOMPLETE')
  const text = Array.isArray(payload.content) ? payload.content.filter(block => block.type === 'text' && typeof block.text === 'string').map(block => block.text).join('').trim() : ''
  if (!text) throw fail('EMPTY')
  input.onText?.(text)
  const usage = payload.usage
  return {
    text, model: payload.model || CLAUDE_WRITING_MODEL,
    inputTokens: typeof usage?.input_tokens === 'number'
      ? usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) : null,
    // Claude's output_tokens already includes billed thinking tokens.
    outputTokens: usage?.output_tokens ?? null,
  }
}
