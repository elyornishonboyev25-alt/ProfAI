import path from 'path'
import { fileURLToPath } from 'url'
import { config } from 'dotenv'
import { z } from 'zod'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

config({ path: path.resolve(__dirname, '../../.env') })
config({ path: path.resolve(__dirname, '../../../.env') })
config({ path: path.resolve(__dirname, '../../../.env.local') })

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(5001),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1),
  ACCESS_TOKEN_SECRET: z.string().min(24),
  ACCESS_TOKEN_EXPIRES_IN: z.string().default('15m'),
  REFRESH_TOKEN_SECRET: z.string().min(24),
  REFRESH_TOKEN_EXPIRES_IN: z.string().default('7d'),
  GOOGLE_CLIENT_ID: z.string().default(''),
  VITE_GOOGLE_CLIENT_ID: z.string().default(''),
  RESEND_API_KEY: z.string().default(''),
  AUTH_EMAIL_FROM: z.string().default('Ivygoo <accounts@ivygoo.com>'),
  GLOBAL_JOURNEY_ENABLED: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  GUEST_DIAGNOSTIC_ENABLED: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  UNIVERSITY_DATA_PLATFORM_ENABLED: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  APPLICATION_WORKSPACE_ENABLED: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  AUTOMATED_BILLING_ENABLED: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  BILLING_SITE_URL: z.string().url().default('https://ivygoo.com'),
  BILLING_PROMO_CODES: z.string().default('{}'),
  PAYME_MERCHANT_ID: z.string().default(''),
  PAYME_SECRET_KEY: z.string().default(''),
  PAYME_CHECKOUT_URL: z.enum(['https://checkout.paycom.uz', 'https://test.paycom.uz']).default('https://checkout.paycom.uz'),
  CLICK_MERCHANT_ID: z.string().default(''),
  CLICK_SERVICE_ID: z.string().default(''),
  CLICK_SECRET_KEY: z.string().default(''),
  STRIPE_SECRET_KEY: z.string().default(''),
  STRIPE_WEBHOOK_SECRET: z.string().default(''),
  GROWTH_RELEASE_ENABLED: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  GEMINI_API_KEY: z.string().default(''),
  GEMINI_API_KEY_2: z.string().default(''),
  GEMINI_API_KEY_3: z.string().default(''),
  GEMINI_API_KEY_4: z.string().default(''),
  GEMINI_API_KEY_5: z.string().default(''),
  GEMINI_MODELS: z.string().default('gemini-2.5-flash,gemini-2.5-flash-lite'),
  GEMINI_ASSESSMENT_MODEL: z.string().trim().min(1).default('gemini-3.1-pro-preview'),
  GEMINI_ASSESSMENT_FALLBACK_MODELS: z.string().default(''),
  // Optional Speaking-only selection; Writing retains its own assessor.
  GEMINI_SPEAKING_MODELS: z.string().trim().default(''),
  GEMINI_SPEAKING_ASSESSMENT_MODEL: z.string().trim().default(''),
  GEMINI_SPEAKING_ASSESSMENT_FALLBACK_MODELS: z.string().default(''),
  OPENAI_ASSESSMENT_MODEL: z.string().trim().default(''),
  HF_ASSESSMENT_MODEL: z.string().trim().default(''),
  // Writing-only providers. Explicit selection never changes assessor on failure.
  WRITING_AI_PROVIDER: z.enum(['auto', 'anthropic', 'vertex']).default('auto'),
  ANTHROPIC_API_KEY: z.string().trim().default(''),
  VERTEX_WRITING_PROJECT_ID: z.string().trim().default(''),
  VERTEX_WRITING_LOCATION: z.enum(['global', 'us', 'eu']).default('global'),
  VERTEX_WRITING_CREDENTIALS_JSON: z.string().default(''),
  WRITING_WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(16).default(2),
  GEMINI_TTS_MODEL: z.string().default('gemini-3.8-flash-tts'),
  GEMINI_LIVE_MODEL: z.string().trim().min(1).default('gemini-3.8-live'),
  AI_VOICE_PROVIDER: z.enum(['auto', 'gemini', 'openai']).default('auto'),
  AI_PROVIDER_TIMEOUT_MS: z.coerce.number().int().positive().max(120_000).default(30_000),
  AI_RATE_LIMIT_MAX: z.coerce.number().int().positive().max(300).default(30),
  HF_ACCESS_TOKEN: z.string().default(''),
  HF_API_BASE: z.string().url().default('https://router.huggingface.co/v1'),
  HF_MODEL: z.string().default('Qwen/Qwen2.5-7B-Instruct'),
  HF_ASR_URL: z.string().url().default('https://router.huggingface.co/hf-inference/models/openai/whisper-large-v3-turbo'),
  HF_TIMEOUT_MS: z.coerce.number().int().positive().default(20_000),
  OPENAI_API_KEY: z.string().default(''),
  OPENAI_API_BASE: z.string().url().default('https://api.openai.com/v1'),
  OPENAI_MODEL: z.string().default('gpt-4.1-mini'),
  OPENAI_TRANSCRIBE_MODEL: z.string().default('whisper-1'),
  OPENAI_REALTIME_MODEL: z.string().default('gpt-4o-realtime-preview'),
  AI_CHAT_PROVIDER: z.enum(['auto', 'gemini', 'openai', 'hf']).default('auto'),
  AI_CHAT_MODEL: z.string().default(''),
  AI_VOICE_MODEL: z.string().default('gpt-realtime-2.1'),
  NOVA_MODEL_PRICING_JSON: z.string().max(20000).default(''),
  AI_VOICE_MAX_MINUTES: z.coerce.number().int().min(1).max(60).default(20),
  AI_WEB_SEARCH_ENABLED: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  AI_WEB_SEARCH_MODEL: z.string().default('gpt-4.1-mini'),
  TELEGRAM_BOT_TOKEN: z.string().trim().default(''),
  TELEGRAM_BOT_USERNAME: z.string().trim().default('IvyGoo_bot').transform(value => value.replace(/^@/, '')),
  TELEGRAM_WEBHOOK_URL: z.string().default(''),
  TELEGRAM_WEBHOOK_SECRET: z.string().default(''),
  TELEGRAM_SITE_URL: z.string().default(''),
  TELEGRAM_CHANNEL: z.string().default('@IvyGoo'),
  TELEGRAM_CHANNEL_URL: z.string().default('https://t.me/IvyGoo'),
  TELEGRAM_PROMO_DAYS: z.coerce.number().int().min(1).max(365).default(7),
  // Telegram usernames or numeric ids that may spin the wheel endlessly in a no-save design test mode.
  WHEEL_TESTERS: z.string().default(''),
})

export const env = envSchema.parse(process.env)

const hasGeminiKey = [
  env.GEMINI_API_KEY,
  env.GEMINI_API_KEY_2,
  env.GEMINI_API_KEY_3,
  env.GEMINI_API_KEY_4,
  env.GEMINI_API_KEY_5,
].some((value) => value.trim().length > 0)

if (
  env.NODE_ENV === 'production' &&
  !hasGeminiKey &&
  !env.ANTHROPIC_API_KEY &&
  env.WRITING_AI_PROVIDER !== 'anthropic' &&
  !env.VERTEX_WRITING_PROJECT_ID &&
  !env.OPENAI_API_KEY.trim() &&
  !env.HF_ACCESS_TOKEN.trim()
) {
  throw new Error('At least one backend AI provider must be configured in production.')
}

export const isProduction = env.NODE_ENV === 'production'
