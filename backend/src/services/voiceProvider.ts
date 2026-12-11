import { env } from '../config/env.js'
import { configuredGeminiKeys } from './geminiKeyPool.js'

export function geminiLiveKeys() {
  return configuredGeminiKeys()
}

export function naturalVoiceProvider(): 'gemini' | 'openai' | null {
  if (env.AI_VOICE_PROVIDER === 'gemini') return geminiLiveKeys().length ? 'gemini' : null
  if (env.AI_VOICE_PROVIDER === 'openai') return env.OPENAI_API_KEY.trim() ? 'openai' : null
  return geminiLiveKeys().length ? 'gemini' : env.OPENAI_API_KEY.trim() ? 'openai' : null
}
