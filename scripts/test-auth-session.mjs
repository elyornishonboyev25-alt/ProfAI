import assert from 'node:assert/strict'
import { build } from 'esbuild'
import vm from 'node:vm'
import { webcrypto } from 'node:crypto'
import { readFile } from 'node:fs/promises'

async function main() {
  const bundle = await build({
    stdin: { contents: "export { deviceIdentity } from './src/lib/deviceIdentity'; export { apiClient, waitForSessionRefresh } from './src/lib/apiClient'; export { useAuthStore, isSessionPersisted, syncStoredSession } from './src/store/authStore'; export { useAccountUsageStore } from './src/store/accountUsageStore'", resolveDir: process.cwd() },
    bundle: true, write: false, platform: 'node', format: 'cjs', tsconfig: 'tsconfig.json',
    define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' },
  })
  const values = new Map()
  const localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  }
  let lock = Promise.resolve()
  const navigator = { locks: { request: (_name, fn) => {
    const pending = lock.then(fn)
    lock = pending.catch(() => {})
    return pending
  } } }
  let fetchHandler
  let captureRefreshTimeout = false
  let nextRefreshTimer = 100000
  const refreshTimeouts = new Map()
  const scheduleTimeout = (fn, ms) => {
    if (captureRefreshTimeout && ms === 10000) { const id = ++nextRefreshTimer; refreshTimeouts.set(id, fn); return id }
    return setTimeout(fn, ms)
  }
  const cancelTimeout = id => { if (!refreshTimeouts.delete(id)) clearTimeout(id) }
  function tab(sessionStorage) {
    const module = { exports: {} }
    vm.runInNewContext(bundle.outputFiles[0].text, {
      module, exports: module.exports, crypto: webcrypto, console, Headers, Response, navigator, AbortController,
      setTimeout: scheduleTimeout, clearTimeout: cancelTimeout,
      window: { localStorage, sessionStorage, addEventListener() {} },
      fetch: (...args) => fetchHandler(...args),
    })
    return module.exports
  }
  const a = tab(), b = tab()
  const session = (suffix) => ({ user: { id: 'learner', role: 'USER' }, accessToken: `access-${suffix}`, refreshToken: `refresh-${suffix}` })
  const json = (status, body = {}) => new Response(JSON.stringify(body), { status })
  const deferred = () => { let resolve; const promise = new Promise((r) => { resolve = r }); return { promise, resolve } }
  const seed = () => { a.useAuthStore.getState().setSession(session('old')); b.useAuthStore.getState().setSession(session('old')) }

  // A background tab can write progress before its storage event arrives.
  // Such writes must not restore revoked credentials or undo a logout.
  for (const update of [
    client => client.useAuthStore.getState().updateUserProgress({ xp: 50 }),
    client => client.useAuthStore.setState(state => ({ user: { ...state.user, fullName: 'Updated' } })),
    client => client.useAuthStore.setState({ user: { ...client.useAuthStore.getState().user, nickname: 'Updated' } }),
  ]) {
    seed()
    a.useAuthStore.getState().setSession(session('new'))
    update(b)
    assert.equal(JSON.parse(values.get('smart-test-pro-auth-v2')).state.refreshToken, 'refresh-new', 'Stale profile writes preserve rotated credentials')
    assert.equal(b.useAuthStore.getState().refreshToken, 'refresh-new')
    const updated = b.useAuthStore.getState().user
    assert.ok(updated.xp === 50 || updated.fullName === 'Updated' || updated.nickname === 'Updated', 'Same-account updates still apply')
    fetchHandler = async (url, options) => {
      assert.ok(!url.endsWith('/auth/refresh'), 'The revoked token must never be submitted again')
      assert.equal(options.headers.get('Authorization'), 'Bearer access-new')
      return json(200, { ok: true })
    }
    assert.equal((await b.apiClient.get('/protected')).ok, true)
    assert.equal(tab().useAuthStore.getState().refreshToken, 'refresh-new', 'Reload restores the current session')

    seed()
    b.useAccountUsageStore.getState().setUsage('learner', 'active')
    a.useAuthStore.getState().clearSession()
    update(b)
    assert.equal(JSON.parse(values.get('smart-test-pro-auth-v2')).state.user, null, 'Stale profile writes cannot undo logout')
    assert.equal(b.useAuthStore.getState().user, null)
    assert.equal(b.useAccountUsageStore.getState().status, 'checking', 'Cross-tab logout resets device usage')

    seed()
    a.useAuthStore.getState().setSession({ ...session('other'), user: { id: 'other', role: 'USER', fullName: 'Other' } })
    update(b)
    assert.equal(b.useAuthStore.getState().user.id, 'other')
    assert.equal(b.useAuthStore.getState().user.fullName, 'Other', 'Old account updates cannot modify the next account')
    assert.equal(b.useAuthStore.getState().user.xp, undefined)
    assert.equal(b.useAuthStore.getState().user.nickname, undefined)
  }

  seed()
  let rotations = 0
  const delayed = deferred()
  fetchHandler = async (url, options) => {
    if (url.endsWith('/auth/refresh')) { rotations++; return json(200, session('new')) }
    if (options.headers.get('Authorization') === 'Bearer access-new') return json(200, { ok: true })
    if (url.endsWith('/slow')) return delayed.promise
    return json(401)
  }
  const slow = a.apiClient.get('/slow')
  await a.apiClient.get('/fast')
  delayed.resolve(json(401))
  await slow
  assert.equal(rotations, 1, 'Delayed 401 reuses the already refreshed session')

  seed()
  const staleAccessResponse = deferred()
  fetchHandler = async (url, options) => {
    assert.ok(!url.endsWith('/auth/refresh'), 'A newer access token can be retried without rotating the same refresh token')
    return options.headers.get('Authorization') === 'Bearer access-renewed' ? json(200, { ok: true }) : staleAccessResponse.promise
  }
  const staleAccessRequest = a.apiClient.get('/stale-access')
  a.useAuthStore.getState().setSession({ ...session('old'), accessToken: 'access-renewed' })
  staleAccessResponse.resolve(json(401))
  assert.deepEqual(await staleAccessRequest, { ok: true })

  seed()
  captureRefreshTimeout = true
  const refreshStarted = deferred()
  fetchHandler = async (url, options) => {
    if (!url.endsWith('/auth/refresh')) return json(401)
    refreshStarted.resolve()
    return new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(new Error('Refresh timed out')), { once: true }))
  }
  const stalledRequest = a.apiClient.get('/protected')
  await refreshStarted.promise
  let safeToReload = false
  const beforeReload = a.waitForSessionRefresh().then(() => { safeToReload = true })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(safeToReload, false, 'Build recovery must wait for a pending session write')
  assert.equal(refreshTimeouts.size, 1, 'The shared refresh has a bounded timeout')
  for (const fn of refreshTimeouts.values()) fn()
  await assert.rejects(stalledRequest, /temporarily unavailable/)
  assert.equal(a.useAuthStore.getState().refreshToken, 'refresh-old', 'Timeout preserves the session')
  await beforeReload
  assert.equal(safeToReload, true)
  assert.equal(refreshTimeouts.size, 0)
  captureRefreshTimeout = false
  fetchHandler = async (url, options) => url.endsWith('/auth/refresh') ? json(200, session('new'))
    : options.headers.get('Authorization') === 'Bearer access-new' ? json(200, { ok: true }) : json(401)
  assert.deepEqual(await a.apiClient.get('/protected'), { ok: true }, 'A timed-out shared refresh cannot poison subsequent requests')

  seed(); rotations = 0
  const deviceIds = new Set()
  fetchHandler = async (url, options) => {
    const deviceId = options.headers.get('X-Device-Id')
    if (deviceId) deviceIds.add(deviceId)
    if (url.endsWith('/auth/refresh')) {
      rotations++
      assert.equal(JSON.parse(options.body).refreshToken, 'refresh-old')
      return json(200, session('new'))
    }
    return options.headers.get('Authorization') === 'Bearer access-new' ? json(200) : json(401)
  }
  await Promise.all([a.apiClient.get('/one'), a.apiClient.get('/two'), b.apiClient.get('/three')])
  assert.equal(rotations, 1, 'Concurrent requests across two tabs rotate only once')
  assert.equal(b.useAuthStore.getState().refreshToken, 'refresh-new')
  assert.equal(deviceIds.size, 1, 'Two tabs share one browser device across refresh requests')
  assert.match([...deviceIds][0], /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i)

  for (const expiredAccess of [false, true]) {
    seed(); rotations = 0
    fetchHandler = async (url, options) => {
      assert.ok(options.headers.get('X-Device-Id'), 'All authenticated requests carry the browser identity')
      if (url.endsWith('/auth/refresh')) rotations++
      return expiredAccess && !url.endsWith('/auth/refresh') ? json(401) : json(409, { code: 'ACCOUNT_IN_USE', message: 'Another device is active.' })
    }
    await assert.rejects(a.apiClient.get('/protected'), error => error.code === 'ACCOUNT_IN_USE' && error.status === 409)
    assert.equal(a.useAuthStore.getState().refreshToken, 'refresh-old', 'Usage conflict preserves the signed-in session')
    assert.equal(a.useAccountUsageStore.getState().status, 'blocked')
    assert.equal(rotations, expiredAccess ? 1 : 0)
    a.useAuthStore.getState().clearSession()
    assert.equal(a.useAccountUsageStore.getState().status, 'checking', 'Sign-out removes the prior usage verification')
  }

  for (const status of [429, 500, 503]) {
    seed()
    fetchHandler = async (url) => json(url.endsWith('/auth/refresh') ? status : 401)
    await assert.rejects(a.apiClient.get('/protected'))
    assert.equal(a.useAuthStore.getState().refreshToken, 'refresh-old', `${status} preserves session`)
  }
  seed()
  fetchHandler = async (url) => { if (url.endsWith('/auth/refresh')) throw new Error('offline'); return json(401) }
  await assert.rejects(a.apiClient.get('/protected'))
  assert.equal(a.useAuthStore.getState().refreshToken, 'refresh-old')

  seed()
  fetchHandler = async (url) => url.endsWith('/auth/refresh') ? json(200, session('new')) : json(401)
  await assert.rejects(a.apiClient.get('/protected'))
  assert.equal(a.useAuthStore.getState().refreshToken, 'refresh-new', 'Second endpoint 401 cannot erase valid refresh')

  for (const unexpected of [json(401), new Response('Gateway restarting', { status: 401 }), json(200, {}), json(200, { ...session('wrong'), user: { id: 'other' } })]) {
    seed()
    fetchHandler = async url => url.endsWith('/auth/refresh') ? unexpected : json(401)
    await assert.rejects(a.apiClient.get('/protected'))
    assert.equal(tab().useAuthStore.getState().refreshToken, 'refresh-old', 'Unrecognized responses preserve the login across reloads')
  }

  // Start from a pre-update session. The refresh commits on the server, but
  // the page reloads before its response can be saved.
  values.set('smart-test-pro-auth-v2', JSON.stringify({ state: session('old'), version: 0 }))
  const oldPage = tab()
  assert.equal(oldPage.useAuthStore.getState().hydrated, true)
  let firstRequest
  fetchHandler = async (url, options) => {
    if (!url.endsWith('/auth/refresh')) return json(401)
    firstRequest = JSON.parse(options.body)
    throw new Error('Page unloaded')
  }
  await assert.rejects(oldPage.apiClient.get('/protected'))
  assert.ok(firstRequest.requestId)
  const newPage = tab()
  assert.equal(newPage.useAuthStore.getState().refreshRequestId, firstRequest.requestId)
  fetchHandler = async (url, options) => {
    if (!url.endsWith('/auth/refresh')) return options.headers.get('Authorization') === 'Bearer access-new' ? json(200, { ok: true }) : json(401)
    assert.deepEqual(JSON.parse(options.body), firstRequest)
    return json(200, session('new'))
  }
  assert.deepEqual(await newPage.apiClient.get('/protected'), { ok: true })
  assert.equal(tab().useAuthStore.getState().refreshToken, 'refresh-new')
  assert.notEqual(newPage.useAuthStore.getState().refreshRequestId, firstRequest.requestId)

  for (const rejection of [{ code: 'SESSION_EXPIRED' }, { code: 'SESSION_DEVICE_MISMATCH' }, { message: 'Refresh token expired or revoked.' }]) {
    seed()
    fetchHandler = async () => json(401, rejection)
    await assert.rejects(a.apiClient.get('/protected'))
    assert.equal(a.useAuthStore.getState().refreshToken, null, 'Explicit invalid refresh ends session')
    assert.equal(tab().useAuthStore.getState().user, null)
  }

  for (const status of [200, 401]) {
    seed()
    const started = deferred(), response = deferred()
    fetchHandler = async (url) => {
      if (url.endsWith('/auth/refresh')) { started.resolve(); return response.promise }
      return json(401)
    }
    const pending = a.apiClient.get('/protected')
    await started.promise
    b.useAuthStore.getState().clearSession()
    response.resolve(json(status, session('new')))
    await assert.rejects(pending)
    assert.equal(a.useAuthStore.getState().refreshToken, null, 'In-flight refresh cannot undo logout in another tab')
  }

  // An old account's pending refresh must neither replace nor clear a new login.
  for (const status of [200, 401]) {
    seed()
    const started = deferred(), response = deferred()
    fetchHandler = async (url) => {
      if (url.endsWith('/auth/refresh')) { started.resolve(); return response.promise }
      return json(401)
    }
    const pending = a.apiClient.get('/protected')
    await started.promise
    b.useAuthStore.getState().setSession({ ...session('other'), user: { id: 'other', role: 'USER' } })
    response.resolve(json(status, session('new')))
    await assert.rejects(pending)
    assert.equal(a.useAuthStore.getState().user.id, 'other')
    assert.equal(a.useAuthStore.getState().refreshToken, 'refresh-other')
  }

  seed()
  const lateResult = deferred()
  fetchHandler = () => lateResult.promise
  const oldResult = a.apiClient.get('/account-results')
  a.useAuthStore.getState().setSession({ ...session('other'), user: { id: 'other', role: 'USER' } })
  lateResult.resolve(json(200, { privateResult: 'learner-only' }))
  await assert.rejects(oldResult, /Account changed/, 'A successful old response must not reach the new account')
  seed()
  const crossTabResult = deferred()
  fetchHandler = () => crossTabResult.promise
  const previousTabRequest = a.apiClient.get('/old-tab-results')
  b.useAuthStore.getState().setSession({ ...session('other'), user: { id: 'other', role: 'USER' } })
  crossTabResult.resolve(json(200, { privateResult: 'learner-only' }))
  await assert.rejects(previousTabRequest, /Account changed/, 'Another tab login invalidates old successful responses before storage events arrive')
  let sent = false
  fetchHandler = async () => { sent = true; return json(200) }
  await assert.rejects(a.apiClient.post('/results', { result: 'old' }, { expectedUserId: 'learner' }), /Account changed/)
  assert.equal(sent, false, 'A delayed mutation may not be sent using the next account token')

  // Stale rewards, token refreshes and another tab must never reduce a saved
  // streak. The protection stays scoped to one account.
  a.useAuthStore.getState().clearSession()
  a.useAuthStore.getState().setSession({ ...session('streak'), user: { id: 'learner', role: 'USER', currentStreak: 37 } })
  a.useAuthStore.getState().updateUserProgress({ currentStreak: 2 })
  assert.equal(a.useAuthStore.getState().user.currentStreak, 37)
  a.useAuthStore.getState().updateUserProgress({ currentStreak: 38 })
  a.useAuthStore.getState().setSession({ ...session('streak-refreshed'), user: { id: 'learner', role: 'USER', currentStreak: 2 } })
  assert.equal(a.useAuthStore.getState().user.currentStreak, 38)
  a.useAuthStore.setState(state => ({ user: { ...state.user, currentStreak: 1 } }))
  assert.equal(a.useAuthStore.getState().user.currentStreak, 38)
  a.useAuthStore.getState().setSession({ ...session('different'), user: { id: 'different', role: 'USER', currentStreak: 1 } })
  assert.equal(a.useAuthStore.getState().user.currentStreak, 1)

  // Worker activation must clean stale assets without navigating any open page.
  const originalWrite = localStorage.setItem
  const originalRead = localStorage.getItem
  seed()
  localStorage.getItem = () => { throw new Error('temporarily blocked') }
  tab()
  localStorage.getItem = originalRead
  assert.equal(tab().useAuthStore.getState().refreshToken, 'refresh-old', 'A failed boot read must not persist a logout')
  localStorage.setItem = (key, value) => {
    if (value.length > 512) throw new Error('QuotaExceededError')
    originalWrite(key, value)
  }
  a.useAuthStore.getState().setSession({ ...session('compact'), user: { id: 'learner', avatarUrl: 'x'.repeat(4000) } })
  assert.equal(tab().useAuthStore.getState().refreshToken, 'refresh-compact', 'Credentials take priority over a large cached avatar')
  localStorage.setItem = originalWrite

  let activate
  let navigated = false
  const restricted = tab()
  restricted.useAuthStore.getState().setSession(session('previous'))
  assert.equal(restricted.isSessionPersisted(), true)
  const write = localStorage.setItem
  localStorage.setItem = () => { throw new Error('QuotaExceededError') }
  restricted.useAuthStore.getState().setSession(session('google'))
  restricted.syncStoredSession()
  assert.equal(restricted.isSessionPersisted(), false)
  assert.equal(restricted.useAuthStore.getState().accessToken, 'access-google')
  localStorage.setItem = write

  // Reload a fresh JS context with the same tab storage. No login is reseeded.
  const tabValues = new Map()
  const storage = {
    getItem: key => tabValues.get(key) ?? null,
    setItem: (key, value) => tabValues.set(key, value),
    removeItem: key => tabValues.delete(key),
  }
  values.clear()
  localStorage.setItem = () => { throw new Error('QuotaExceededError') }
  const login = tab(storage)
  const device = login.deviceIdentity()
  login.useAuthStore.getState().setSession(session('overflow'))
  assert.equal(login.isSessionPersisted(), true)
  const reloaded = tab(storage)
  assert.equal(reloaded.deviceIdentity(), device, 'Reload must not create a second device')
  assert.equal(reloaded.useAuthStore.getState().accessToken, 'access-overflow')
  assert.equal(tab().useAuthStore.getState().user, null, 'Fallback remains private to this tab')
  reloaded.useAuthStore.getState().setSession(session('rotated'))
  assert.equal(tab(storage).useAuthStore.getState().refreshToken, 'refresh-rotated')
  reloaded.useAuthStore.getState().clearSession()
  assert.equal(tab(storage).useAuthStore.getState().user, null, 'Logout clears fallback credentials')
  login.useAuthStore.getState().setSession(session('local'))
  localStorage.setItem = write
  tab().useAuthStore.getState().clearSession()
  assert.equal(tab(storage).useAuthStore.getState().user, null, 'Shared sign-out wins over tab credentials')
  tab().useAuthStore.getState().setSession(session('primary'))
  let reads = 0
  localStorage.getItem = key => {
    if (reads++ === 0) throw new Error('Transient storage read failure')
    return originalRead(key)
  }
  assert.equal(tab(storage).useAuthStore.getState().accessToken, 'access-primary')
  localStorage.getItem = originalRead

  const removed = []
  const caches = { keys: async () => ['profai-app-assets-old', 'unrelated'], delete: async (key) => removed.push(key) }
  vm.runInNewContext(await readFile('public/sw-cleanup.js', 'utf8'), {
    caches, self: { addEventListener: (_event, fn) => { activate = fn }, clients: { matchAll: async () => [{ navigate: () => { navigated = true } }] } },
  })
  let activation
  activate({ waitUntil: (promise) => { activation = promise } })
  await activation
  assert.deepEqual(removed, ['profai-app-assets-old'])
  assert.equal(navigated, false)
  console.log('Auth session regressions and non-disruptive service worker activation passed.')
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
