import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/owner_promo_test'
process.env.ACCESS_TOKEN_SECRET = 'owner-promo-test-access-secret-only'
process.env.REFRESH_TOKEN_SECRET = 'owner-promo-test-refresh-secret-only'
process.env.BILLING_PROMO_CODES = '{"SAVE20":{"percent":20}}'
const { prisma } = await import('../dist/lib/prisma.js')
const { createOwnerPromo, deleteOwnerPromo, redeemOwnerPromo, ownerPromoKey } = await import('../dist/services/ownerPromo.service.js')
const { redeemCode } = await import('../dist/services/promo.service.js')
const { resolveCheckoutPromotion, checkoutAmounts } = await import('../dist/services/checkoutPromo.service.js')
const { billingProduct } = await import('../dist/utils/billingCatalog.js')
const { resolveAccountAccess } = await import('../dist/utils/accessEntitlement.js')
const { default: router } = await import('../dist/routes/billing.routes.js')
const { default: express } = await import('express')
const { fixtureAccessToken, installSessionFixtures } = await import('./helpers/authSessions.mjs')
let state, queue = Promise.resolve()
function reset(t) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-01-31T10:00:00Z') })
  state = { codes: [], redemptions: [], subscriptions: [], grants: [], events: [], failSave: false }
}
const tx = {
  affiliateCodeAlias: { findUnique: async ({ where }) => where.code === 'OLD123' ? { code: 'OLD123' } : null },
  affiliatePartner: { findUnique: async ({ where }) => where.code === 'K7M4Q9' ? { id: 'partner' } : null },
  $queryRaw: async () => [],
  ownerPromoCode: {
    findUnique: async ({ where }) => state.codes.find(row => row.key === where.key) ?? null,
    create: async ({ data }) => { const row = { active: true, percent: null, duration: null, createdAt: new Date(), ...data }; state.codes.push(row); return row },
    updateMany: async ({ where, data }) => { const row = state.codes.find(row => row.key === where.key); if (!row) return { count: 0 }; Object.assign(row, data); return { count: 1 } },
    deleteMany: async ({ where }) => {
      if (state.failDelete) throw new Error('Delete failed')
      const count = state.codes.filter(row => row.key === where.key).length
      state.codes = state.codes.filter(row => row.key !== where.key)
      return { count }
    },
    count: async () => state.codes.length,
    findMany: async ({ skip, take }) => state.codes.slice(skip, skip + take).map(row => ({ ...row, _count: { redemptions: state.redemptions.filter(r => r.promoKey === row.key).length } })),
  },
  promoCode: { findUnique: async ({ where }) => where.code === 'PERSONAL' ? { code: 'PERSONAL' } : null },
  user: { findUnique: async ({ where }) => where.referralCode ? where.referralCode === 'FRIEND' ? { id: 'friend' } : null
    : { id: where.id, email: where.id === 'owner' ? 'elyornishonboyev000@gmail.com' : 'learner@example.test', nickname: where.id === 'nickname-owner' ? 'erkinov' : null } },
  ownerPromoRedemption: {
    findUnique: async ({ where: { userId_promoKey: key } }) => state.redemptions.find(row => row.userId === key.userId && row.promoKey === key.promoKey) ?? null,
    create: async ({ data }) => { if (state.failSave) throw new Error('Save failed'); state.redemptions.push(data); return data },
    deleteMany: async ({ where }) => {
      const count = state.redemptions.filter(row => row.promoKey === where.promoKey).length
      state.redemptions = state.redemptions.filter(row => row.promoKey !== where.promoKey)
      return { count }
    },
  },
  billingSubscription: {
    findMany: async ({ where }) => state.subscriptions.filter(row => row.userId === where.userId && row.expiresAt > where.expiresAt.gt),
    upsert: async ({ where: { userId_audience: key }, create, update }) => {
      const row = state.subscriptions.find(row => row.userId === key.userId && row.audience === key.audience)
      if (row) return Object.assign(row, update)
      state.subscriptions.push(create); return create
    },
  },
  premiumGrant: {
    findUnique: async ({ where }) => state.grants.find(row => row.userId === where.userId) ?? null,
    upsert: async ({ where, create, update }) => { const row = state.grants.find(row => row.userId === where.userId); if (row) return Object.assign(row, update); state.grants.push(create); return create },
  },
  launchGift: { findUnique: async () => null, count: async () => 300, aggregate: async () => ({ _max: { rank: 300 } }) },
  premiumEvent: {
    create: async ({ data }) => { state.events.push(data); return data },
    findUnique: async ({ where }) => state.events.find(row => row.originKey === where.originKey) ?? null,
  },
}
for (const [name, methods] of Object.entries(tx)) if (name !== '$queryRaw') Object.assign(prisma[name], methods)
prisma.$queryRaw = tx.$queryRaw
prisma.xpEvent.createMany = async () => ({ count: 0 })
prisma.$transaction = work => {
  const result = queue.then(async () => {
    const before = structuredClone(state)
    try { return await work(tx) } catch (error) { state = before; throw error }
  })
  queue = result.catch(() => {})
  return result
}
const create = (code, duration) => createOwnerPromo('owner', { code, kind: 'PREMIUM', duration })

test('owner-created discounts work immediately in quote totals without changing configuration', async t => {
  reset(t)
  for (const percent of [10, 20, 30]) {
    const code = `new_${percent}`
    const saved = await createOwnerPromo('owner', { code, kind: 'DISCOUNT', percent })
    assert.equal(saved.active, true)
    const rule = await resolveCheckoutPromotion(code, billingProduct('MAX_1'))
    assert.equal(rule.percent, percent)
    const product = billingProduct('MAX_1')
    assert.equal(checkoutAmounts(product, 0, rule, 13000).amountUsd, Math.round(product.amountUsd * (100 - percent) / 100))
    assert.deepEqual(await redeemCode('learner', code), { ok: true, kind: 'DISCOUNT', code: code.toUpperCase(), percent })
    saved.active = false
    await assert.rejects(resolveCheckoutPromotion(code, product), error => error.code === 'INVALID_PROMO_CODE')
    assert.deepEqual(await redeemCode('learner', code), { ok: false, code: 'INVALID_CODE' })
  }
  assert.equal(state.subscriptions.length, 0)
})

test('weekly rewards and the minimum 30 days per monthly reward apply and each account can claim once', async t => {
  reset(t)
  for (const [duration, end] of [['WEEK', '2026-02-07'], ['MONTH', '2026-03-02'], ['QUARTER', '2026-05-01']]) {
    await create(`gift_${duration}`, duration)
    const key = ownerPromoKey(`gift_${duration}`), userId = duration
    const results = await Promise.all([redeemOwnerPromo(userId, key), redeemOwnerPromo(userId, key)])
    assert.equal(results.filter(result => result.ok).length, 1)
    assert.deepEqual(results.find(result => !result.ok), { ok: false, code: 'ALREADY_USED' })
    const reward = results.find(result => result.ok)
    assert.equal(reward.expiresAt, `${end}T10:00:00.000Z`)
    assert.equal(reward.deferred, false)
    assert.equal((await redeemOwnerPromo(`other-${duration}`, key)).ok, true)
  }
  assert.equal(state.events.length, 6)
  assert.ok(state.events.every(event => event.source === 'PROMO'))
})

test('rewards extend existing access and unlimited survives later rewards and deactivation', async t => {
  reset(t)
  state.subscriptions.push({ userId: 'u', audience: 'MAX', startsAt: new Date('2026-01-01'), expiresAt: new Date('2026-03-31T10:00:00Z') })
  await create('MONTH', 'MONTH')
  const monthly = await redeemCode('u', 'month')
  assert.equal(monthly.startsAt, '2026-03-31T10:00:00.000Z')
  assert.equal(monthly.expiresAt, '2026-04-30T10:00:00.000Z')
  assert.equal(monthly.deferred, true)
  await create('FOREVER', 'UNLIMITED')
  const forever = await redeemCode('u', 'forever')
  assert.equal(forever.expiresAt, null)
  assert.equal(forever.deferred, false)
  await create('WEEKLY', 'WEEK'); await redeemCode('u', 'weekly')
  state.codes.forEach(code => { code.active = false })
  assert.equal(resolveAccountAccess(state.grants[0], false, state.subscriptions).kind, 'UNLIMITED')
  assert.equal(state.grants[0].source, 'PROMO')
  assert.equal(state.events.length, 3)
})

test('invalid, conflicting and normalized duplicate codes fail; failed grants roll back', async t => {
  reset(t)
  await assert.rejects(createOwnerPromo('owner', { code: 'K7_M4Q9', kind: 'DISCOUNT', percent: 20 }), error => error.code === 'PROMO_EXISTS')
  for (const code of ['Firdavss7', 'tutor_juraev', 'save20', 'PERSONAL', 'FRIEND', 'OLD123']) {
    await assert.rejects(create(code, 'MONTH'), error => error.code === 'PROMO_EXISTS')
  }
  for (const input of [{ code: '__', kind: 'PREMIUM', duration: 'MONTH' }, { code: 'TEST', kind: 'DISCOUNT', percent: 100 },
    { code: 'TEST', kind: 'PREMIUM', duration: 'DAY' }, { code: 'TEST', kind: 'PREMIUM', duration: 'MONTH', percent: 20 }]) {
    await assert.rejects(createOwnerPromo('owner', input))
  }
  const results = await Promise.allSettled([create('test_code', 'WEEK'), create('TESTCODE', 'MONTH')])
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1)
  state.failSave = true
  await assert.rejects(redeemCode('u', 'test_code'), /Save failed/)
  assert.equal(state.subscriptions.length, 0); assert.equal(state.redemptions.length, 0); assert.equal(state.events.length, 0)
  state.failSave = false
  assert.equal((await redeemCode('u', 'TESTCODE')).ok, true)
})

test('deletion removes active and inactive codes, preserves rewards, and permits safe name reuse', async t => {
  reset(t)
  await createOwnerPromo('owner', { code: 'REMOVE_20', kind: 'DISCOUNT', percent: 20 })
  state.codes[0].active = false
  await deleteOwnerPromo('remove_20')
  assert.equal(state.codes.length, 0)
  await assert.rejects(resolveCheckoutPromotion('REMOVE_20', billingProduct('MAX_1')), error => error.code === 'INVALID_PROMO_CODE')

  for (const duration of ['WEEK', 'UNLIMITED']) {
    const code = `DELETE_${duration}`
    await create(code, duration)
    assert.equal((await redeemCode('u', code)).ok, true)
    const subscriptions = structuredClone(state.subscriptions), grants = structuredClone(state.grants), events = structuredClone(state.events)
    await deleteOwnerPromo(code)
    assert.ok(!state.codes.some(row => row.key === ownerPromoKey(code)))
    assert.ok(!state.redemptions.some(row => row.promoKey === ownerPromoKey(code)))
    assert.deepEqual(state.subscriptions, subscriptions); assert.deepEqual(state.grants, grants); assert.deepEqual(state.events, events)
    assert.deepEqual(await redeemCode('new-user', code), { ok: false, code: 'INVALID_CODE' })
    await create(code, duration)
    assert.deepEqual(await redeemCode('u', code), { ok: false, code: 'ALREADY_USED' })
    assert.equal((await redeemCode('new-user', code)).ok, true)
  }
  await assert.rejects(deleteOwnerPromo('MISSING'), error => error.code === 'PROMO_NOT_FOUND' && error.statusCode === 404)
})

test('failed deletion rolls back dependent rows and deletion racing redemption never grants a missing code', async t => {
  reset(t)
  await create('DELETE_ME', 'MONTH'); await redeemCode('u', 'DELETE_ME')
  const before = structuredClone(state)
  state.failDelete = true
  await assert.rejects(deleteOwnerPromo('DELETE_ME'), /Delete failed/)
  assert.deepEqual(state.codes, before.codes); assert.deepEqual(state.redemptions, before.redemptions)
  state.failDelete = false
  const [, redeemed] = await Promise.all([deleteOwnerPromo('DELETE_ME'), redeemCode('other', 'DELETE_ME')])
  assert.deepEqual(redeemed, { ok: false, code: 'INVALID_CODE' })
  assert.equal(state.codes.length, 0); assert.equal(state.events.length, 1)
})

test('redemption rechecks the current reward after a concurrent delete and recreation', async t => {
  reset(t)
  await create('REPLACED', 'MONTH')
  const original = prisma.ownerPromoCode.findUnique
  // Simulate a replacement after the first read, before its transaction locks the row.
  prisma.ownerPromoCode.findUnique = async args => {
    const old = await original(args)
    state.codes = [{ ...old, kind: 'DISCOUNT', percent: 10, duration: null }]
    return old
  }
  try {
    assert.deepEqual(await redeemOwnerPromo('u', 'REPLACED'), { ok: false, code: 'INVALID_CODE' })
    assert.equal(state.events.length, 0); assert.equal(state.subscriptions.length, 0)
  } finally { prisma.ownerPromoCode.findUnique = original }
})

test('management endpoints enforce authentication and existing owner access', async t => {
  reset(t)
  const restore = installSessionFixtures(prisma)
  const app = express(); app.use(express.json()); app.use('/billing', router)
  app.use((error, _req, res, _next) => res.status(error.statusCode ?? 400).json({ code: error.code, message: error.message }))
  const server = app.listen(0, '127.0.0.1')
  await new Promise(resolve => server.once('listening', resolve))
  const base = `http://127.0.0.1:${server.address().port}/billing/owner/promo-codes`
  const request = (actor, method = 'GET', suffix = '', body) => fetch(base + suffix, { method,
    headers: { 'Content-Type': 'application/json', ...(actor ? { Authorization: `Bearer ${fixtureAccessToken({ sub: actor, role: 'USER' })}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}) })
  try {
    for (const [method, suffix, body] of [['GET', '', null], ['POST', '', { code: 'HELLO', kind: 'DISCOUNT', percent: 20 }], ['PATCH', '/HELLO', { active: false }], ['DELETE', '/HELLO', null]]) {
      assert.equal((await request(null, method, suffix, body)).status, 401)
      assert.equal((await request('learner', method, suffix, body)).status, 403)
    }
    assert.equal((await request('owner', 'POST', '', { code: 'HELLO', kind: 'DISCOUNT', percent: 20 })).status, 201)
    const page = await (await request('nickname-owner')).json()
    assert.equal(page.total, 1); assert.equal(page.items[0].active, true)
    assert.equal((await request('nickname-owner', 'PATCH', '/HELLO', { active: false })).status, 200)
    await assert.rejects(resolveCheckoutPromotion('HELLO', billingProduct('MAX_1')))
    assert.equal((await request('owner', 'PATCH', '/HELLO', { active: true })).status, 200)
    assert.equal((await resolveCheckoutPromotion('HELLO', billingProduct('MAX_1'))).percent, 20)
    assert.equal((await request('owner', 'DELETE', '/HELLO')).status, 200)
    assert.equal((await (await request('owner')).json()).total, 0)
    assert.equal((await request('owner', 'DELETE', '/HELLO')).status, 404)
  } finally { restore(); await new Promise(resolve => server.close(resolve)) }
})

test('migration enforces reward rules and per-account uniqueness and preserves history', async () => {
  const db = await PGlite.create()
  try {
    await db.exec('CREATE TABLE "User" ("id" TEXT PRIMARY KEY); INSERT INTO "User" VALUES (\'u\');')
    await db.exec(await readFile(new URL('../prisma/migrations/20261211150000_owner_promo_codes/migration.sql', import.meta.url), 'utf8'))
    for (const values of ["'DISCOUNT',100,NULL", "'DISCOUNT',NULL,NULL", "'PREMIUM',NULL,NULL", "'PREMIUM',20,'MONTH'"]) {
      await assert.rejects(db.exec(`INSERT INTO "OwnerPromoCode" ("key","code","kind","percent","duration","createdBy") VALUES ('BAD','BAD',${values},'owner')`))
    }
    await db.exec(`INSERT INTO "OwnerPromoCode" ("key","code","kind","duration","createdBy") VALUES ('GIFT','GIFT','PREMIUM','UNLIMITED','owner')`)
    await db.exec(`INSERT INTO "OwnerPromoRedemption" ("userId","promoKey","startsAt") VALUES ('u','GIFT',CURRENT_TIMESTAMP)`)
    await assert.rejects(db.exec(`INSERT INTO "OwnerPromoRedemption" ("userId","promoKey","startsAt") VALUES ('u','GIFT',CURRENT_TIMESTAMP)`))
    await assert.rejects(db.exec(`DELETE FROM "OwnerPromoCode" WHERE "key"='GIFT'`))
    await db.exec(`UPDATE "OwnerPromoCode" SET "active"=false WHERE "key"='GIFT'`)
    assert.equal((await db.query('SELECT * FROM "OwnerPromoRedemption"')).rows.length, 1)
  } finally { await db.close() }
})
