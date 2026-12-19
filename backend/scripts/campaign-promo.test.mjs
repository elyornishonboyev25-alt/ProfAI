import test from 'node:test'
import assert from 'node:assert/strict'

process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test'
process.env.ACCESS_TOKEN_SECRET ||= 'campaign-test-access-secret-only'
process.env.REFRESH_TOKEN_SECRET ||= 'campaign-test-refresh-secret-only'
const { prisma } = await import('../dist/lib/prisma.js')
prisma.botEnrollment.findMany = async () => []
prisma.botEnrollment.updateMany = async () => ({ count: 0 })
prisma.botClass.findMany = async () => []
const { redeemCode } = await import('../dist/services/promo.service.js')
prisma.ownerPromoCode.findUnique = async () => null
prisma.affiliatePartner.findUnique = async () => null
prisma.affiliateCodeAlias.findUnique = async () => null
const { claimLaunchGift, LAUNCH_GIFT_CAPACITY } = await import('../dist/services/launchGift.service.js')
const { accountOverview } = await import('../dist/services/billing.service.js')

const NOW = new Date('2026-10-31T10:00:00.000Z')
let state
function reset(t) {
  t.mock.timers.enable({ apis: ['Date'], now: NOW })
  state = { subscriptions: [], grant: null, gift: null, redemptions: [], events: [], failSave: false }
}
const user = { id: 'u', role: 'USER', email: 'ordinary@example.com', nickname: null, referralCode: 'FRIENDCODE' }
const subscription = (audience, expiresAt, startsAt = '2026-10-01T10:00:00Z') => ({
  id: audience, userId: 'u', audience, plan: `${audience}_1`, startsAt: new Date(startsAt), expiresAt: new Date(expiresAt),
})
const tx = {
  botEnrollment: { findMany: async () => [] },
  premiumEvent: { create: async ({ data }) => { state.events.push(data); return data } },
  $queryRaw: async () => [],
  user: { findUnique: async () => user, findUniqueOrThrow: async () => user },
  premiumGrant: { findUnique: async () => state.grant },
  billingSubscription: {
    findMany: async ({ where }) => state.subscriptions.filter(row => row.userId === where.userId && row.expiresAt > where.expiresAt.gt && (!where.startsAt || row.startsAt <= where.startsAt.lte)),
    findUnique: async ({ where }) => state.subscriptions.find(row => row.userId === where.userId_audience.userId && row.audience === where.userId_audience.audience) ?? null,
    update: async ({ where, data }) => Object.assign(state.subscriptions.find(row => row.id === where.id), data),
    upsert: async ({ where, create, update }) => {
      const row = state.subscriptions.find(row => row.userId === where.userId_audience.userId && row.audience === where.userId_audience.audience)
      if (row) return Object.assign(row, update)
      const created = { id: `${create.userId}:${create.audience}`, ...create }; state.subscriptions.push(created); return created
    },
  },
  launchGift: {
    findUnique: async () => state.gift,
    findUniqueOrThrow: async () => { assert.ok(state.gift); return state.gift },
    update: async ({ data }) => Object.assign(state.gift, data),
    count: async () => LAUNCH_GIFT_CAPACITY,
    aggregate: async () => ({ _max: { rank: LAUNCH_GIFT_CAPACITY } }),
  },
  campaignRedemption: {
    findUnique: async ({ where: { userId_code } }) => state.redemptions.find(row => row.userId === userId_code.userId && row.code === userId_code.code) ?? null,
    create: async ({ data }) => {
      if (state.failSave) throw new Error('Save failed')
      assert.ok(!state.redemptions.some(row => row.userId === data.userId && row.code === data.code))
      state.redemptions.push(data); return data
    },
  },
}
for (const model of ['user', 'premiumGrant', 'billingSubscription', 'launchGift', 'campaignRedemption']) Object.assign(prisma[model], tx[model])
prisma.promoCode.findUnique = async () => null
let queue = Promise.resolve()
prisma.$transaction = work => {
  const result = queue.then(async () => {
    const before = structuredClone(state)
    try { return await work(tx) } catch (error) { state = before; throw error }
  })
  queue = result.catch(() => {})
  return result
}

test('Firdavss7 gives a Free account three calendar months of PRO, independent of letter case', async t => {
  reset(t)
  const result = await redeemCode('u', ' firdavss7 ')
  assert.deepEqual(result, { ok: true, kind: 'CAMPAIGN', months: 3, startsAt: NOW.toISOString(),
    expiresAt: '2027-01-31T10:00:00.000Z', deferred: false, afterLaunchGift: false })
  assert.equal((await accountOverview('u')).tier, 'PRO')
  assert.equal(state.subscriptions.length, 1)
  assert.equal(state.subscriptions[0].audience, 'PRO')
  assert.equal(state.redemptions[0].code, 'FIRDAVSS7')
})

test('an active launch month stays active and the extra three months follow it without overlap', async t => {
  reset(t)
  state.subscriptions = [subscription('PRO', '2026-11-30T10:00:00Z')]
  state.gift = { userId: 'u', rank: 1, claimedAt: NOW, expiresAt: new Date('2026-11-30T10:00:00Z') }
  const result = await redeemCode('u', 'Firdavss7')
  assert.equal(result.startsAt, '2026-11-30T10:00:00.000Z')
  assert.equal(result.expiresAt, '2027-02-28T10:00:00.000Z')
  assert.equal(result.deferred, true)
  assert.equal(result.afterLaunchGift, true)
  assert.equal(state.subscriptions[0].startsAt.toISOString(), '2026-10-01T10:00:00.000Z')
  const { resolveAccountAccess } = await import('../dist/utils/accessEntitlement.js')
  assert.equal(resolveAccountAccess(null, false, state.subscriptions, new Date('2026-11-30T10:00:00Z')).tier, 'PRO')
  assert.equal(resolveAccountAccess(null, false, state.subscriptions, new Date(result.expiresAt)).tier, 'FREE')
})

test('entering the code before the launch dialog claims the free month still gives one month then three', async t => {
  reset(t)
  state.gift = { userId: 'u', rank: 2, claimedAt: null, expiresAt: null, extended: false }
  const result = await redeemCode('u', 'FIRDAVSS7')
  assert.equal(result.afterLaunchGift, true)
  assert.equal(state.gift.expiresAt.toISOString(), '2026-11-30T10:00:00.000Z')
  assert.equal(result.startsAt, state.gift.expiresAt.toISOString())
  assert.equal(result.expiresAt, '2027-02-28T10:00:00.000Z')
  assert.equal(state.subscriptions[0].startsAt.toISOString(), NOW.toISOString())
  await claimLaunchGift('u')
  assert.equal(state.subscriptions[0].expiresAt.toISOString(), result.expiresAt, 'the delayed launch dialog cannot award another month')
})

test('concurrent or repeated submissions award the campaign only once', async t => {
  reset(t)
  const results = await Promise.all([redeemCode('u', 'FIRDAVSS7'), redeemCode('u', 'Firdavss7')])
  assert.equal(results.filter(result => result.ok).length, 1)
  assert.deepEqual(results.find(result => !result.ok), { ok: false, code: 'ALREADY_USED' })
  assert.equal(state.subscriptions[0].expiresAt.toISOString(), '2027-01-31T10:00:00.000Z')
  assert.deepEqual(await redeemCode('u', 'FIRDAVSS7'), { ok: false, code: 'ALREADY_USED' })
})

test('the reward follows MAX, legacy subscriptions and finite grants without downgrading access', async t => {
  reset(t)
  state.subscriptions = [subscription('PRO', '2026-11-15T10:00:00Z'), subscription('MAX', '2026-12-31T10:00:00Z'), subscription('STUDENT', '2027-01-01T10:00:00Z')]
  state.grant = { plan: 'MAX_3', source: 'OWNER', startsAt: NOW, expiresAt: new Date('2027-02-28T10:00:00Z') }
  const result = await redeemCode('u', 'FIRDAVSS7')
  assert.equal(result.startsAt, '2027-02-28T10:00:00.000Z')
  assert.equal(result.expiresAt, '2027-05-28T10:00:00.000Z')
  assert.equal(result.deferred, true)
  assert.equal(result.afterLaunchGift, false)
  assert.equal((await accountOverview('u')).tier, 'MAX')
  assert.equal(state.subscriptions.find(row => row.audience === 'MAX').expiresAt.toISOString(), '2026-12-31T10:00:00.000Z')
})

test('expired subscriptions restart now and retired welcome trials do not delay PRO', async t => {
  reset(t)
  state.subscriptions = [subscription('PRO', '2026-10-01T10:00:00Z')]
  state.grant = { plan: 'TRIAL_7', source: 'WELCOME', startsAt: NOW, expiresAt: new Date('2027-02-28T10:00:00Z') }
  const result = await redeemCode('u', 'FIRDAVSS7')
  assert.equal(result.deferred, false)
  assert.equal(state.subscriptions[0].startsAt.toISOString(), NOW.toISOString())
  assert.equal((await accountOverview('u')).tier, 'PRO')
})

test('future subscriptions are kept and the campaign follows their full duration', async t => {
  reset(t)
  state.subscriptions = [subscription('PRO', '2027-01-31T10:00:00Z', '2026-12-31T10:00:00Z')]
  const result = await redeemCode('u', 'FIRDAVSS7')
  assert.equal(result.startsAt, '2027-01-31T10:00:00.000Z')
  assert.equal(result.expiresAt, '2027-04-30T10:00:00.000Z')
  assert.equal(state.subscriptions[0].startsAt.toISOString(), '2026-12-31T10:00:00.000Z')
  assert.equal((await accountOverview('u')).tier, 'FREE', 'scheduled paid access must not start early')
})

test('unlimited access remains unlimited', async t => {
  reset(t)
  state.grant = { plan: 'UNLIMITED', source: 'OWNER', startsAt: NOW, expiresAt: null }
  await redeemCode('u', 'FIRDAVSS7')
  assert.equal((await accountOverview('u')).access.kind, 'UNLIMITED')
})

test('a failed redemption save rolls back the subscription extension', async t => {
  reset(t)
  state.failSave = true
  await assert.rejects(redeemCode('u', 'FIRDAVSS7'), /Save failed/)
  assert.equal(state.redemptions.length, 0)
  assert.equal(state.subscriptions.length, 0)
})

test('unknown codes still fail validation', async t => {
  reset(t)
  prisma.user.findUnique = async ({ where }) => where.referralCode ? null : user
  assert.deepEqual(await redeemCode('u', 'NONEXISTENT'), { ok: false, code: 'INVALID_CODE' })
  assert.deepEqual(await redeemCode('u', 'BAD'), { ok: false, code: 'INVALID_CODE' })
  assert.equal(state.redemptions.length, 0)
})

test('Tutor_Juraev activates exactly one calendar month of PRO only when redeemed', async t => {
  reset(t)
  assert.equal((await accountOverview('u')).tier, 'FREE')
  assert.equal(state.subscriptions.length, 0)
  assert.equal(state.redemptions.length, 0)

  const result = await redeemCode('u', ' Tutor_Juraev ')
  assert.deepEqual(result, { ok: true, kind: 'CAMPAIGN', months: 1, startsAt: NOW.toISOString(),
    expiresAt: '2026-11-30T10:00:00.000Z', deferred: false, afterLaunchGift: false })
  assert.equal((await accountOverview('u')).tier, 'PRO')
  assert.equal(state.subscriptions.length, 1)
  assert.equal(state.subscriptions[0].plan, 'PRO_1')
  assert.equal(state.redemptions[0].userId, 'u')
  assert.equal(state.redemptions[0].code, 'TUTOR_JURAEV')
  assert.equal(state.redemptions[0].months, 1)
  assert.equal(state.events.length, 1)
  assert.equal(state.events[0].source, 'PROMO')
  assert.equal(state.events[0].promoCode, 'TUTOR_JURAEV')
  assert.equal(state.events[0].plan, 'PRO_1')
  assert.equal(state.events[0].months, 1)
})

test('Tutor_Juraev cannot be redeemed repeatedly or concurrently, including normalized variants', async t => {
  reset(t)
  const results = await Promise.all([redeemCode('u', 'tutor_juraev'), redeemCode('u', 'TUTORJURAEV')])
  assert.equal(results.filter(result => result.ok).length, 1)
  assert.deepEqual(results.find(result => !result.ok), { ok: false, code: 'ALREADY_USED' })
  assert.deepEqual(await redeemCode('u', 'Tutor_Juraev'), { ok: false, code: 'ALREADY_USED' })
  assert.equal(state.redemptions.length, 1)
  assert.equal(state.events.length, 1)
  assert.equal(state.subscriptions[0].expiresAt.toISOString(), '2026-11-30T10:00:00.000Z')
})

test('only accounts that enter Tutor_Juraev receive Premium and each account may claim once', async t => {
  reset(t)
  await redeemCode('u', 'Tutor_Juraev')
  assert.equal((await accountOverview('u')).tier, 'PRO')
  assert.equal((await accountOverview('other')).tier, 'FREE')
  assert.deepEqual(state.redemptions.map(row => row.userId), ['u'])
  assert.equal((await redeemCode('other', 'Tutor_Juraev')).ok, true)
  assert.equal((await accountOverview('other')).tier, 'PRO')
  assert.deepEqual(state.redemptions.map(row => row.userId), ['u', 'other'])
  assert.equal(state.subscriptions.length, 2)
  assert.deepEqual(await redeemCode('other', 'Tutor_Juraev'), { ok: false, code: 'ALREADY_USED' })
})

test('each campaign retains its own duration and redemption record', async t => {
  reset(t)
  await redeemCode('u', 'Firdavss7')
  const result = await redeemCode('u', 'Tutor_Juraev')
  assert.equal(result.months, 1)
  assert.equal(result.startsAt, '2027-01-31T10:00:00.000Z')
  assert.equal(result.expiresAt, '2027-02-28T10:00:00.000Z')
  assert.equal(result.deferred, true)
  assert.deepEqual(state.redemptions.map(({ code, months }) => ({ code, months })), [
    { code: 'FIRDAVSS7', months: 3 }, { code: 'TUTOR_JURAEV', months: 1 },
  ])
  assert.deepEqual(await redeemCode('u', 'Tutor_Juraev'), { ok: false, code: 'ALREADY_USED' })
  assert.deepEqual(await redeemCode('u', 'Firdavss7'), { ok: false, code: 'ALREADY_USED' })
})

test('Tutor_Juraev follows existing MAX access without downgrading it', async t => {
  reset(t)
  state.subscriptions = [subscription('MAX', '2027-01-31T10:00:00Z')]
  const result = await redeemCode('u', 'Tutor_Juraev')
  assert.equal(result.startsAt, '2027-01-31T10:00:00.000Z')
  assert.equal(result.expiresAt, '2027-02-28T10:00:00.000Z')
  assert.equal((await accountOverview('u')).tier, 'MAX')
  assert.equal(state.subscriptions.find(row => row.audience === 'PRO').plan, 'PRO_1')
})

test('Tutor_Juraev save failure rolls back access and permits a later retry', async t => {
  reset(t)
  state.failSave = true
  await assert.rejects(redeemCode('u', 'Tutor_Juraev'), /Save failed/)
  assert.equal(state.subscriptions.length, 0)
  assert.equal(state.redemptions.length, 0)
  assert.equal(state.events.length, 0)
  state.failSave = false
  assert.equal((await redeemCode('u', 'Tutor_Juraev')).ok, true)
})

test('a different or missing code never grants the Tutor_Juraev reward', async t => {
  reset(t)
  prisma.user.findUnique = async ({ where }) => where.referralCode ? null : user
  for (const code of ['', 'Tutor_Juraev1', 'Tutor_Jurae', 'Tutor_Another']) {
    assert.deepEqual(await redeemCode('u', code), { ok: false, code: 'INVALID_CODE' })
  }
  assert.equal(state.subscriptions.length, 0)
  assert.equal(state.redemptions.length, 0)
  assert.equal(state.events.length, 0)
})
