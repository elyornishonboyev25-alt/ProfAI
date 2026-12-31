import test from 'node:test'
import assert from 'node:assert/strict'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test'
process.env.ACCESS_TOKEN_SECRET ||= 'checkout-promo-test-access-secret'
process.env.REFRESH_TOKEN_SECRET ||= 'checkout-promo-test-refresh-secret'
process.env.AUTOMATED_BILLING_ENABLED = 'true'
process.env.CLICK_MERCHANT_ID = 'test-merchant'
process.env.CLICK_SERVICE_ID = 'test-service'
process.env.CLICK_SECRET_KEY = 'promo-test-key'
process.env.BILLING_PROMO_CODES = JSON.stringify({
  SAVE20: { percent: 20 },
  SOUM50: { amountUzs: 50000 },
  USD5: { amountUsd: 500 },
  FREE100: { percent: 100 },
  EXPIRED: { percent: 10, expiresAt: '2000-01-01T00:00:00Z' },
  PROONLY: { percent: 10, products: ['PRO_12'] },
})

const { prisma } = await import('../dist/lib/prisma.js')
const { env } = await import('../dist/config/env.js')
const { checkoutAmounts, checkoutPromotion, parseCheckoutPromotions } =
  await import('../dist/services/checkoutPromo.service.js')
const { billingProduct } = await import('../dist/utils/billingCatalog.js')
const { default: router } = await import('../dist/routes/billing.routes.js')
let orders = []
const matchesOrder = (order, where) =>
  Object.entries(where).every(([key, value]) => {
    if (value && typeof value === 'object' && 'in' in value) return value.in.includes(order[key])
    if (value && typeof value === 'object' && 'lte' in value) return order[key] <= value.lte
    return order[key] === value
  })
const tx = {
  user: { findUniqueOrThrow: async () => ({ role: 'USER', email: 'student@example.invalid' }) },
  premiumGrant: { findUnique: async () => null },
  billingSubscription: { findMany: async () => [] },
  botEnrollment: { findMany: async () => [] },
  $queryRaw: async () => [],
  paymentRequest: {
    findFirst: async ({ where }) => orders.find((order) => matchesOrder(order, where)) ?? null,
    create: async ({ data }) => {
      const order = {
        id: `order-${orders.length}`,
        status: 'PENDING',
        createdAt: new Date(),
        preparedAt: null,
        providerId: null,
        ...data,
      }
      orders.push(order)
      return order
    },
    updateMany: async ({ where, data }) => {
      const matched = orders.filter((order) => matchesOrder(order, where))
      matched.forEach((order) => Object.assign(order, data))
      return { count: matched.length }
    },
  },
}
prisma.$transaction = async (work) => work(tx)
prisma.paymentRequest.updateMany = tx.paymentRequest.updateMany
const call = (path, data, userId = 'u') =>
  new Promise((resolve, reject) => {
    const layer = router.stack.find(
      (layer) => layer.route?.path === path && layer.route.methods[path === '/quote' ? 'get' : 'post'],
    )
    let status = 200
    layer.route.stack.at(-1).handle(
      { user: { id: userId }, query: data, body: data },
      {
        setHeader() {},
        status(value) {
          status = value
          return this
        },
        json(body) {
          resolve({ status, body })
        },
      },
      reject,
    )
  })
const quote = async (product = 'MAX_3', extra = {}) =>
  (await call('/quote', { product, currency: 'UZS', ...extra })).body
const checkout = (value, overrides = {}, userId = 'u') =>
  call(
    '/checkout',
    {
      product: value.product,
      currency: value.currency,
      provider: 'CLICK',
      quote: value.token,
      ...overrides,
    },
    userId,
  )
// The retained promo calculator is also used with historical plan amounts.
const legacy = { code: 'PRO_12', audience: 'PRO', months: 12, amountUsd: 5499 }
test('promo configuration accepts one explicit discount and rejects ambiguous or malformed rules', () => {
  assert.throws(() => parseCheckoutPromotions('{'))
  for (const rule of [
    {},
    { percent: 101 },
    { percent: 0 },
    { percent: 20, amountUsd: 50 },
    { amountUzs: -1 },
  ]) {
    assert.throws(() => parseCheckoutPromotions(JSON.stringify({ CODE: rule })))
  }
  assert.throws(() => parseCheckoutPromotions('{"lowercase":{"percent":20}}'))
  assert.equal(checkoutPromotion(' save-20 ', legacy).percent, 20)
  assert.throws(
    () => checkoutPromotion('UNKNOWN', legacy),
    (error) => error.code === 'INVALID_PROMO_CODE',
  )
  assert.throws(
    () => checkoutPromotion('PROONLY', billingProduct('MAX_12')),
    (error) => error.code === 'INVALID_PROMO_CODE',
  )
  assert.throws(
    () => checkoutPromotion('EXPIRED', legacy),
    (error) => error.code === 'PROMO_EXPIRED',
  )
})

test('percentage and fixed discounts subtract from the full invoice after the wheel; totals never go negative', () => {
  const product = legacy
  assert.deepEqual(checkoutAmounts(product, 10, { percent: 20 }, 13100), {
    subtotalUsd: 4949,
    subtotalUzs: 648319,
    amountUsd: 3959,
    amountUzs: 518629,
    promoDiscountUsd: 990,
    promoDiscountUzs: 129690,
  })
  assert.equal(checkoutAmounts(product, 0, { amountUzs: 50000 }, 13100).amountUzs, 670369)
  assert.equal(checkoutAmounts(product, 0, { amountUsd: 500 }, 13100).amountUsd, 4999)
  for (const promotion of [{ percent: 100 }, { amountUsd: 999999 }, { amountUzs: 999999999 }]) {
    const amounts = checkoutAmounts(product, 0, promotion, 13100)
    assert.equal(amounts.amountUsd, 0)
    assert.equal(amounts.amountUzs, 0)
  }
})

for (const [product, amount] of [
  ['MAX_1', 105000],
  ['MAX_3', 180000],
  ['MAX_12', 480000],
]) {
  test(product + ' shows one 50% discount and sends exactly the quoted UZS amount to Click', async () => {
    orders = []
    const value = await quote(product, { promoCode: 'FREE100' })
    assert.equal(value.amountUzs, amount)
    assert.equal(value.listAmountUzs, amount * 2)
    assert.equal(value.discountPercent, 50)
    const result = await checkout(value, { promoCode: 'SAVE20' })
    assert.equal(result.status, 201)
    assert.equal(orders.length, 1)
    assert.equal(orders[0].amountMinor, amount * 100)
    assert.equal(orders[0].reference, 'premium-50')
    assert.equal(orders[0].status, 'PENDING')
    const url = new URL(result.body.url)
    assert.equal(url.origin, 'https://my.click.uz')
    assert.equal(url.searchParams.get('amount'), amount.toFixed(2))
    assert.equal(url.searchParams.get('transaction_param'), orders[0].id)
  })
}
test('quotes cannot move between learners or plans and old payment methods are closed', async () => {
  orders = []
  const value = await quote()
  await assert.rejects(quote('PRO_12'), { code: 'INVALID_PLAN' })
  await assert.rejects(quote('MAX_3', { currency: 'USD' }), { name: 'ZodError' })
  await assert.rejects(checkout(value, {}, 'other-account'), { code: 'QUOTE_EXPIRED' })
  await assert.rejects(checkout(value, { product: 'MAX_12' }), { code: 'QUOTE_EXPIRED' })
  await assert.rejects(checkout(value, { provider: 'PAYME' }), { name: 'ZodError' })
  await assert.rejects(checkout(value, { currency: 'USD', provider: 'STRIPE' }), { name: 'ZodError' })
  assert.equal(orders.length, 0)
})
test('an expired Click request is released while a current invoice blocks duplicates', async () => {
  orders = [
    {
      id: 'old',
      userId: 'u',
      method: 'CLICK',
      status: 'PENDING',
      providerId: null,
      preparedAt: null,
      createdAt: new Date(Date.now() - 301000),
    },
  ]
  const value = await quote()
  assert.equal((await checkout(value)).status, 201)
  assert.equal(orders[0].status, 'CANCELED')
  assert.ok(orders[0].canceledAt instanceof Date)
  await assert.rejects(checkout(value), { code: 'REQUEST_OPEN' })
  assert.equal(orders.length, 2)
})
test('offline checkout never creates a pending order', async () => {
  orders = []
  const value = await quote()
  env.AUTOMATED_BILLING_ENABLED = false
  try {
    await assert.rejects(checkout(value), { code: 'PAYMENTS_UNAVAILABLE' })
  } finally {
    env.AUTOMATED_BILLING_ENABLED = true
  }
  assert.equal(orders.length, 0)
})
