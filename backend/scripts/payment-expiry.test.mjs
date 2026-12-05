import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'

Object.assign(process.env, { NODE_ENV: 'test', DATABASE_URL: 'postgresql://test:test@localhost:1/test',
  ACCESS_TOKEN_SECRET: 'expiry-test-access-secret', REFRESH_TOKEN_SECRET: 'expiry-test-refresh-secret' })

let payments, bots, locks, queue = Promise.resolve()
const matches = (row, where) => Object.entries(where).every(([key, expected]) => {
  if (key === 'OR') return expected.some(option => matches(row, option))
  if (expected && typeof expected === 'object' && !(expected instanceof Date)) {
    return Object.entries(expected).every(([op, value]) => op === 'lte' ? row[key] <= value : op === 'in' ? value.includes(row[key]) : false)
  }
  return row[key] === expected
})
const paymentRequest = {
  async findMany({ where, distinct, take }) {
    let rows = payments.filter(row => matches(row, where))
    if (distinct) rows = rows.filter((row, index) => rows.findIndex(other => other.userId === row.userId) === index)
    return rows.slice(0, take)
  },
  async updateMany({ where, data }) {
    const rows = payments.filter(row => matches(row, where))
    rows.forEach(row => Object.assign(row, data))
    return { count: rows.length }
  },
}
const tx = {
  $queryRaw: async (...args) => { locks.push(args); return [] }, paymentRequest,
  botOrder: { async updateMany({ where, data }) {
    const rows = bots.filter(row => matches(row, where)); rows.forEach(row => Object.assign(row, data)); return { count: rows.length }
  } },
}
globalThis.prisma = { ...tx, $transaction(work) {
  const next = queue.then(() => work(tx)); queue = next.catch(() => {}); return next
} }
const { PENDING_CLICK_TTL_MS: TTL, pendingClickExpired, pendingBotClickExpired, cancelExpiredUserClickPayments,
  sweepExpiredClickPayments, startPaymentExpiryWorker, stopPaymentExpiryWorker } = await import('../dist/services/paymentExpiry.service.js')
const now = new Date('2026-12-05T10:00:00Z')
const payment = (id, changes = {}) => ({ id, userId: 'user-a', method: 'CLICK', status: 'PENDING',
  createdAt: new Date(now.getTime() - TTL), preparedAt: null, providerId: null, canceledAt: null, ...changes })
const bot = (id, changes = {}) => ({ ...payment(id), payerTelegramId: '100', expiresAt: new Date(now.getTime() + 60000), ...changes })
beforeEach(() => { payments = []; bots = []; locks = [] })

test('the deadline is exactly five minutes and never expires prepared or paid transactions', () => {
  const order = payment('boundary')
  assert.equal(TTL, 300000)
  assert.equal(pendingClickExpired(order, new Date(now.getTime() - 1)), false)
  assert.equal(pendingClickExpired(order, now), true)
  for (const changes of [{ status: 'PROCESSING' }, { status: 'APPROVED' }, { status: 'CANCELED' },
    { method: 'PAYME' }, { method: 'STRIPE' }, { preparedAt: now }, { providerId: 'CLICK:prepared' }]) {
    assert.equal(pendingClickExpired({ ...order, ...changes }, now), false)
  }
  assert.equal(pendingBotClickExpired(bot('old'), now), true, 'legacy fifteen-minute bot links also have the new maximum')
  assert.equal(pendingBotClickExpired(bot('new', { createdAt: now, expiresAt: now }), now), true, 'an earlier discount deadline is honored')
  assert.equal(pendingBotClickExpired(bot('active', { status: 'PROCESSING' }), now), false)
})

test('a sweep cancels stale website and bot links without an open browser, preserving fresh, prepared and paid orders', async () => {
  payments.push(payment('old-a'), payment('old-b', { userId: 'user-b' }), payment('new', { createdAt: new Date(now.getTime() - TTL + 1) }),
    payment('processing', { status: 'PROCESSING', preparedAt: now, providerId: 'CLICK:1' }), payment('paid', { status: 'APPROVED' }),
    payment('promo', { method: 'PROMO', status: 'APPROVED' }), payment('stripe', { method: 'STRIPE' }))
  bots.push(bot('bot-old'), bot('bot-new', { createdAt: now }), bot('bot-processing', { status: 'PROCESSING', preparedAt: now }),
    bot('bot-paid', { status: 'PAID' }), bot('bot-quote', { status: 'QUOTED' }))
  assert.deepEqual(await sweepExpiredClickPayments(now), { website: 2, bot: 1 })
  assert.equal(payments[0].status, 'CANCELED'); assert.equal(payments[1].status, 'CANCELED')
  assert.equal(payments[0].canceledAt, now); assert.equal(bots[0].status, 'CANCELED')
  assert.deepEqual(payments.slice(2).map(row => row.status), ['PENDING', 'PROCESSING', 'APPROVED', 'APPROVED', 'PENDING'])
  assert.deepEqual(bots.slice(1).map(row => row.status), ['PENDING', 'PROCESSING', 'PAID', 'QUOTED'])
  assert.ok(locks.length >= 3, 'expiry shares the account/classroom transaction locks used by callbacks')
  assert.deepEqual(await sweepExpiredClickPayments(now), { website: 0, bot: 0 }, 'retries are idempotent')
})

test('account cleanup is scoped to its owner, including cleanup inside an existing checkout transaction', async () => {
  payments.push(payment('a'), payment('b', { userId: 'user-b' }))
  assert.equal((await cancelExpiredUserClickPayments('user-a', now, tx)).count, 1)
  assert.equal(payments[1].status, 'PENDING')
  assert.equal((await cancelExpiredUserClickPayments('user-b', now)).count, 1)
})

test('worker startup cleans persisted stale payments immediately after a server restart', async () => {
  payments.push(payment('from-previous-server', { createdAt: new Date(Date.now() - TTL - 1000) }))
  startPaymentExpiryWorker()
  startPaymentExpiryWorker()
  await stopPaymentExpiryWorker()
  assert.equal(payments[0].status, 'CANCELED')
})
