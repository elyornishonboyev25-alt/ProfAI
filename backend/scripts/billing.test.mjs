import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, createHmac } from 'node:crypto'
import { BILLING_PRODUCTS, PLAN_QUOTAS, PLAN_MONTHLY_USD, GROUP_MONTHLY_USD, billingProduct, extendBillingExpiry } from '../dist/utils/billingCatalog.js'
process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test'
process.env.ACCESS_TOKEN_SECRET ||= 'billing-test-access-secret-only'
process.env.REFRESH_TOKEN_SECRET ||= 'billing-test-refresh-secret-only'
process.env.TELEGRAM_BOT_TOKEN ||= '123456:billing-test-token'
const { prisma } = await import('../dist/lib/prisma.js')
const { env } = await import('../dist/config/env.js')
const { accountOverview, unlockResource, accessStatus, withStudyAccess, fulfillPayment, requireTeacherPlan, requireClassPlan } = await import('../dist/services/billing.service.js')
const { describeAccess, resolveAccountAccess } = await import('../dist/utils/accessEntitlement.js')
const { verifyInitData, WHEEL_BLOCK, spinWindowMs, isWheelTester, testSpin } = await import('../dist/services/wheel.service.js')
const { clickSignature, verifyStripeSignature } = await import('../dist/services/paymentProviders.service.js')
const { paymentCallbacks, stripeCallback } = await import('../dist/routes/paymentCallbacks.routes.js')
const { default: express } = await import('express')
const { parseDollarRate, createPaymentQuote, verifyPaymentQuote, dollarRate } = await import('../dist/services/billingQuote.service.js')
let state
function reset() { state = { subscriptions: [], order: null, role: 'USER', email: 'ordinary@example.com', nickname: null, grant: null, usage: {}, unlocks: [] } }
reset()
const usageKey = where => `${where.userId_feature_period.feature}:${where.userId_feature_period.period}`
const tx = {
  botEnrollment: { findMany: async () => [] },
  premiumEvent: { create: async ({ data }) => data },
  $queryRaw: async () => [],
  user: { findUnique: async () => ({ fullName: 'Test admin', email: 'test-admin@example.test' }), findUniqueOrThrow: async () => ({ id: 'u', role: state.role, email: state.email, nickname: state.nickname }) },
  premiumGrant: { findUnique: async () => state.grant },
  billingSubscription: {
    findMany: async ({ where }) => state.subscriptions.filter(sub => sub.startsAt <= where.startsAt.lte && sub.expiresAt > where.expiresAt.gt),
    findUnique: async ({ where }) => state.subscriptions.find(sub => sub.audience === where.userId_audience.audience) ?? null,
    upsert: async ({ where, create, update }) => {
      const existing = state.subscriptions.find(sub => sub.audience === where.userId_audience.audience)
      if (existing) return Object.assign(existing, update)
      const created = { startsAt: new Date(0), ...create }
      state.subscriptions.push(created)
      return created
    },
  },
  featureUsage: {
    findMany: async ({ where }) => Object.entries(state.usage).filter(([key]) => key.endsWith(`:${where.period}`)).map(([key, count]) => ({ feature: key.split(':')[0], count })),
    findUnique: async ({ where }) => state.usage[usageKey(where)] === undefined ? null : { count: state.usage[usageKey(where)] },
    upsert: async ({ where }) => { const key = usageKey(where); state.usage[key] = (state.usage[key] ?? 0) + 1; return { count: state.usage[key] } },
    updateMany: async ({ where }) => { const key = `${where.feature}:${where.period}`; if (!state.usage[key]) return { count: 0 }; state.usage[key]--; return { count: 1 } },
  },
  resourceUnlock: {
    findUnique: async ({ where }) => state.unlocks.includes(where.userId_resource_period.resource) ? { resource: where.userId_resource_period.resource } : null,
    upsert: async ({ where }) => { if (!state.unlocks.includes(where.userId_resource_period.resource)) state.unlocks.push(where.userId_resource_period.resource); return {} },
  },
  wheelSpin: { updateMany: async () => ({ count: 1 }) },
  paymentRequest: {
    findUnique: async ({ where }) => state.order && (where.id === state.order.id || where.providerId === state.order.providerId) ? { ...state.order } : null,
    findUniqueOrThrow: async args => { const order = await tx.paymentRequest.findUnique(args); assert.ok(order); return order },
    update: async ({ data }) => { Object.assign(state.order, data); return { ...state.order } },
    updateMany: async ({ where, data }) => { if (!(where.status.in ?? [where.status]).includes(state.order.status)) return { count: 0 }; Object.assign(state.order, data); return { count: 1 } },
  },
}
let queue = Promise.resolve()
prisma.$transaction = work => {
  const result = queue.then(async () => { const before = structuredClone(state); try { return await work(tx) } catch (error) { state = before; throw error } })
  queue = result.catch(() => {}); return result
}
for (const model of ['botEnrollment', 'user', 'premiumGrant', 'billingSubscription', 'featureUsage', 'resourceUnlock']) Object.assign(prisma[model], tx[model])
const active = audience => ({ audience, startsAt: new Date(Date.now() - 60000), expiresAt: new Date(Date.now() + 60000) })

test('Pro and Max have fixed period prices and savings based on their current monthly prices', () => {
  assert.equal(billingProduct('PRO_1').amountUsd, 599)
  assert.equal(billingProduct('MAX_1').amountUsd, 1199)
  assert.equal(billingProduct('PRO_3').amountUsd, 1599)
  assert.equal(billingProduct('MAX_3').amountUsd, 2999)
  assert.equal(billingProduct('PRO_12').amountUsd, 5499)
  assert.equal(billingProduct('MAX_12').amountUsd, 10999)
  assert.deepEqual(BILLING_PRODUCTS.map(product => product.discount), [0, 11, 23.5, 0, 16.6, 23.6])
  assert.equal(PLAN_MONTHLY_USD.PRO, billingProduct('PRO_1').amountUsd)
  assert.equal(PLAN_MONTHLY_USD.MAX, billingProduct('MAX_1').amountUsd)
  assert.deepEqual(GROUP_MONTHLY_USD, { PRO: 499, MAX: 999 })
  for (const retired of ['STUDENT_1', 'TEACHER_1', 'LEARNER_1', 'COINS_150']) assert.equal(billingProduct(retired), undefined)
  assert.equal(BILLING_PRODUCTS.length, 6)
  assert.equal(extendBillingExpiry(1, null, new Date('2027-01-31T12:00:00Z')).toISOString(), '2027-02-28T12:00:00.000Z')
})
test('every account starts on the permanent Free plan; retired trials no longer grant access', async () => {
  reset()
  const overview = await accountOverview('u')
  assert.equal(overview.access.tier, 'FREE')
  assert.equal(overview.access.active, false)
  assert.equal((await accessStatus('u', 'test', 'test:reading:reading-roadmap-full-1')).unlocked, true)
  const trial = { plan: 'TRIAL_7', source: 'WELCOME', startsAt: new Date(Date.now() - 1000), expiresAt: new Date(Date.now() + 86400000) }
  assert.equal(describeAccess(trial).tier, 'FREE')
  assert.equal(describeAccess(trial).active, false)
})
test('Free access allows IELTS first five, SAT Full Mock 1–25 and all three December predictions without attempt quotas', async () => {
  reset()
  for (let i = 1; i <= 5; i++) {
    for (const [skill, id] of [['reading', `reading-roadmap-full-${i}`], ['listening', `ielts-listening-${i}`], ['writing', `writing-full-${i}`], ['speaking', `speaking-full-${i}`], ['sat', String(i)]]) {
      const resource = `test:${skill}:${id}`
      assert.equal((await accessStatus('u', 'test', resource)).unlocked, true)
      await unlockResource('u', 'test', resource)
      await unlockResource('u', 'test', resource)
    }
    await unlockResource('u', 'mock', `mock:ielts:full-mock-${i}`)
    await unlockResource('u', 'mock', `mock:sat:${i}`)
  }
  for (const i of [...Array.from({ length: 20 }, (_, index) => index + 6), 41, 42, 43]) {
    for (const [feature, resource] of [['mock', `mock:sat:${i}`], ['test', `test:sat:${i}`], ['test', `test:sat:${i}:math`], ['test', `test:sat:${i}:reading-writing`]]) {
      assert.equal((await accessStatus('u', feature, resource)).unlocked, true)
      await unlockResource('u', feature, resource)
      await unlockResource('u', feature, resource)
    }
  }
  state.unlocks.push('test:listening:ielts-listening-6')
  for (const resource of ['test:reading:reading-roadmap-full-6', 'test:listening:ielts-listening-6', 'test:writing:writing-full-6', 'test:speaking:speaking-full-6', 'test:sat:26:math', 'test:sat:26:reading-writing', 'test:sat:44', 'test:sat:0', 'test:sat:01', 'test:sat:25a', 'test:sat:041']) await assert.rejects(unlockResource('u', 'test', resource), e => e.code === 'PREMIUM_REQUIRED')
  for (const resource of ['mock:ielts:full-mock-6', 'mock:sat:26', 'mock:sat:44', 'mock:sat:0', 'mock:sat:01', 'mock:sat:25a', 'mock:sat:041']) await assert.rejects(unlockResource('u', 'mock', resource), e => e.code === 'PREMIUM_REQUIRED')
  assert.deepEqual(state.usage, {}, 'catalog practice does not spend a monthly attempt quota')
  await unlockResource('u', 'podcast', 'podcast:abcdefghijk')
  await unlockResource('u', 'shadowing', 'shadowing:abcdefghijk')
  assert.deepEqual(state.usage, {}, 'academic media remains unlimited on Free')
})
test('Free AI allowances run out without calling the provider, and failed calls are refunded', async () => {
  reset()
  let called = false
  await assert.rejects(withStudyAccess('u', 'voice', async () => { called = true }), e => e.code === 'PREMIUM_REQUIRED')
  assert.equal(called, false)
  for (let i = 0; i < 50; i++) assert.equal(await withStudyAccess('u', 'ai', async () => 'reply'), 'reply')
  await assert.rejects(withStudyAccess('u', 'ai', async () => { called = true }), e => e.code === 'PREMIUM_REQUIRED')
  assert.equal(called, false, 'exhaustion blocks the provider before generation')
  await assert.rejects(withStudyAccess('u', 'writing', async () => { throw new Error('provider down') }), /provider down/)
  await assert.rejects(requireClassPlan('u'), e => e.code === 'CLASS_PLAN_REQUIRED')
  await assert.rejects(requireTeacherPlan('u'), e => e.code === 'TEACHER_PLAN_REQUIRED')
})
test('Writing and Speaking assessment stays included after old quotas and text AI are exhausted', async () => {
  for (const tier of ['FREE', 'PRO', 'MAX']) {
    reset()
    if (tier !== 'FREE') state.subscriptions = [active(tier)]
    const period = new Date().toISOString().slice(0, 7)
    state.usage = { [`ai:${period}`]: PLAN_QUOTAS[tier].ai, [`writing:${period}`]: 500, [`speaking:${period}`]: 500 }
    const before = structuredClone(state.usage)
    for (const feature of ['writing', 'speaking']) {
      assert.equal(PLAN_QUOTAS[tier][feature], null)
      for (let i = 0; i < 6; i++) assert.equal(await withStudyAccess('u', feature, async () => 'assessed'), 'assessed')
      await assert.rejects(withStudyAccess('u', feature, async () => { throw new Error('assessment unavailable') }), /assessment unavailable/)
    }
    assert.deepEqual(state.usage, before, 'included assessment never spends or refunds text AI or historical assessment counters')
    assert.equal((await accessStatus('u', 'test', 'test:writing:writing-full-6')).unlocked, tier !== 'FREE', 'paid catalog access still applies')
  }
})
test('Pro opens unlimited tests and classes; Max also creates classes; the best active plan wins', async () => {
  reset(); state.subscriptions = [active('PRO')]
  assert.equal((await accountOverview('u')).access.tier, 'PRO')
  assert.equal((await accessStatus('u', 'test', 'test:sat:1')).unlocked, true)
  await unlockResource('u', 'mock', 'mock:sat:26')
  await unlockResource('u', 'mock', 'mock:ielts:full-mock-30')
  await requireClassPlan('u')
  await assert.rejects(requireTeacherPlan('u'), e => e.code === 'TEACHER_PLAN_REQUIRED')
  state.subscriptions.push(active('MAX'))
  assert.equal((await accountOverview('u')).access.tier, 'MAX')
  await requireTeacherPlan('u')
  await unlockResource('u', 'mock', 'mock:sat:unlimited')
  state.subscriptions = [{ ...active('MAX'), expiresAt: new Date(Date.now() - 1) }]
  assert.equal((await accountOverview('u')).access.tier, 'FREE')
})
test('earlier Student and Teacher subscriptions and unlimited grants keep their access', async () => {
  reset(); state.subscriptions = [active('STUDENT')]
  assert.equal((await accountOverview('u')).access.tier, 'PRO')
  state.subscriptions = [active('TEACHER')]
  assert.equal((await accountOverview('u')).access.tier, 'MAX')
  state.subscriptions = []
  state.grant = { plan: 'UNLIMITED', source: 'SELECTED_ACCESS', startsAt: new Date(Date.now() - 1000), expiresAt: null }
  assert.equal((await accountOverview('u')).access.kind, 'UNLIMITED')
  await requireTeacherPlan('u'); await requireClassPlan('u')
  assert.equal(resolveAccountAccess(null, true, [], new Date()).tier, 'MAX')
})
test('replayed payment fulfillment extends a subscription exactly once', async () => {
  reset()
  const product = billingProduct('MAX_1')
  state.order = { id: 'order-1', userId: 'u', ...product, plan: product.code, status: 'PENDING', wheelSpinId: null }
  const stale = { ...state.order }
  const results = await Promise.all(Array.from({ length: 4 }, () => prisma.$transaction(tx => fulfillPayment(tx, stale, 'TEST'))))
  assert.equal(results.filter(Boolean).length, 1)
  assert.equal(state.subscriptions.length, 1)
  assert.equal(state.subscriptions[0].audience, 'MAX')
})
test('wheel blocks hold exactly one 50% prize per ten spins and the jackpot lasts ten minutes', () => {
  const counts = WHEEL_BLOCK.reduce((all, percent) => ({ ...all, [percent]: (all[percent] ?? 0) + 1 }), {})
  assert.deepEqual(counts, { 50: 1, 25: 1, 20: 1, 15: 4, 10: 2, 5: 1 })
  assert.equal(spinWindowMs(50), 10 * 60_000)
})
test('only listed testers get the no-save wheel test mode', () => {
  env.WHEEL_TESTERS = 'nishonboyv7'
  assert.equal(isWheelTester({ id: 1, username: 'NishonboyV7' }), true)
  assert.equal(isWheelTester({ id: 2, username: 'someone_else' }), false)
  assert.equal(isWheelTester({ id: 3 }), false)
  for (let i = 0; i < 50; i++) assert.ok(WHEEL_BLOCK.includes(testSpin().percent))
})
test('Mini App launch data must carry a valid Telegram signature', () => {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), query_id: 'q', user: JSON.stringify({ id: 42 }) })
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n')
  const secret = createHmac('sha256', 'WebAppData').update(token).digest()
  params.set('hash', createHmac('sha256', secret).update(check).digest('hex'))
  assert.equal(verifyInitData(params.toString()).id, 42)
  params.set('user', JSON.stringify({ id: 43 }))
  assert.throws(() => verifyInitData(params.toString()), e => e.code === 'INVALID_TELEGRAM_SESSION')
})
test('UZS checkout converts the complete USD invoice and binds the displayed amount for 15 minutes', () => {
  const now = Date.parse('2026-10-06T09:00:00Z')
  const rate = parseDollarRate([{ Ccy: 'USD', Nominal: '1', Rate: '13100.00', Date: '06.10.2026' }], now)
  for (const product of BILLING_PRODUCTS) {
    const quote = createPaymentQuote(product, rate, now)
    assert.equal(quote.amountUzs, Math.round(product.amountUsd * 13100 / 100))
    assert.equal(verifyPaymentQuote(quote.token, product, now + 899999).amountUzs, quote.amountUzs)
    assert.throws(() => verifyPaymentQuote(quote.token, product, now + 900000), error => error.code === 'QUOTE_EXPIRED')
    assert.throws(() => verifyPaymentQuote(quote.token, { ...product, amountUsd: product.amountUsd + 1 }, now), error => error.code === 'QUOTE_EXPIRED')
    assert.throws(() => verifyPaymentQuote(quote.token + 'x', product, now), error => error.code === 'QUOTE_EXPIRED')
  }
  const max = billingProduct('MAX_1')
  const quote = createPaymentQuote(max, rate, now)
  assert.equal(quote.amountUzs, 157069)
  assert.throws(() => verifyPaymentQuote(quote.token, billingProduct('PRO_1'), now), error => error.code === 'QUOTE_EXPIRED')
  const [payload, signature] = quote.token.split('.')
  const forged = JSON.parse(Buffer.from(payload, 'base64url').toString()); forged.amountUzs = 1
  assert.throws(() => verifyPaymentQuote(Buffer.from(JSON.stringify(forged)).toString('base64url') + '.' + signature, max, now), error => error.code === 'QUOTE_EXPIRED')
  for (const change of [{ Rate: 'NaN' }, { Nominal: '0' }, { Date: '01.09.2026' }, { Date: '07.10.2026' }, { Date: '31.02.2026' }]) {
    assert.throws(() => parseDollarRate([{ Ccy: 'USD', Nominal: '1', Rate: '13100', Date: '06.10.2026', ...change }], now))
  }
})
test('rate fetches share one request, refresh after an hour and block UZS when the official source fails', async () => {
  const originalFetch = globalThis.fetch, originalNow = Date.now
  let now = Date.parse('2026-10-06T09:00:00Z'), calls = 0, unavailable = false
  Date.now = () => now
  globalThis.fetch = async url => {
    assert.equal(url, 'https://cbu.uz/uz/arkhiv-kursov-valyut/json/USD/')
    calls++
    if (unavailable) throw new Error('Offline')
    return { ok: true, json: async () => [{ Ccy: 'USD', Nominal: '1', Rate: '11778.45', Date: '06.10.2026' }] }
  }
  try {
    const values = await Promise.all(Array.from({ length: 4 }, () => dollarRate()))
    assert.ok(values.every(rate => rate.rate === 11778.45))
    assert.equal(calls, 1)
    await dollarRate(); assert.equal(calls, 1)
    now += 3600001
    await dollarRate(); assert.equal(calls, 2)
    now += 3600001; unavailable = true
    await assert.rejects(dollarRate(), error => error.code === 'RATE_UNAVAILABLE')
    await assert.rejects(dollarRate(), error => error.code === 'RATE_UNAVAILABLE')
    assert.equal(calls, 3, 'failure cooldown prevents repeat requests and stale prices')
    now += 30001; unavailable = false
    assert.equal((await dollarRate()).rate, 11778.45)
    assert.equal(calls, 4)
  } finally { globalThis.fetch = originalFetch; Date.now = originalNow }
})
test('signatures bind amount, action and prepare ID; Stripe rejects tampering and old events', () => {
  const click = { click_trans_id: '1', service_id: '2', merchant_trans_id: 'order', amount: '39999.00', action: '1', merchant_prepare_id: '3', sign_time: 'time' }
  assert.equal(clickSignature(click, 'secret'), createHash('md5').update('12secretorder339999.001time').digest('hex'))
  assert.notEqual(clickSignature(click, 'secret'), clickSignature({ ...click, amount: '1.00' }, 'secret'))
  const raw = Buffer.from('{"amount":599}'); const now = Date.now(); const time = Math.floor(now / 1000)
  const signature = createHmac('sha256', 'secret').update(`${time}.`).update(raw).digest('hex')
  assert.equal(verifyStripeSignature(raw, `t=${time},v1=${signature}`, 'secret', now), true)
  assert.equal(verifyStripeSignature(Buffer.from('{"amount":1}'), `t=${time},v1=${signature}`, 'secret', now), false)
  assert.equal(verifyStripeSignature(raw, `t=${time},v1=${signature}`, 'secret', now + 301000), false)
})
test('Payme callback validates amount, processes once and handles duplicate perform', async () => {
  reset()
  env.AUTOMATED_BILLING_ENABLED = true; env.PAYME_MERCHANT_ID = 'test'; env.PAYME_SECRET_KEY = 'test-key'
  const product = billingProduct('PRO_1')
  state.order = { id: 'order-1', userId: 'u', ...product, plan: product.code, currency: 'UZS', method: 'PAYME', amountMinor: 3999900,
    status: 'PENDING', wheelSpinId: null, providerId: null, providerTime: null, preparedAt: null, performedAt: null, canceledAt: null, cancelReason: null }
  const app = express(); app.post('/stripe', express.raw({ type: 'application/json' }), stripeCallback); app.use(express.json()); app.use(paymentCallbacks)
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve))
  const url = `http://127.0.0.1:${server.address().port}/payme`
  const rpc = async (method, params) => (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Basic ${Buffer.from('Paycom:test-key').toString('base64')}` }, body: JSON.stringify({ id: 1, method, params }) })).json()
  try {
    const account = { order_id: 'order-1' }
    assert.equal((await rpc('CheckPerformTransaction', { account, amount: 1 })).error.code, -31001)
    assert.equal((await rpc('CreateTransaction', { account, amount: 3999900, id: 'tx-1', time: Date.now() })).result.state, 1)
    assert.equal(state.order.status, 'PROCESSING')
    const first = await rpc('PerformTransaction', { id: 'tx-1' }); const second = await rpc('PerformTransaction', { id: 'tx-1' })
    assert.deepEqual(second.result, first.result)
    assert.equal(state.subscriptions[0]?.audience, product.audience)
    assert.equal((await rpc('CheckTransaction', { id: 'tx-1' })).result.state, 2)
    assert.equal((await rpc('CancelTransaction', { id: 'tx-1', reason: 1 })).error.code, -31007)
  } finally { await new Promise(resolve => server.close(resolve)) }
})

test('Click rejects forged and unprepared callbacks and fulfills a signed order once', async () => {
  reset(); env.AUTOMATED_BILLING_ENABLED = true; env.CLICK_MERCHANT_ID = 'test'; env.CLICK_SERVICE_ID = 'test-service'; env.CLICK_SECRET_KEY = 'test-secret'
  const product = billingProduct('MAX_1')
  state.order = { id: 'click-order', userId: 'u', ...product, plan: product.code, currency: 'UZS', method: 'CLICK', amountMinor: 6999900,
    status: 'PENDING', wheelSpinId: null, providerId: null, preparedAt: null, providerSequence: 42, createdAt: new Date() }
  const app = express(); app.use(express.json()); app.use(paymentCallbacks)
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve))
  const send = async (action, changes = {}, forged = false) => {
    const body = { click_trans_id: '100', service_id: 'test-service', merchant_trans_id: 'click-order', merchant_prepare_id: '42',
      amount: '69999.00', action, sign_time: '2026-10-06 12:00:00', error: 0, ...changes }
    body.sign_string = forged ? '0'.repeat(32) : clickSignature(body)
    return (await fetch(`http://127.0.0.1:${server.address().port}/click`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json()
  }
  try {
    assert.equal((await send('0', {}, true)).error, -1)
    assert.equal((await send('1')).error, -6)
    assert.equal((await send('0', { amount: '1.00' })).error, -2)
    assert.equal((await send('0')).merchant_prepare_id, 42)
    state.order.createdAt = new Date(Date.now() - 10 * 60000)
    assert.equal((await send('1')).error, 0)
    assert.equal((await send('1')).error, -4)
    assert.equal(state.subscriptions[0]?.audience, product.audience)
    reset()
    state.order = { id: 'click-order', userId: 'u', ...product, plan: product.code, currency: 'UZS', method: 'CLICK', amountMinor: 6999900,
      status: 'PENDING', wheelSpinId: null, providerId: null, preparedAt: null, providerSequence: 42, createdAt: new Date(Date.now() - 5 * 60000) }
    assert.equal((await send('0')).error, -9, 'a signed Prepare cannot revive an unpaid order after five minutes')
    assert.equal(state.order.status, 'CANCELED')
    assert.equal((await send('1')).error, -9)
    assert.equal(state.subscriptions.length, 0)
  } finally { await new Promise(resolve => server.close(resolve)) }
})

test('Stripe requires a signed event with exact USD amount and credits replay only once', async () => {
  reset(); env.AUTOMATED_BILLING_ENABLED = true; env.STRIPE_SECRET_KEY = 'test-secret'; env.STRIPE_WEBHOOK_SECRET = 'test-webhook'
  const product = billingProduct('MAX_1')
  state.order = { id: 'stripe-order', userId: 'u', ...product, plan: product.code, currency: 'USD', method: 'STRIPE', amountMinor: product.amountUsd,
    status: 'PENDING', wheelSpinId: null, providerId: 'STRIPE:cs_test_order' }
  const app = express(); app.post('/stripe', express.raw({ type: 'application/json' }), stripeCallback)
  app.use((error, req, res, next) => res.status(500).json({ message: error.message }))
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve))
  const send = async (amount = product.amountUsd, signed = true, paid = true) => {
    const raw = JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: 'cs_test_order', client_reference_id: 'stripe-order',
      currency: 'usd', amount_total: amount, payment_status: paid ? 'paid' : 'unpaid' } } })
    const timestamp = Math.floor(Date.now() / 1000)
    const signature = createHmac('sha256', 'test-webhook').update(`${timestamp}.${raw}`).digest('hex')
    return fetch(`http://127.0.0.1:${server.address().port}/stripe`, { method: 'POST', headers: { 'Content-Type': 'application/json',
      'Stripe-Signature': signed ? `t=${timestamp},v1=${signature}` : 'invalid' }, body: raw })
  }
  try {
    assert.equal((await send(product.amountUsd, false)).status, 400)
    assert.equal((await send(product.amountUsd, true, false)).status, 200)
    assert.equal(state.subscriptions.length, 0)
    assert.equal((await send(1)).status, 500)
    assert.equal((await send()).status, 200)
    assert.equal((await send()).status, 200)
    assert.equal(state.subscriptions[0]?.audience, product.audience)
  } finally { await new Promise(resolve => server.close(resolve)) }
})
