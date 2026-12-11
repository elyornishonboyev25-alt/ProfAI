import { env } from '../config/env.js'

export function configuredGeminiKeys(): string[] {
  return [...new Set([env.GEMINI_API_KEY, env.GEMINI_API_KEY_2, env.GEMINI_API_KEY_3, env.GEMINI_API_KEY_4, env.GEMINI_API_KEY_5]
    .flatMap(value => value.split(',')).map(value => value.trim()).filter(Boolean))]
}

type Failure = { status: number; retryAfterMs: number; zeroQuota?: boolean }
type Cooldown = { until: number; failure: Failure }

// Keep the primary key until it fails. Cooldowns are shared by all users of
// this process, scoped to a model; an invalid credential is blocked everywhere.
export class GeminiKeyPool {
  private cooldowns = new Map<string, Map<string, Cooldown>>()
  constructor(private now = Date.now) {}

  available(model: string, keys = configuredGeminiKeys()): string[] {
    return keys.filter(key => this.retryAfter(model, key) === 0)
  }

  retryAfter(model: string, key: string): number {
    return this.failure(model, key)?.retryAfterMs ?? 0
  }

  failure(model: string, key: string): Failure | undefined {
    const blocked = this.cooldowns.get(key)
    if (!blocked) return
    for (const [scope, cooldown] of blocked) if (cooldown.until <= this.now()) blocked.delete(scope)
    if (!blocked.size) this.cooldowns.delete(key)
    const cooldown = blocked.get('*') ?? blocked.get(model)
    if (cooldown) return { ...cooldown.failure, retryAfterMs: Math.max(0, cooldown.until - this.now()) }
  }

  failed(key: string, model: string, failure: Failure): void {
    const { status, zeroQuota } = failure
    const permanent = status === 401 || status === 403
    const duration = permanent || zeroQuota ? 3_600_000
      : status === 429 ? 60_000 : status === 404 ? 300_000 : status >= 500 ? 5_000 : 0
    if (!duration) return
    const delay = Math.min(3_600_000, permanent || zeroQuota ? Math.max(duration, failure.retryAfterMs || 0) : failure.retryAfterMs || duration)
    const blocked = this.cooldowns.get(key) ?? new Map<string, Cooldown>()
    const scope = permanent ? '*' : model
    if ((blocked.get(scope)?.until ?? 0) < this.now() + delay) blocked.set(scope, { until: this.now() + delay, failure })
    this.cooldowns.set(key, blocked)
  }
}

export const geminiKeyPool = new GeminiKeyPool()

// Return only allowlisted diagnostics, never provider messages or credentials.
export async function readGeminiFailure(response: Response): Promise<Failure> {
  const payload = await response.json().catch(() => null)
  const details = Array.isArray(payload?.error?.details) ? payload.error.details : []
  const retry = details.find((entry: { retryDelay?: unknown }) => typeof entry.retryDelay === 'string')?.retryDelay
  const seconds = typeof retry === 'string' && /^\d+(?:\.\d+)?s$/.test(retry) ? parseFloat(retry) : 0
  const header = response.headers.get('retry-after')
  const headerMs = header ? (/^\d+(?:\.\d+)?$/.test(header) ? Number(header) * 1000 : Math.max(0, Date.parse(header) - Date.now())) : 0
  return {
    status: response.status,
    retryAfterMs: Math.min(3_600_000, Math.max(seconds * 1000, Number.isFinite(headerMs) ? headerMs : 0)),
    zeroQuota: response.status === 429 && typeof payload?.error?.message === 'string' && /limit:\s*0(?:\D|$)/i.test(payload.error.message),
  }
}
