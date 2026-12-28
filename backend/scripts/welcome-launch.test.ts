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
  assert.equal(GROUP_LIFETIME_UZS * 10, 1050000)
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
  const { createPaymentQuote, verifyPaymentQuote } = await import('../src/services/billingQuote.service.js')
  const product=BILLING_PRODUCTS[0]
  const stamp=Date.now()
  const context={currency:'UZS' as const,userId:'u0',promoCode:'',amountUzs:105000}
  const quote=createPaymentQuote(product,{rate:0,date:''},stamp,context)
  assert.equal(quote.amountUzs,105000)
  assert.equal(verifyPaymentQuote(quote.token,product,stamp,context).amountUzs,105000)
  assert.throws(()=>verifyPaymentQuote(quote.token,product,stamp,{...context,amountUzs:1}),{code:'QUOTE_EXPIRED'})
  assert.throws(()=>verifyPaymentQuote(quote.token,product,stamp,{...context,userId:'other'}),{code:'QUOTE_EXPIRED'})
  const { specialOfferStatus, claimSpecialOffer, specialOfferQuote, activeSpecialOffer } = await import('../src/services/specialOffer.service.js')
  assert.deepEqual(BILLING_PRODUCTS.map(plan => specialOfferQuote(plan, true).amountUzs), [84000, 144000, 384000])
  assert.equal(specialOfferQuote(product, true).discountPercent, 60)
  let offerClaimed: Date | null = null
  let offerUsed: Date | null = null
  let qr: any = null
  Object.assign(tx.welcomeExperience, {
    findUnique: async () => ({ specialOfferClaimedAt: offerClaimed, specialOfferUsedAt: offerUsed }),
    upsert: async () => { offerClaimed = new Date() },
  })
  Object.assign(tx.paymentRequest, {
    findFirst: async ({ where }: any) => where.status ? (qr?.status === 'PENDING' ? qr : null) : qr,
    update: async () => { qr.status = 'CANCELED'; return qr },
  })
  assert.equal((await specialOfferStatus(tx as any, 'u')).eligible, false)
  qr = { id: 'qr', plan: product.code, method: 'CLICK', currency: 'UZS', amountUzs: 105000, discountPercent: 50, checkoutUrl: null, status: 'PENDING' }
  assert.equal((await specialOfferStatus(tx as any, 'u')).eligible, false)
  qr.checkoutUrl = 'https://my.click.uz/checkout'
  qr.status = 'PROCESSING'
  assert.equal((await specialOfferStatus(tx as any, 'u')).eligible, false)
  qr.status = 'PENDING'
  assert.equal((await specialOfferStatus(tx as any, 'u')).eligible, true)
  assert.equal((await claimSpecialOffer('u')).active, true)
  assert.equal(qr.status, 'CANCELED')
  assert.equal((await claimSpecialOffer('u')).active, true)
  assert.equal(await activeSpecialOffer(tx as any, 'u'), true)
  const specialContext = { ...context, ...specialOfferQuote(product, true) }
  const specialQuote = createPaymentQuote(product, { rate: 0, date: '' }, stamp, specialContext)
  assert.throws(() => verifyPaymentQuote(specialQuote.token, product, stamp, context), { code: 'QUOTE_EXPIRED' })
  assert.equal(verifyPaymentQuote(specialQuote.token, product, stamp, specialContext).amountUzs, 84000)
  offerUsed = new Date()
  assert.equal(await activeSpecialOffer(tx as any, 'u'), false)
  await assert.rejects(claimSpecialOffer('u'), { code: 'OFFER_UNAVAILABLE' })
})
