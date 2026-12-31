import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BILLING_PRODUCTS,
  GROUP_MIN_SIZE,
  GROUP_LIFETIME_UZS,
  PLAN_QUOTAS,
  extendBillingExpiry,
} from '../src/utils/billingCatalog.js'
import { isFreeStudyResource, VOICE_DAILY_SECONDS } from '../src/utils/studyAccess.js'

test('one Premium plan has three precise UZS prices and lifetime group pricing', () => {
  assert.deepEqual(
    BILLING_PRODUCTS.map((p) => [p.months, p.amountUzs, p.listAmountUzs]),
    [
      [1, 105000, 210000],
      [3, 180000, 360000],
      [12, 480000, 960000],
    ]
  )
  assert.ok(BILLING_PRODUCTS.every((p) => p.audience === 'MAX' && p.discount === 50))
  assert.equal(GROUP_MIN_SIZE, 10)
  assert.equal(GROUP_LIFETIME_UZS * 10, 525000)
  assert.equal(PLAN_QUOTAS.MAX.ai, null)
  assert.equal(VOICE_DAILY_SECONDS.MAX, 7200)
  assert.equal(VOICE_DAILY_SECONDS.PRO, 7200)
})

test('expiry guarantees the minimum term and carries forward active access', () => {
  const february = new Date('2027-02-20T10:30:00Z')
  assert.equal(extendBillingExpiry(1, null, february).toISOString(), '2027-03-22T10:30:00.000Z')
  for (let month = 0; month < 12; month++) {
    const start = new Date(Date.UTC(2028, month, 15))
    const days = (m: number) => (extendBillingExpiry(m, null, start).getTime() - start.getTime()) / 86400000
    assert.ok(days(1) >= 30 && days(1) <= 31)
    assert.ok(days(3) >= 90 && days(3) <= 93)
    assert.equal(days(12), 365)
  }
  const active = new Date('2027-04-01T10:30:00Z')
  assert.equal(extendBillingExpiry(1, active, february).toISOString(), '2027-05-01T10:30:00.000Z')
})

test('a free learner can choose one introductory paper; later papers and full mocks require Premium', () => {
  for (const resource of [
    'test:reading:reading-roadmap-full-1',
    'test:listening:ielts-listening-1',
    'test:writing:writing-full-1',
    'test:speaking:speaking-full-1',
    'test:sat:1:math',
    'test:sat:1:reading-writing',
  ])
    assert.equal(isFreeStudyResource(resource), true, resource)
  for (const resource of [
    'test:reading:reading-roadmap-full-2',
    'test:sat:2:math',
    'mock:sat:1',
    'mock:ielts:full-mock-1',
  ])
    assert.equal(isFreeStudyResource(resource), false, resource)
})

test('free reservation is account-wide, survives retries, and group fulfillment grants lifetime exactly once', async () => {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test'
  process.env.ACCESS_TOKEN_SECRET = 'welcome-test-access-secret-only'
  process.env.REFRESH_TOKEN_SECRET = 'welcome-test-refresh-secret-only'
  const { prisma } = await import('../src/lib/prisma.js')
  const { unlockResource, accessStatus, fulfillPayment } = await import('../src/services/billing.service.js')
  const state = {
    freeResource: null as string | null,
    freeCompletedAt: null as Date | null,
    grants: new Map<string, unknown>(),
    orderStatus: 'PENDING',
    groupStatus: 'PAYMENT_PENDING',
  }
  const members = Array.from({ length: 10 }, (_, index) => ({ accountUserId: `u${index}` }))
  const tx = {
    $queryRaw: async () => [],
    user: { findUniqueOrThrow: async () => ({ role: 'USER', email: 'trial@example.test' }) },
    premiumGrant: {
      findUnique: async () => null,
      upsert: async ({ where, create }: any) => {
        state.grants.set(where.userId, create)
        return create
      },
    },
    billingSubscription: { findMany: async () => [] },
    botEnrollment: { findMany: async () => [] },
    welcomeExperience: {
      findUnique: async () => ({ freeResource: state.freeResource, freeCompletedAt: state.freeCompletedAt }),
      upsert: async ({ create }: any) => {
        state.freeResource = create.freeResource
        return { ...state }
      },
    },
    paymentRequest: {
      updateMany: async () => {
        if (state.orderStatus === 'APPROVED') return { count: 0 }
        state.orderStatus = 'APPROVED'
        return { count: 1 }
      },
    },
    purchaseGroup: {
      findUnique: async () => ({ status: state.groupStatus, members }),
      update: async () => {
        state.groupStatus = 'PAID'
      },
    },
  }
  for (const key of ['user', 'premiumGrant', 'billingSubscription', 'welcomeExperience', 'botEnrollment'] as const)
    Object.assign(prisma[key], tx[key])
  let queue = Promise.resolve()
  ;(prisma as any).$transaction = (fn: any) => {
    const result = queue.then(() => fn(tx))
    queue = result.catch(() => {})
    return result
  }
  const reading = 'test:reading:reading-roadmap-full-1',
    listening = 'test:listening:ielts-listening-1'
  const simultaneous = await Promise.allSettled([
    unlockResource('u', 'test', reading),
    unlockResource('u', 'test', listening),
  ])
  assert.equal(simultaneous.filter((result) => result.status === 'fulfilled').length, 1)
  assert.equal(state.freeResource, reading)
  assert.equal((await unlockResource('u', 'test', reading)).unlocked, true)
  assert.equal((await accessStatus('u', 'test', listening)).unlocked, false)
  state.freeCompletedAt = new Date()
  await assert.rejects(unlockResource('u', 'test', reading), { code: 'PREMIUM_REQUIRED' })
  const order = {
    id: 'order',
    userId: 'u0',
    reference: 'group:group1',
    amountUzs: 1050000,
    audience: 'MAX',
    months: 0,
  }
  assert.equal(await fulfillPayment(tx as any, order as any, 'CLICK'), true)
  assert.equal(state.grants.size, 10)
  for (const grant of state.grants.values())
    assert.deepEqual(grant, {
      userId: (grant as any).userId,
      plan: 'UNLIMITED',
      source: 'GROUP_LIFETIME',
      expiresAt: null,
    })
  assert.equal(await fulfillPayment(tx as any, order as any, 'CLICK'), false)
  assert.equal(state.groupStatus, 'PAID')
  // New discounted orders and pre-promotion invoices must both settle exactly once.
  state.grants.clear()
  state.orderStatus = 'PENDING'
  state.groupStatus = 'PAYMENT_PENDING'
  const saleOrder = { ...order, id: 'discounted-order', discountPercent: 50, amountUzs: 525000 }
  assert.equal(await fulfillPayment(tx as any, saleOrder as any, 'CLICK'), true)
  assert.equal(state.grants.size, 10)
  assert.equal(await fulfillPayment(tx as any, saleOrder as any, 'CLICK'), false)
  const { createPaymentQuote, verifyPaymentQuote } = await import('../src/services/billingQuote.service.js')
  const product=BILLING_PRODUCTS[0]
  const stamp=Date.now()
  const context={currency:'UZS' as const,userId:'u0',promoCode:'',amountUzs:105000}
  const quote=createPaymentQuote(product,{rate:0,date:''},stamp,context)
  assert.equal(quote.amountUzs,105000)
  assert.equal(verifyPaymentQuote(quote.token,product,stamp,context).amountUzs,105000)
  assert.throws(()=>verifyPaymentQuote(quote.token,product,stamp,{...context,amountUzs:1}),{code:'QUOTE_EXPIRED'})
  assert.throws(()=>verifyPaymentQuote(quote.token,product,stamp,{...context,userId:'other'}),{code:'QUOTE_EXPIRED'})
  const { premiumQuote } = await import('../src/services/specialOffer.service.js')
  const prices = BILLING_PRODUCTS.map(premiumQuote)
  assert.deepEqual(prices.map(row => row.amountUzs), [105000, 180000, 480000])
  assert.ok(prices.every(row => row.discountPercent === 50))
  for (const plan of BILLING_PRODUCTS) {
    const offer = { ...context, ...premiumQuote(plan) }
    const signed = createPaymentQuote(plan, { rate: 0, date: '' }, stamp, offer)
    assert.equal(verifyPaymentQuote(signed.token, plan, stamp, offer).amountUzs, plan.listAmountUzs! / 2)
  }
  const discounted = { ...context, ...prices[0] }
  assert.throws(() => verifyPaymentQuote(quote.token, product, stamp, discounted), {code:'QUOTE_EXPIRED'})

})
