import { purgeAccountClientData } from '@/utils/purgeAccountClientData'
import { syncStoredSession, useAuthStore } from '@/store/authStore'
import type { AuthUser } from '@/types/platform'
import { notifyXpAward } from '@/store/xpNotificationStore'
import { deviceHints, deviceIdentity } from '@/lib/deviceIdentity'
import { isDeviceIdle } from '@/lib/deviceActivity'
import { useAccountUsageStore } from '@/store/accountUsageStore'

const configuredApiUrl = import.meta.env?.VITE_API_URL || import.meta.env?.VITE_API_BASE_URL
const API_BASE_URL = configuredApiUrl?.replace(/\/$/, '') ?? '/api/v1'

export function publicApiUrl(path: string): string {
  return `${API_BASE_URL}${path}`
}

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown
  expectedUserId?: string
  auth?: boolean
  retryOnUnauthorized?: boolean
  responseType?: 'json' | 'raw'
}

type AuthResponse = {
  user: AuthUser
  accessToken: string
  refreshToken: string
}

/** Error thrown for non-OK API responses — carries the HTTP status and an
 *  optional machine-readable `code` (e.g. 'ACCOUNT_NOT_FOUND') so callers can
 *  branch on the exact failure without string-matching the message. */
export class ApiError extends Error {
  status: number
  code?: string
  details?: Record<string, unknown>
  constructor(message: string, status: number, code?: string, details?: Record<string, unknown>) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

const DEVICE_ACCESS_CODES = new Set(['DEVICE_LIMIT_REACHED', 'ACCOUNT_IN_USE'])

type RefreshResult = 'refreshed' | 'rejected' | 'unavailable' | 'superseded' | 'blocked'

const refreshInFlight = new Map<string, Promise<RefreshResult>>()

/** Let an active rotation save its result before replacing a stale app bundle. */
export function waitForSessionRefresh() {
  return Promise.allSettled(refreshInFlight.values())
}

async function ensureRefreshed(refreshToken: string): Promise<RefreshResult> {
  let pending = refreshInFlight.get(refreshToken)
  if (!pending) {
    const refresh = async (): Promise<RefreshResult> => {
      syncStoredSession()
      if (useAuthStore.getState().refreshToken !== refreshToken) return 'superseded'
      return refreshSession(refreshToken)
    }
    // Serialize token rotation across tabs as well as within this tab. Read
    // storage inside the lock, after any previous tab has saved its new tokens.
    pending = (async (): Promise<RefreshResult> => {
      if (typeof navigator !== 'undefined' && navigator.locks) {
        return await navigator.locks.request('profai:auth-refresh', refresh)
      }
      return refresh()
    })().finally(() => { refreshInFlight.delete(refreshToken) })
    refreshInFlight.set(refreshToken, pending)
  }
  return pending
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { expectedUserId, auth = true, retryOnUnauthorized = true, headers, body, responseType = 'json', ...rest } = options
  const initiatingOwner = useAuthStore.getState().user?.id
  if (auth) syncStoredSession()
  const authState = useAuthStore.getState()

  const owner = expectedUserId ?? initiatingOwner
  if (auth && authState.user?.id !== owner) throw new ApiError('Account changed.', 409)
  if (auth && expectedUserId && authState.user?.id !== expectedUserId) throw new ApiError('Account changed.', 409)

  const requestHeaders = new Headers(headers)
  requestHeaders.set('Content-Type', 'application/json')
  if (auth || path.startsWith('/auth/')) {
    requestHeaders.set('X-Device-Id', deviceIdentity())
    const hints = deviceHints()
    if (hints) requestHeaders.set('X-Device-Hints', hints)
    if (isDeviceIdle()) requestHeaders.set('X-Device-Activity', 'idle')
  }

  if (auth && authState.accessToken) {
    requestHeaders.set('Authorization', `Bearer ${authState.accessToken}`)
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch (error) {
    if (rest.signal?.aborted) throw error
    throw new Error('Unable to connect. Check your connection and try again.')
  }

  if (auth) syncStoredSession()
  if (auth && useAuthStore.getState().user?.id !== owner) throw new ApiError('Account changed.', 409)

  if (response.status === 401 && auth) {
    const failure = await response.clone().json().catch(() => null)
    if (failure?.code === 'ACCOUNT_DELETED' && owner) {
      // Also handles deletion on another device. No refresh can restore this ID.
      if (useAuthStore.getState().user?.id === owner) useAuthStore.getState().clearSession()
      purgeAccountClientData(owner)
      throw new ApiError(failure.message, 401, failure.code)
    }

    syncStoredSession()
    const current = useAuthStore.getState()
    const sameUser = current.user?.id === authState.user?.id
    if (retryOnUnauthorized && sameUser && current.refreshToken) {
      // A delayed 401 may refer to the token used before another request rotated
      // it. Retry with the current token without rotating the old token again.
      const result = current.accessToken !== authState.accessToken
        ? 'superseded'
        : await ensureRefreshed(current.refreshToken)
      const latest = useAuthStore.getState()
      if ((result === 'refreshed' || result === 'superseded') &&
          latest.user?.id === authState.user?.id && latest.accessToken &&
          (latest.accessToken !== authState.accessToken || latest.refreshToken !== authState.refreshToken)) {
        return request<T>(path, { ...options, expectedUserId: owner, retryOnUnauthorized: false })
      }
      if (result === 'unavailable') {
        throw new Error('Backend is temporarily unavailable. Your session is saved and will retry automatically.')
      }
      if (result === 'blocked') {
        throw new ApiError('This account is being used on another device.', 409, 'ACCOUNT_IN_USE', useAccountUsageStore.getState().details)
      }
    }

    // Endpoint-specific 401s and stale responses are not proof that the current
    // session is invalid. Only a rejected refresh may clear that exact session.
    throw new ApiError('Login required. Please sign in again.', 401)
  }

  if (!response.ok) {
    // Edge/proxy failures can contain HTML, plain text, null or an empty body.
    // Preserve the HTTP cause without displaying that untrusted body as UI text.
    const raw = await response.json().catch(() => null)
    const payload = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
    const retryHeader = response.headers.get('Retry-After')
    const retryDelay = retryHeader === null ? NaN : /^\d+(\.\d+)?$/.test(retryHeader)
      ? Number(retryHeader) * 1000 : Date.parse(retryHeader) - Date.now()
    const details = payload.details && typeof payload.details === 'object' && !Array.isArray(payload.details) ? payload.details : {}
    if (Number.isFinite(retryDelay) && retryDelay >= 0 && details.retryAfterMs === undefined) details.retryAfterMs = Math.ceil(retryDelay)
    const limited = response.status === 429
    const unavailable = [502, 503, 504].includes(response.status)
    payload.message = typeof payload.message === 'string' && payload.message.trim() ? payload.message
      : limited ? 'Too many requests. Please wait a moment before retrying.'
      : unavailable ? 'The AI service is temporarily unavailable. Your conversation is saved. Please retry.'
      : `API request failed (HTTP ${response.status}). Please try again.`
    payload.code = typeof payload.code === 'string' ? payload.code
      : limited ? 'HTTP_RATE_LIMIT' : unavailable ? 'HTTP_SERVICE_UNAVAILABLE' : 'HTTP_REQUEST_FAILED'
    payload.details = details
    if (auth && owner && payload.code === 'ACCOUNT_IN_USE') useAccountUsageStore.getState().setUsage(owner, 'blocked', 0, payload.details)
    // A sign-in refused for device reasons explains itself in a dedicated dialog.
    if (!auth && path.startsWith('/auth/') && path !== '/auth/refresh' && DEVICE_ACCESS_CODES.has(payload.code)) {
      window.dispatchEvent(new CustomEvent('profai:device-access', { detail: { code: payload.code, details: payload.details } }))
    }
    if (['PREMIUM_REQUIRED', 'CLASS_PLAN_REQUIRED', 'TEACHER_PLAN_REQUIRED'].includes(payload.code)) window.dispatchEvent(new CustomEvent('profai:premium-required', { detail: payload.message }))
    throw new ApiError(payload.message ?? 'API request failed.', response.status, payload.code, payload.details)
  }

  if (response.status === 204) {
    if (path === '/ai/voice/end') window.dispatchEvent(new Event('profai:billing-updated'))
    return {} as T
  }

  if (responseType === 'raw') return response as T

  if ((path.startsWith('/ai/') || path.startsWith('/billing/')) && rest.method === 'POST') window.dispatchEvent(new Event('profai:billing-updated'))
  const payload = await response.json() as T
  if (auth) syncStoredSession()
  if (auth && useAuthStore.getState().user?.id !== owner) throw new ApiError('Account changed.', 409)
  if (auth && owner && rest.method === 'POST') notifyXpAward(owner, payload, path, body)
  return payload
}

async function refreshSession(refreshToken: string): Promise<RefreshResult> {
  // A stalled shared refresh must not leave every request (including account
  // verification) waiting forever. Keep credentials and retry after a timeout.
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10_000)
  try {
    // On the first refresh after an upgrade, persist the request identifier
    // under the cross-tab lock *before* the server consumes the old token.
    let requestId = useAuthStore.getState().refreshRequestId
    if (!requestId && globalThis.crypto?.randomUUID) {
      requestId = globalThis.crypto.randomUUID()
      useAuthStore.setState({ refreshRequestId: requestId })
      if (useAuthStore.getState().refreshToken !== refreshToken) return 'superseded'
    }
    const payload = await request<AuthResponse>('/auth/refresh', {
      method: 'POST',
      auth: false,
      retryOnUnauthorized: false,
      body: { refreshToken, requestId },
      signal: controller.signal,
    })

    syncStoredSession()
    if (useAuthStore.getState().refreshToken !== refreshToken) return 'superseded'
    if (!payload?.user?.id || payload.user.id !== useAuthStore.getState().user?.id ||
        typeof payload.accessToken !== 'string' || !payload.accessToken ||
        typeof payload.refreshToken !== 'string' || !payload.refreshToken) return 'unavailable'
    useAuthStore.getState().setSession(payload)
    return 'refreshed'
  } catch (error) {
    syncStoredSession()
    if (useAuthStore.getState().refreshToken !== refreshToken) return 'superseded'
    if (error instanceof ApiError && error.code === 'ACCOUNT_IN_USE') {
      const owner = useAuthStore.getState().user?.id
      if (owner) useAccountUsageStore.getState().setUsage(owner, 'blocked', 0, error.details)
      return 'blocked'
    }
    // Proxies may also return a 401 during a rollout. Only an explicit
    // credential rejection from the auth API should erase a saved login.
    if (error instanceof ApiError && error.status === 401 && (
      error.code === 'SESSION_EXPIRED' || error.code === 'SESSION_DEVICE_MISMATCH' ||
      error.code === 'ACCOUNT_DELETED' || error.message === 'Invalid refresh token.' ||
      error.message === 'Refresh token expired or revoked.'
    )) {
      const owner = useAuthStore.getState().user?.id
      useAuthStore.getState().clearSession()
      if (error.code === 'ACCOUNT_DELETED' && owner) purgeAccountClientData(owner)
      return 'rejected'
    }
    return 'unavailable'
  } finally {
    clearTimeout(timeout)
  }
}

/** Frees this browser's hold on the account when its last tab closes, so the
 *  owner's other device can continue at once instead of after 2 minutes. */
export function releaseDeviceUsage() {
  const { accessToken } = useAuthStore.getState()
  if (!accessToken) return
  try {
    void fetch(`${API_BASE_URL}/auth/activity/release`, { method: 'POST', keepalive: true, headers: {
      Authorization: `Bearer ${accessToken}`, 'X-Device-Id': deviceIdentity(), 'X-Device-Activity': 'idle',
    } }).catch(() => undefined)
  } catch { /* The lease still expires on its own. */ }
}

export const apiClient = {
  postStream: (path: string, body?: unknown, options: Omit<RequestOptions, 'method' | 'body' | 'responseType'> = {}) =>
    request<Response>(path, { ...options, method: 'POST', body, responseType: 'raw' }),
  get: <T>(path: string, options: Omit<RequestOptions, 'method'> = {}) => request<T>(path, options),
  post: <T>(path: string, body?: unknown, options: Omit<RequestOptions, 'method' | 'body'> = {}) =>
    request<T>(path, { ...options, method: 'POST', body }),
  patch: <T>(path: string, body?: unknown, options: Omit<RequestOptions, 'method' | 'body'> = {}) =>
    request<T>(path, { ...options, method: 'PATCH', body }),
  put: <T>(path: string, body?: unknown, options: Omit<RequestOptions, 'method' | 'body'> = {}) =>
    request<T>(path, { ...options, method: 'PUT', body }),
  delete: <T>(path: string, options: Omit<RequestOptions, 'method'> = {}) =>
    request<T>(path, { ...options, method: 'DELETE' }),
}
