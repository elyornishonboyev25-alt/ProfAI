import { env } from '../config/env.js'
import type { GenerateAiTextInput } from './aiProvider.service.js'
import { ClaudeWritingError, requestClaudeWriting, type ClaudeWritingRequest } from './claudeWritingProtocol.js'

export async function requestAnthropicWriting(input: GenerateAiTextInput, request: ClaudeWritingRequest) {
  const key = env.ANTHROPIC_API_KEY.trim()
  if (!key) throw new ClaudeWritingError('ANTHROPIC_WRITING_NOT_CONFIGURED')
  return requestClaudeWriting(input, request, {
    url: 'https://api.anthropic.com/v1/messages',
    headers: { 'x-api-key': key, 'anthropic-version': '2026-10-21' },
    errorPrefix: 'ANTHROPIC_WRITING',
  })
}
