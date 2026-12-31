import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { after, afterEach, beforeEach, test } from 'node:test'
import express from 'express'
import { OAuth2Client } from 'google-auth-library'

// Set test configuration before loading env.ts. No real database or email calls.
Object.assign(process.env, {
  NODE_ENV: 'test', DATABASE_URL: 'postgresql://test:test@localhost:1/test',
  ACCESS_TOKEN_SECRET: 'test-access-secret-at-least-24-characters',
  REFRESH_TOKEN_SECRET: 'test-refresh-secret-at-least-24-characters',
  RESEND_API_KEY: 'test-email-provider-key',
  GOOGLE_CLIENT_ID: 'test-google-client.apps.googleusercontent.com',
  TELEGRAM_BOT_TOKEN: '12345:test-telegram-bot-token',
})
let codes = []
let users = []
let sent = []
let tokens = []
let sessions = []
let launchGifts = []
let telegramLinkedUserId = null
let providerFails = false
let revoked = false
let googleIdentity = { email: 'learner@gmail.com', email_verified: true, name: 'Learner', picture: 'https://example.com/avatar.png' }
const realVerifyGoogle = OAuth2Client.prototype.verifyIdToken
OAuth2Client.prototype.verifyIdToken = async options => {
  assert.equal(options.audience, 'test-google-client.apps.googleusercontent.com')
  return { getPayload: () => googleIdentity }
}
const matches = (row, where) => Object.entries(where).every(([key, value]) => {
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return (!('gt' in value) || row[key] > value.gt) && (!('lt' in value) || row[key] < value.lt)
  }
  return row[key] === value
})
globalThis.prisma = {
  botClass: { findMany: async () => [] },
  botEnrollment: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
  telegramLink: { findUnique: async ({ where }) => where.chatId === '12345' && telegramLinkedUserId ? { userId: telegramLinkedUserId } : null },
  authVerificationCode: {
    findFirst: async ({ where }) => codes.filter((row) => matches(row, where)).at(-1) ?? null,
    create: async ({ data }) => {
      const row = { id: crypto.randomUUID(), attempts: 0, consumedAt: null, createdAt: new Date(), ...data }
      codes.push(row)
      return row
    },
    deleteMany: async ({ where }) => { codes = codes.filter((row) => !matches(row, where)); return { count: 1 } },
    delete: async ({ where }) => { codes = codes.filter((row) => row.id !== where.id) },
    updateMany: async ({ where, data }) => {
      const rows = codes.filter((row) => matches(row, where))
      for (const row of rows) {
        if (data.attempts) row.attempts += data.attempts.increment
        if (data.consumedAt) row.consumedAt = data.consumedAt
      }
      return { count: rows.length }
    },
  },
  user: {
    findUnique: async ({ where }) => users.find((row) => matches(row, where)) ?? null,
    findUniqueOrThrow: async ({ where }) => {
      const user = users.find((row) => matches(row, where))
      if (!user) throw new Error('Account not found')
      return user
    },
    create: async ({ data }) => {
      const row = { id: crypto.randomUUID(), role: 'USER', xp: 0, level: 1, currentStreak: 0, profile: null, ...data }
      users.push(row)
      return row
    },
    upsert: async ({ where, create }) => users.find((row) => matches(row, where)) ?? globalThis.prisma.user.create({ data: create }),
    update: async ({ where, data }) => Object.assign(users.find((row) => matches(row, where)), data),
  },
  refreshToken: {
    create: async ({ data }) => { const row = { id: crypto.randomUUID(), revokedAt: null, ...data }; tokens.push(row); return row },
    findUnique: async ({ where }) => { const token = tokens.find(row => matches(row, where)); return token ? { ...token, user: users.find(user => user.id === token.userId) } : null },
    update: async ({ where, data }) => Object.assign(tokens.find(row => matches(row, where)), data),
    updateMany: async ({ where, data }) => { revoked = true; const rows = tokens.filter(row => matches(row, where)); rows.forEach(row => Object.assign(row, data)); return { count: rows.length } },
  },
  authSession: {
    findUnique: async ({ where }) => sessions.find(row => matches(row, where)) ?? null,
    findMany: async ({ where }) => sessions.filter(row => matches(row, where)),
    create: async ({ data }) => { const row = { id: crypto.randomUUID(), loginAt: new Date(), lastSeenAt: new Date(), endedAt: null, ...data }; sessions.push(row); return row },
    update: async ({ where, data }) => Object.assign(sessions.find(row => matches(row, where)), data),
    updateMany: async ({ where, data }) => { const rows = sessions.filter(row => matches(row, where)); rows.forEach(row => Object.assign(row, data)); return { count: rows.length } },
  },
  premiumGrant: { findUnique: async () => null },
  billingSubscription: { findMany: async () => [] },
  freeTrial: { findUnique: async () => null },
  launchGift: {
    findUnique: async ({ where }) => launchGifts.find(gift => gift.userId === where.userId) ?? null,
    aggregate: async () => ({ _max: { rank: null } }),
    create: async ({ data }) => { launchGifts.push(data); return data },
  },
  $queryRaw: async () => [],
  $transaction: async (queries) => typeof queries === 'function' ? queries(globalThis.prisma) : Promise.all(queries),
}
const realFetch = globalThis.fetch
globalThis.fetch = async (url, options) => {
  if (url === 'https://api.resend.com/emails') {
    sent.push(JSON.parse(options.body))
    return new Response('{}', { status: providerFails ? 403 : 200 })
  }
  return realFetch(url, options)
}
const { default: router } = await import('../dist/routes/auth.routes.js')
const { env } = await import('../dist/config/env.js')
const { authRateLimit } = await import('../dist/middleware/rateLimit.js')
const { verifyPassword } = await import('../dist/utils/password.js')
const app = express()
app.use(express.json(), router)
const { errorHandler } = await import('../dist/middleware/error.js')
app.use(errorHandler)
const server = await new Promise((resolve) => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)) })
const base = `http://127.0.0.1:${server.address().port}`
const email = 'learner@gmail.com'
async function post(path, body, headers = {}) {
  const response = await realFetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Device-Id': '11111111-1111-4111-8111-111111111111', ...headers }, body: JSON.stringify(body) })
  return { status: response.status, body: response.status === 204 ? null : await response.json() }
}
async function request(purpose = 'SIGN_IN') {
  return post('/verification/request', { email, purpose })
}
const deliveredCode = () => sent.at(-1).subject.match(/^\d{6}/)[0]
beforeEach(() => {
  codes = []; users = []; sent = []; tokens = []; sessions = []; launchGifts = []; revoked = false; providerFails = false
  telegramLinkedUserId = null
  env.RESEND_API_KEY = 'test-email-provider-key'
  authRateLimit.resetKey('127.0.0.1')
  googleIdentity = { email: 'learner@gmail.com', email_verified: true, name: 'Learner', picture: 'https://example.com/avatar.png' }
})
afterEach(() => assert.equal(launchGifts.length, 0, 'Registration and sign-in never reserve automatic Premium gifts'))
after(async () => { globalThis.fetch = realFetch; OAuth2Client.prototype.verifyIdToken = realVerifyGoogle; await new Promise((resolve) => server.close(resolve)) })

function telegramData({ id = 12345, age = 0, rawUser } = {}) {
  const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000) - age), user: rawUser ?? JSON.stringify({ id, first_name: 'Learner' }) })
  const dataCheck = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => `${key}=${value}`).join('\n')
  const secret = crypto.createHmac('sha256', 'WebAppData').update(env.TELEGRAM_BOT_TOKEN).digest()
  params.set('hash', crypto.createHmac('sha256', secret).update(dataCheck).digest('hex'))
  return params.toString()
}

test('Telegram Mini App opens only an explicitly linked account using normal device-bound sessions', async () => {
  const user = await globalThis.prisma.user.create({ data: { email, fullName: 'Linked Learner', passwordHash: 'existing-hash', xp: 725 } })
  telegramLinkedUserId = user.id
  const result = await post('/telegram', { initData: telegramData() })
  assert.equal(result.status, 200)
  assert.equal(result.body.user.id, user.id)
  assert.equal(result.body.user.xp, 725)
  assert.ok(result.body.accessToken && result.body.refreshToken)
  assert.equal(sessions[0].method, 'TELEGRAM')
  assert.equal(tokens[0].sessionId, sessions[0].id)
  assert.equal(users.length, 1, 'Telegram never creates or guesses a website account')
})

test('Telegram rejects unlinked, tampered, expired, future-dated and malformed launch data', async () => {
  const unlinked = await post('/telegram', { initData: telegramData() })
  assert.equal(unlinked.status, 401)
  assert.equal(unlinked.body.code, 'TELEGRAM_NOT_LINKED')
  for (const initData of [telegramData().replace('12345', '99999'), telegramData({ age: 301 }), telegramData({ age: -120 }), telegramData({ rawUser: '{invalid-json' }), telegramData({ id: -1 })]) {
    const result = await post('/telegram', { initData })
    assert.equal(result.status, 401)
    assert.equal(result.body.code, 'INVALID_TELEGRAM_SESSION')
  }
  assert.equal(sessions.length, 0)
  assert.equal(tokens.length, 0)
})

test('Telegram cannot bypass the active-device lock or the three-device limit', async () => {
  const user = await globalThis.prisma.user.create({ data: { email, fullName: 'Linked Learner', passwordHash: 'existing-hash' } })
  telegramLinkedUserId = user.id
  const device = number => ({ 'X-Device-Id': `${number}${'1'.repeat(7)}-1111-4111-8111-111111111111` })
  assert.equal((await post('/telegram', { initData: telegramData() }, device(1))).status, 200)
  assert.equal((await post('/telegram', { initData: telegramData() }, device(2))).body.code, 'ACCOUNT_IN_USE')
  for (const number of [2, 3]) {
    sessions.forEach(row => { row.usageUntil = new Date(0) })
    assert.equal((await post('/telegram', { initData: telegramData() }, device(number))).status, 200)
  }
  sessions.forEach(row => { row.usageUntil = new Date(0) })
  const fourth = await post('/telegram', { initData: telegramData() }, device(4))
  assert.equal(fourth.status, 403)
  assert.equal(fourth.body.code, 'DEVICE_LIMIT_REACHED')
  assert.equal(tokens.length, 3, 'Denied devices never receive tokens')
})

test('Google quick signup creates a Gmail account without a password and reuses it on return', async () => {
  const first = await post('/google', { idToken: 'verified-test-token', allowCreate: true })
  assert.equal(first.status, 201)
  assert.equal(first.body.isNewUser, true)
  assert.ok(first.body.accessToken)
  assert.equal(first.body.user.passwordHash, undefined)
  assert.equal(users.length, 1)
  users[0].xp = 450
  const second = await post('/google', { idToken: 'verified-test-token', allowCreate: true })
  assert.equal(second.status, 200)
  assert.equal(second.body.isNewUser, false)
  assert.equal(second.body.user.id, first.body.user.id)
  assert.equal(second.body.user.xp, 450)
  assert.equal(users.length, 1)
})

test('Google uses the existing password/code account and preserves its saved identity', async () => {
  const user = await globalThis.prisma.user.create({ data: { email, fullName: 'Existing Learner', passwordHash: 'existing-hash', xp: 725, profile: { onboardingCompletedAt: new Date() } } })
  const result = await post('/google', { idToken: 'verified-test-token', allowCreate: true })
  assert.equal(result.status, 200)
  assert.equal(result.body.user.id, user.id)
  assert.equal(result.body.user.xp, 725)
  assert.equal(result.body.user.fullName, 'Existing Learner')
  assert.equal(result.body.user.onboardingCompleted, true)
  assert.equal(users[0].passwordHash, 'existing-hash')
  assert.equal(users.length, 1)
})

test('Google rejects unverified identities and restricts new accounts to Gmail', async () => {
  googleIdentity.email_verified = false
  assert.equal((await post('/google', { idToken: 'unverified-test-token' })).status, 401)
  googleIdentity.email_verified = true
  googleIdentity.email = 'learner@company.example'
  const rejected = await post('/google', { idToken: 'verified-test-token' })
  assert.equal(rejected.status, 400)
  assert.equal(rejected.body.code, 'GMAIL_REQUIRED')
  assert.equal(users.length, 0)
  // Existing Google identities remain accessible after the migration.
  const existing = await globalThis.prisma.user.create({ data: { email: googleIdentity.email, fullName: 'Existing Learner' } })
  const result = await post('/google', { idToken: 'verified-test-token' })
  assert.equal(result.status, 200)
  assert.equal(result.body.user.id, existing.id)
})

test('email is delivered through provider, stored hashed, and never returned to browser', async () => {
  await globalThis.prisma.user.create({ data: { email, fullName: 'Learner' } })
  const result = await request()
  assert.equal(result.status, 202)
  assert.equal(result.body.delivered, true)
  assert.equal(result.body.developmentCode, undefined)
  assert.deepEqual(sent[0].to, [email])
  assert.match(sent[0].from, /^Ivygoo </)
  assert.notEqual(codes[0].codeHash, deliveredCode())
  assert.equal(codes[0].codeHash.length, 64)
  assert.equal((await request()).status, 429)
})

test('verified new Gmail creates one account through the create-account flow', async () => {
  await request('REGISTER')
  const body = { email, verificationCode: deliveredCode() }
  const result = await post('/email/register', body)
  assert.equal(result.status, 201)
  assert.equal(users.length, 1)
  assert.equal(result.body.user.onboardingCompleted, false)
  assert.ok(result.body.accessToken)
  assert.ok(result.body.refreshToken)
  assert.equal(result.body.user.passwordHash, undefined)
  assert.equal((await post('/email/register', body)).status, 409)
  assert.equal(tokens.length, 1)
})

test('both entry flows create a new account only after Gmail code verification', async () => {
  const response = await request()
  assert.equal(response.status, 202)
  assert.equal(sent.length, 1)
  assert.equal(users.length, 0)
  const code = deliveredCode()
  const wrong = code === '000000' ? '000001' : '000000'
  assert.equal((await post('/email/login', { email, verificationCode: wrong })).status, 400)
  assert.equal(users.length, 0)
  const result = await post('/email/login', { email, verificationCode: code })
  assert.equal(result.status, 200)
  assert.equal(result.body.isNewUser, true)
  assert.equal(users.length, 1)
  assert.ok(result.body.accessToken)
  assert.equal(result.body.user.passwordHash, undefined)
  assert.equal((await post('/email/login', { email, verificationCode: code })).status, 400)
  assert.equal(users.length, 1)
})

test('new and existing access only accepts personal Gmail addresses', async () => {
  assert.equal((await post('/verification/request', { email: 'learner@example.com', purpose: 'SIGN_IN' })).status, 400)
  assert.equal((await post('/email/login', { email: 'learner@example.com', verificationCode: '123456' })).status, 400)
  assert.equal(sent.length, 0)
  assert.equal(users.length, 0)
})

test('existing account identity and progress survive code sign-in', async () => {
  const user = await globalThis.prisma.user.create({ data: { email, fullName: 'Learner', passwordHash: 'existing-password-hash', xp: 450, profile: { onboardingCompletedAt: new Date() } } })
  await request()
  const result = await post('/email/login', { email, verificationCode: deliveredCode() })
  assert.equal(result.status, 200)
  assert.equal(result.body.user.id, user.id)
  assert.equal(result.body.user.xp, 450)
  assert.equal(result.body.user.onboardingCompleted, true)
  assert.equal(result.body.isNewUser, false)
  assert.equal(users[0].passwordHash, 'existing-password-hash')
  assert.equal(users.length, 1)
})

test('concurrent verification admits only one session', async () => {
  await globalThis.prisma.user.create({ data: { email, fullName: 'Learner' } })
  await request()
  const body = { email, verificationCode: deliveredCode() }
  const results = await Promise.all([post('/email/login', body), post('/email/login', body)])
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400])
  assert.equal(tokens.length, 1)
})

test('five wrong codes lock the challenge, including a subsequent correct code', async () => {
  await globalThis.prisma.user.create({ data: { email, fullName: 'Learner' } })
  await request()
  const correct = deliveredCode()
  const wrong = correct === '000000' ? '000001' : '000000'
  for (let index = 0; index < 5; index++) assert.equal((await post('/email/login', { email, verificationCode: wrong })).status, 400)
  const result = await post('/email/login', { email, verificationCode: correct })
  assert.equal(result.body.code, 'CODE_LOCKED')
  assert.equal(users.length, 1)
})

test('expired and wrong-purpose codes are rejected', async () => {
  await request('REGISTER')
  await globalThis.prisma.user.create({ data: { email, fullName: 'Learner' } })
  assert.equal((await post('/email/login', { email, verificationCode: deliveredCode() })).status, 400)
  codes[0].purpose = 'SIGN_IN'
  codes[0].expiresAt = new Date(0)
  const result = await post('/email/login', { email, verificationCode: deliveredCode() })
  assert.equal(result.body.code, 'CODE_EXPIRED')
})

test('resending invalidates the previous challenge', async () => {
  await globalThis.prisma.user.create({ data: { email, fullName: 'Learner' } })
  await request()
  const previousId = codes[0].id
  codes[0].createdAt = new Date(Date.now() - 61_000)
  assert.equal((await request()).status, 202)
  assert.equal(codes.length, 1)
  assert.notEqual(codes[0].id, previousId)
})

test('missing configuration and provider failures never report success', async () => {
  env.RESEND_API_KEY = ''
  assert.equal((await request()).body.code, 'EMAIL_NOT_CONFIGURED')
  assert.equal(sent.length, 0)
  env.RESEND_API_KEY = 'test-email-provider-key'
  providerFails = true
  await globalThis.prisma.user.create({ data: { email, fullName: 'Learner' } })
  assert.equal((await request()).body.code, 'EMAIL_DELIVERY_FAILED')
  assert.equal(codes.length, 0)
})

test('registration requires its emailed code and creates a usable password', async () => {
  await request('REGISTER')
  const result = await post('/register', { email, verificationCode: deliveredCode(), password: 'new-password-123' })
  assert.equal(result.status, 201)
  assert.equal(await verifyPassword('new-password-123', users[0].passwordHash), true)
  assert.equal(result.body.user.nickname, null)
  const login = await post('/login', { email, password: 'new-password-123' })
  assert.equal(login.status, 200)
  assert.equal(login.body.user.id, result.body.user.id)
  assert.ok(login.body.accessToken)
  assert.equal((await post('/login', { email, password: 'wrong-password-123' })).status, 401)
  assert.equal((await request('REGISTER')).body.code, 'ACCOUNT_EXISTS')
})

test('password recovery changes password, revokes refresh sessions, and rejects replay', async () => {
  await globalThis.prisma.user.create({ data: { email, fullName: 'Learner' } })
  await request('RESET_PASSWORD')
  const body = { email, verificationCode: deliveredCode(), newPassword: 'replacement-password-123' }
  assert.equal((await post('/password/reset', body)).status, 200)
  assert.equal(await verifyPassword(body.newPassword, users[0].passwordHash), true)
  assert.equal(revoked, true)
  assert.equal((await post('/password/reset', body)).status, 400)
})

test('unknown recovery email has a generic response and creates no account', async () => {
  assert.equal((await request('RESET_PASSWORD')).status, 200)
  assert.equal(sent.length, 0)
  assert.equal(users.length, 0)
})

test('successful sign-ins track browser profiles; rotations and heartbeat do not add sign-ins', async () => {
  const device = '11111111-1111-4111-8111-111111111111'
  const headers = { 'X-Device-Id': device, 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0' }
  await request('REGISTER')
  const registered = await post('/register', { email, verificationCode: deliveredCode(), password: 'new-password-123' }, headers)
  assert.equal(registered.status, 201)
  const login = await post('/login', { email, password: 'new-password-123' }, headers)
  assert.equal(login.status, 200)
  assert.equal(sessions.length, 2)
  assert.equal(new Set(sessions.map(row => row.deviceId)).size, 1)
  assert.equal(sessions[1].method, 'PASSWORD')
  const rotated = await post('/refresh', { refreshToken: login.body.refreshToken }, headers)
  assert.equal(rotated.status, 200)
  assert.equal(sessions.length, 2)
  assert.equal(tokens.at(-1).sessionId, sessions[1].id)
  assert.equal((await post('/refresh', { refreshToken: login.body.refreshToken }, headers)).status, 401)
  sessions[1].lastSeenAt = new Date(0)
  const auth = { ...headers, Authorization: `Bearer ${rotated.body.accessToken}` }
  assert.equal((await post('/activity/heartbeat', {}, auth)).status, 204)
  assert.ok(sessions[1].lastSeenAt.getTime() > 0)
  assert.equal(sessions.length, 2)
  assert.equal((await post('/logout', { refreshToken: rotated.body.refreshToken }, auth)).status, 204)
  assert.ok(sessions[1].endedAt)
  const ended = sessions[1].lastSeenAt
  await post('/activity/heartbeat', {}, auth)
  assert.equal(sessions[1].lastSeenAt, ended, 'Logged-out sessions cannot become online again')
  await post('/login', { email, password: 'new-password-123' }, { ...headers, 'X-Device-Id': '22222222-2222-4222-8222-222222222222' })
  assert.equal(new Set(sessions.map(row => row.deviceId)).size, 2)
  const before = sessions.length
  await post('/login', { email, password: 'wrong-password-123' }, headers)
  assert.equal(sessions.length, before, 'Failed sign-ins do not create history')
  codes = []
  await request('RESET_PASSWORD')
  await post('/password/reset', { email, verificationCode: deliveredCode(), newPassword: 'replacement-password-123' })
  assert.ok(sessions.every(row => row.endedAt), 'Password reset marks every device session offline')
})


test('three devices can sign in; fourth is blocked for password and email code; logout frees a slot', async () => {
  await request('REGISTER')
  const credentials = { email, password: 'new-password-123' }
  const deviceHeaders = number => ({ 'X-Device-Id': `${number}${'1'.repeat(7)}-1111-4111-8111-111111111111` })
  const first = await post('/register', { ...credentials, verificationCode: deliveredCode() }, deviceHeaders(1))
  assert.equal(first.status, 201)
  for (const number of [2, 3]) {
    sessions.forEach(row => { row.usageUntil = new Date(0) })
    assert.equal((await post('/login', credentials, deviceHeaders(number))).status, 200)
  }
  const tokenCount = tokens.length
  const fourth = await post('/login', credentials, deviceHeaders(4))
  assert.equal(fourth.status, 403)
  assert.equal(fourth.body.code, 'DEVICE_LIMIT_REACHED')
  assert.match(fourth.body.message, /3 devices/)
  assert.equal(tokens.length, tokenCount)
  assert.equal(sessions.length, 3)
  codes = []; sent = []
  await request('SIGN_IN')
  const emailAttempt = await post('/email/login', { email, verificationCode: deliveredCode() }, deviceHeaders(4))
  assert.equal(emailAttempt.status, 403)
  assert.equal(emailAttempt.body.code, 'DEVICE_LIMIT_REACHED')
  sessions.forEach(row => { row.usageUntil = new Date(0) })
  const repeated = await post('/login', credentials, deviceHeaders(1))
  assert.equal(repeated.status, 200, 'Known device remains allowed at capacity')
  const auth = { ...deviceHeaders(1), Authorization: `Bearer ${repeated.body.accessToken}` }
  assert.equal((await post('/logout', { refreshToken: repeated.body.refreshToken }, auth)).status, 204)
  assert.ok(sessions.filter(row => row.deviceId === deviceHeaders(1)['X-Device-Id']).every(row => row.endedAt))
  assert.equal((await post('/refresh', { refreshToken: first.body.refreshToken }, deviceHeaders(1))).status, 401)
  assert.equal((await post('/activity/heartbeat', {}, { ...deviceHeaders(1), Authorization: `Bearer ${first.body.accessToken}` })).status, 401)
  assert.equal((await post('/login', credentials, deviceHeaders(4))).status, 200)
})

test('a lost refresh response can be recovered only by the same request and device while its replacement remains active', async () => {
  await request('REGISTER')
  const first = await post('/register', { email, password: 'new-password-123', verificationCode: deliveredCode() })
  const body = { refreshToken: first.body.refreshToken, requestId: crypto.randomUUID() }
  const rotated = await post('/refresh', body)
  assert.equal(rotated.status, 200)
  const expiry = sessions[0].expiresAt.getTime()
  assert.equal((await post('/refresh', { refreshToken: body.refreshToken })).status, 401)
  assert.equal((await post('/refresh', { ...body, requestId: crypto.randomUUID() })).status, 401)
  assert.equal((await post('/refresh', body, { 'X-Device-Id': '22222222-2222-4222-8222-222222222222' })).status, 401)
  const recovered = await post('/refresh', body)
  assert.equal(recovered.status, 200)
  assert.equal(recovered.body.refreshToken, rotated.body.refreshToken)
  assert.equal(tokens.length, 2)
  assert.equal(sessions[0].expiresAt.getTime(), expiry)
  const now = Date.now
  try {
    Date.now = () => now() + 301_000
    assert.equal((await post('/refresh', body)).status, 401, 'A retry outside the five-minute recovery window is rejected')
  } finally {
    Date.now = now
  }
  const next = { refreshToken: recovered.body.refreshToken, requestId: crypto.randomUUID() }
  const current = await post('/refresh', next)
  assert.equal(current.status, 200)
  assert.equal((await post('/refresh', body)).status, 401, 'A newer rotation ends recovery')
  assert.equal((await post('/logout', { refreshToken: current.body.refreshToken })).status, 204)
  assert.equal((await post('/refresh', next)).status, 401, 'Sign-out ends recovery')
})

test('refresh cannot move a session to another device; expired sessions do not occupy slots', async () => {
  await request('REGISTER')
  const credentials = { email, password: 'new-password-123' }
  const header = number => ({ 'X-Device-Id': `${number}${'2'.repeat(7)}-2222-4222-8222-222222222222` })
  const first = await post('/register', { ...credentials, verificationCode: deliveredCode() }, header(1))
  assert.equal((await post('/refresh', { refreshToken: first.body.refreshToken }, header(4))).body.code, 'SESSION_DEVICE_MISMATCH')
  assert.equal((await post('/refresh', { refreshToken: first.body.refreshToken }, header(1))).status, 200)
  for (const number of [2, 3]) {
    sessions.forEach(row => { row.usageUntil = new Date(0) })
    assert.equal((await post('/login', credentials, header(number))).status, 200)
  }
  sessions.filter(row => row.deviceId === header(1)['X-Device-Id']).forEach(row => { row.expiresAt = new Date(0) })
  sessions.forEach(row => { row.usageUntil = new Date(0) })
  assert.equal((await post('/login', credentials, header(4))).status, 200)
})

test('active device blocks password, email login, restored heartbeat and refresh without interrupting the first device', async () => {
  await request('REGISTER')
  const credentials = { email, password: 'new-password-123' }
  const device = number => ({ 'X-Device-Id': `${number}${'1'.repeat(7)}-1111-4111-8111-111111111111` })
  const first = await post('/register', { ...credentials, verificationCode: deliveredCode() }, device(1))
  const auth = (result, number) => ({ ...device(number), Authorization: `Bearer ${result.body.accessToken}` })
  assert.equal((await post('/login', credentials, device(2))).body.code, 'ACCOUNT_IN_USE')
  codes = []; sent = []
  await request('SIGN_IN')
  assert.equal((await post('/email/login', { email, verificationCode: deliveredCode() }, device(2))).body.code, 'ACCOUNT_IN_USE')
  assert.equal(sessions.length, 1)
  assert.equal(tokens.length, 1)
  assert.equal((await post('/activity/heartbeat', {}, auth(first, 1))).status, 204)
  // Going offline releases usage, while keeping this browser signed in.
  sessions[0].usageUntil = new Date(0)
  const second = await post('/login', credentials, device(2))
  assert.equal(second.status, 200)
  const tokenCount = tokens.length
  assert.equal((await post('/refresh', { refreshToken: first.body.refreshToken }, device(1))).body.code, 'ACCOUNT_IN_USE')
  assert.equal(tokens.length, tokenCount, 'Denied refresh does not rotate or revoke the saved token')
  assert.equal(tokens[0].revokedAt, null)
  assert.equal((await post('/activity/heartbeat', {}, auth(first, 1))).body.code, 'ACCOUNT_IN_USE')
  assert.equal((await post('/logout', { refreshToken: second.body.refreshToken }, auth(first, 1))).body.code, 'SESSION_DEVICE_MISMATCH', 'Blocked device cannot sign out the active device')
  assert.equal((await post('/logout', { refreshToken: first.body.refreshToken }, { ...device(1), Authorization: 'Bearer expired-access-token' })).status, 204, 'Blocked device can sign out itself even after its access token expires')
  assert.equal((await post('/activity/heartbeat', {}, auth(second, 2))).status, 204)
  assert.equal((await post('/logout', { refreshToken: second.body.refreshToken }, auth(second, 2))).status, 204)
  assert.equal((await post('/login', credentials, device(3))).status, 200, 'Logout releases usage immediately')
})
