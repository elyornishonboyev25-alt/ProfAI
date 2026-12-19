import test, { before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/affiliate_test'
process.env.ACCESS_TOKEN_SECRET = 'affiliate-test-access-secret-long-enough'
process.env.REFRESH_TOKEN_SECRET = 'affiliate-test-refresh-secret-long-enough'
process.env.BILLING_PROMO_CODES = '{"SAVE10":{"percent":10}}'
process.env.AUTOMATED_BILLING_ENABLED = 'true'
process.env.PAYME_MERCHANT_ID = 'test-merchant'
process.env.PAYME_SECRET_KEY = 'test-key'
process.env.STRIPE_SECRET_KEY = 'test-stripe-key'
const { default: express } = await import('express')
const { default: billing } = await import('../dist/routes/billing.routes.js')
const { prisma } = await import('../dist/lib/prisma.js')
const { errorHandler } = await import('../dist/middleware/error.js')
const { fixtureAccessToken, installSessionFixtures } = await import('./helpers/authSessions.mjs')
const { fulfillPayment } = await import('../dist/services/billing.service.js')
const { affiliateCommission } = await import('../dist/services/affiliate.service.js')
const { redeemCode } = await import('../dist/services/promo.service.js')
const { ownerPromoSchema, createOwnerPromo } = await import('../dist/services/ownerPromo.service.js')
const { affiliatePromotion, shortAffiliateCode } = await import('../dist/services/affiliate.service.js')
const { billingProduct } = await import('../dist/utils/billingCatalog.js')

const codeA = 'K7M4Q9', codeB = 'R8T2W6'
const legacyA = 'PARTNERABCDEF123456'
const users = [
  { id: 'owner', email: 'elyornishonboyev000@gmail.com' },
  { id: 'other-owner', email: 'firdavsalimqulov998@gmail.com' },
  { id: 'handle-owner', email: 'another@gmail.com', nickname: 'erkinov' },
  { id: 'a', email: 'partner-a@gmail.com' }, { id: 'b', email: 'partner-b@gmail.com' },
  { id: 'customer', email: 'customer@gmail.com' }, { id: 'outsider', email: 'outsider@gmail.com' },
  ...Array.from({ length: 6 }, (_, i) => ({ id: `buyer${i}`, email: `buyer${i}@gmail.com` })),
].map(user => ({ ...user, role: 'USER', fullName: user.id, createdAt: new Date('2026-01-01') }))
let partners, aliases, referrals, orders, commissions, bonuses, subscriptions, server, base, restoreSessions
let transactionQueue = Promise.resolve()
const original = []
function replace(target, key, value) { original.push(() => { target[key] = value }); target[key] = value }
function matches(row, where = {}) {
  return Object.entries(where).every(([key, value]) => {
    if (value && typeof value === 'object' && !(value instanceof Date)) {
      if ('in' in value) return value.in.includes(row[key])
      if ('not' in value) return row[key] !== value.not
      return true
    }
    return row[key] === value
  })
}
function project(row, select) {
  if (!row || !select) return row
  return Object.fromEntries(Object.entries(select).filter(([, value]) => value).map(([key, value]) => [key,
    typeof value === 'object' ? project(row[key], value.select) : row[key]]))
}
const lookup = rows => async ({ where, select }) => project(rows().find(row => matches(row, where)) ?? null, select)
const list = rows => async ({ where, select, skip = 0, take = 20 }) => rows().filter(row => matches(row, where)).slice(skip, skip + take).map(row => project(row, select))
const count = rows => async ({ where } = {}) => rows().filter(row => matches(row, where)).length
const call = async (path, options = {}) => {
  const { user = 'owner', method = 'GET', body } = options
  const response = await fetch(`${base}${path}`, { method,
    headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${fixtureAccessToken({ sub: user, role: 'USER' })}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}) })
  return { status: response.status, body: await response.json(), cache: response.headers.get('cache-control') }
}

before(async () => {
  replace(prisma.xpEvent, 'createMany', async () => ({ count: 1 }))
  replace(prisma.user, 'findUnique', lookup(() => users))
  replace(prisma.user, 'findUniqueOrThrow', async args => { const user = await prisma.user.findUnique(args); assert.ok(user); return user })
  replace(prisma.ownerPromoCode, 'findUnique', async () => null)
  replace(prisma.promoCode, 'findUnique', async () => null)
  replace(prisma.premiumEvent, 'create', async ({ data }) => data)
  replace(prisma.affiliatePartner, 'findUnique', lookup(() => partners))
  replace(prisma.affiliateCodeAlias, 'findUnique', async ({ where, select, include }) => {
    const alias = aliases.find(row => row.code === where.code)
    return alias ? project(include?.partner ? { ...alias, partner: partners.find(row => row.id === alias.partnerId) } : alias, select) : null
  })
  replace(prisma.affiliateCodeAlias, 'count', async ({ where }) => aliases.filter(row => row.partnerId === where.partnerId).length)
  replace(prisma.affiliateCodeAlias, 'upsert', async ({ where, create }) => {
    let alias = aliases.find(row => row.code === where.code)
    if (!alias) { alias = { ...create, createdAt: new Date() }; aliases.push(alias) }
    return alias
  })
  replace(prisma.affiliatePartner, 'findUniqueOrThrow', async args => { const partner = await prisma.affiliatePartner.findUnique(args); assert.ok(partner); return partner })
  replace(prisma.affiliatePartner, 'findMany', async args => list(() => partners.map(row => ({ ...row, user: users.find(user => user.id === row.userId) ?? null })))(args))
  replace(prisma.affiliatePartner, 'count', count(() => partners))
  replace(prisma.affiliatePartner, 'create', async ({ data }) => {
    if (partners.some(partner => partner.email === data.email)) throw Object.assign(new Error('duplicate'), { code: 'P2002' })
    const partner = { id: `partner-${partners.length}`, active: true, joinedAt: null, sponsorId: null, sponsorLinkedAt: null, createdAt: new Date(), _count: { referrals: 0 }, ...data }
    partners.push(partner); return partner
  })
  replace(prisma.affiliatePartner, 'updateMany', async ({ where, data }) => {
    const partner = partners.find(row => matches(row, where)); if (partner) Object.assign(partner, data)
    return { count: partner ? 1 : 0 }
  })
  replace(prisma.affiliatePartner, 'update', async ({ where, data }) => Object.assign(partners.find(row => matches(row, where)), data))
  replace(prisma.affiliateReferral, 'findUnique', async ({ where, select }) => {
    const referral = referrals.find(row => matches(row, where))
    if (!referral) return null
    return project({ ...referral, partner: partners.find(row => row.id === referral.partnerId) }, select)
  })
  replace(prisma.affiliateReferral, 'upsert', async ({ where, create }) => {
    let referral = referrals.find(row => matches(row, where))
    if (!referral) { referral = { ...create, createdAt: new Date(), user: users.find(user => user.id === create.userId) }; referrals.push(referral) }
    return referral
  })
  replace(prisma.affiliateReferral, 'findMany', list(() => referrals))
  replace(prisma.affiliateReferral, 'count', count(() => referrals))
  replace(prisma.paymentRequest, 'findMany', list(() => orders))
  replace(prisma.paymentRequest, 'count', count(() => orders))
  replace(prisma.paymentRequest, 'findFirst', async ({ where }) => orders.find(row => matches(row, where)) ?? null)
  replace(prisma.paymentRequest, 'create', async ({ data }) => {
    const order = { id: `order-${orders.length}`, status: 'PENDING', affiliateCommissionMinor: 0, affiliatePaidAt: null, affiliatePayoutStatus: null,
      createdAt: new Date(), performedAt: null, ...data, user: users.find(user => user.id === data.userId) }
    orders.push(order); return order
  })
  replace(prisma.paymentRequest, 'updateMany', async ({ where, data }) => {
    const found = orders.filter(row => matches(row, where)); found.forEach(row => Object.assign(row, data)); return { count: found.length }
  })
  replace(prisma.affiliateCommission, 'create', async ({ data }) => {
    assert.equal(commissions.some(row => row.paymentId === data.paymentId), false, 'one ledger entry per invoice')
    const row = { id: `commission-${commissions.length}`, paidAt: null, reversedAt: null, payoutStatus: 'WAITING_SETUP', createdAt: new Date(), ...data }
    commissions.push(row); return row
  })
  replace(prisma.affiliateCommission, 'count', count(() => commissions))
  replace(prisma.affiliateCommission, 'findUnique', lookup(() => commissions))
  replace(prisma.affiliateCommission, 'updateMany', async ({ where, data }) => { const rows = commissions.filter(row => matches(row, where)); rows.forEach(row => Object.assign(row, data)); return { count: rows.length } })
  replace(prisma.affiliateCommission, 'aggregate', async ({ where }) => { const rows = commissions.filter(row => matches(row, where)); return { _count: rows.length, _sum: { commissionMinor: rows.reduce((s, row) => s + row.commissionMinor, 0) } } })
  replace(prisma.affiliateBonus, 'create', async ({ data }) => { assert.equal(bonuses.some(row => row.commissionId === data.commissionId), false); const row = { id: `bonus-${bonuses.length}`, createdAt: new Date(), reversedAt: null, paidAt: null, ...data }; bonuses.push(row); return row })
  replace(prisma.affiliateBonus, 'findMany', async args => list(() => bonuses.map(row => ({ ...row, sourcePartner: { user: users.find(user => user.id === partners.find(partner => partner.id === row.sourcePartnerId)?.userId) ?? null } })))(args))
  replace(prisma.affiliateBonus, 'count', count(() => bonuses))
  replace(prisma.affiliateBonus, 'findFirst', async ({ where }) => bonuses.find(row => matches(row, where)) ?? null)
  replace(prisma.affiliateBonus, 'updateMany', async ({ where, data }) => { const rows = bonuses.filter(row => matches(row, where)); rows.forEach(row => Object.assign(row, data)); return { count: rows.length } })
  replace(prisma.affiliateBonus, 'groupBy', async ({ where }) => ['UZS', 'USD'].map(currency => ({ currency, _sum: { bonusMinor: bonuses.filter(row => matches(row, where) && row.currency === currency).reduce((s,row) => s + row.bonusMinor, 0) } })))
  replace(prisma.affiliateCommission, 'findMany', async args => list(() => commissions.map(row => ({ ...row, payment: orders.find(order => order.id === row.paymentId) ?? null })))(args))
  replace(prisma.affiliateCommission, 'groupBy', async ({ where, by }) => {
    const grouped = new Map()
    for (const entry of commissions.filter(row => matches(row, where))) {
      const key = `${entry.currency}:${by.includes('paidAt') ? entry.paidAt ?? 'pending' : ''}`
      const row = grouped.get(key) ?? { currency: entry.currency, paidAt: entry.paidAt, _sum: { commissionMinor: 0 }, _count: 0 }
      row._sum.commissionMinor += entry.commissionMinor; row._count++
      grouped.set(key, row)
    }
    return [...grouped.values()]
  })
  replace(prisma.billingSubscription, 'findUnique', async () => subscriptions[0] ?? null)
  replace(prisma.billingSubscription, 'upsert', async ({ create, update }) => { if (subscriptions.length) Object.assign(subscriptions[0], update); else subscriptions.push(create) })
  replace(prisma.telegramLink, 'findUnique', async () => null)
  replace(prisma.wheelSpin, 'findFirst', async () => ({ id: 'wheel', percent: 50, usedAt: null, expiresAt: new Date(Date.now() + 600000) }))
  replace(prisma, '$transaction', work => {
    const result = transactionQueue.then(async () => {
      const saved = structuredClone({ partners, aliases, referrals, orders, commissions, bonuses, subscriptions })
      try { return await work(prisma) } catch (error) { ({ partners, aliases, referrals, orders, commissions, bonuses, subscriptions } = saved); throw error }
    })
    transactionQueue = result.catch(() => {})
    return result
  })
  restoreSessions = installSessionFixtures(prisma)
  const app = express(); app.use(express.json()); app.use('/billing', billing); app.use(errorHandler)
  server = await new Promise(resolve => { const result = app.listen(0, '127.0.0.1', () => resolve(result)) })
  base = `http://127.0.0.1:${server.address().port}`
})
beforeEach(() => {
  partners = [
    { id: 'pa', email: 'partner-a@gmail.com', code: codeA, active: true, userId: 'a', createdAt: new Date(), _count: { referrals: 0 } },
    { id: 'pb', email: 'partner-b@gmail.com', code: codeB, active: true, userId: 'b', createdAt: new Date(), _count: { referrals: 0 } },
  ]
  aliases = []; referrals = []; orders = []; commissions = []; bonuses = []; subscriptions = []
})
after(async () => { await new Promise(resolve => server.close(resolve)); restoreSessions(); original.reverse().forEach(restore => restore()); await prisma.$disconnect() })

test('only owners invite, list and pause partners; Gmail invitations work before signup', async () => {
  assert.equal((await call('/billing/affiliates/owner', { user: null })).status, 401)
  for (const user of ['a', 'customer', 'outsider']) {
    assert.equal((await call('/billing/affiliates/owner', { user })).status, 403)
    assert.equal((await call('/billing/affiliates/owner', { user, method: 'POST', body: { email: 'new@gmail.com' } })).status, 403)
    assert.equal((await call('/billing/affiliates/owner/pa', { user, method: 'PATCH', body: { active: false } })).status, 403)
  }
  const invited = await call('/billing/affiliates/owner', { method: 'POST', body: { email: '  New.Partner@Gmail.com  ' } })
  assert.equal(invited.status, 201); assert.equal(invited.body.email, 'new.partner@gmail.com')
  assert.match(invited.body.code, /^[A-HJ-NP-Z2-9]{6}$/)
  assert.equal((await call('/billing/affiliates/owner', { method: 'POST', body: { email: 'new.partner@gmail.com' } })).status, 409)
  assert.equal((await call('/billing/affiliates/owner', { method: 'POST', body: { email: 'someone@example.com' } })).status, 400)
  users.push({ id: 'new', email: 'new.partner@gmail.com', role: 'USER' })
  try { assert.equal((await call('/billing/affiliates/me', { user: 'new' })).body.partner.code, invited.body.code) }
  finally { users.pop() }
  assert.equal((await call('/billing/affiliates/owner', { user: 'owner' })).cache, 'no-store')
})

test('only the saved Elyor000 account can edit codes, including when another owner or owner handle is authorised elsewhere', async () => {
  for (const user of [null, 'a', 'customer', 'other-owner', 'handle-owner']) {
    const result = await call('/billing/affiliates/owner/pa/code', { user, method: 'PATCH', body: { code: 'ELYOR', expectedCode: codeA } })
    assert.equal(result.status, user ? 403 : 401)
  }
  assert.equal((await call('/billing/affiliates/owner', { user: 'other-owner' })).status, 200)
  assert.equal((await call('/billing/affiliates/owner', { user: 'handle-owner' })).status, 200)
  await call('/billing/affiliates/owner/pa', { user: 'other-owner', method: 'PATCH', body: { active: true, code: 'ELYOR' } })
  assert.equal(partners[0].code, codeA, 'the activation endpoint cannot be used to smuggle a code change')
  const rename = body => call('/billing/affiliates/owner/pa/code', { method: 'PATCH', body })
  for (const code of ['FOUR', 'A'.repeat(21), 'ABC_D', 'A B C', '<CODE>']) assert.equal((await rename({ code, expectedCode: codeA })).status, 400)
  assert.equal((await rename({ code: 'ELYOR', expectedCode: codeA, active: true })).status, 400)
  assert.equal((await rename({ code: ' elyor ', expectedCode: codeA })).status, 200)
  assert.equal(partners[0].code, 'ELYOR')
  assert.equal((await call('/billing/affiliates/me', { user: 'a' })).body.partner.code, 'ELYOR', 'a five-letter custom code is not automatically regenerated')
  assert.equal((await rename({ code: 'ELYOR', expectedCode: codeA })).status, 200, 'retry after a lost response is idempotent')
  assert.equal((await rename({ code: 'NEXT55', expectedCode: codeA })).body.code, 'CODE_CHANGED')
  assert.equal(aliases.length, 1)
})

test('manual codes support up to twenty characters and remain stable through account loads, links and legacy shortening', async () => {
  const rename = (code, expectedCode) => call('/billing/affiliates/owner/pa/code', { method: 'PATCH', body: { code, expectedCode } })
  const long = 'IELTS2026PREMIUMCODE'
  assert.equal(long.length, 20)
  assert.equal((await rename('satpremium', codeA)).status, 200)
  assert.equal((await call('/billing/affiliates/me', { user: 'a' })).body.partner.code, 'SATPREMIUM')
  assert.equal((await rename(long, 'SATPREMIUM')).status, 200)
  assert.equal((await call('/billing/affiliates/me', { user: 'a' })).body.partner.code, long)
  const owner = await call('/billing/affiliates/owner')
  assert.equal(owner.body.items.find(row => row.id === 'pa').code, long)
  assert.equal((await affiliatePromotion(long, billingProduct('PRO_1'), 'customer')).percent, 20)
  assert.equal((await affiliatePromotion('SATPREMIUM', billingProduct('PRO_1'), 'customer')).partnerId, 'pa')
  assert.equal((await join('outsider', long)).status, 201)
  assert.equal(partners.find(row => row.email === 'outsider@gmail.com').sponsorId, 'pa')
  assert.equal((await rename(legacyA, long)).status, 200)
  assert.equal((await call('/billing/affiliates/me', { user: 'a' })).body.partner.code, legacyA, 'a manually selected legacy-shaped code is not regenerated')
  assert.equal((await affiliatePromotion(long, billingProduct('PRO_1'), 'customer')).partnerId, 'pa')
})

test('renaming repeatedly preserves old buyer links, partner invitations and short and legacy codes without changing attribution', async () => {
  partners[0].legacyCode = legacyA
  await call('/billing/affiliates/claim', { user: 'customer', method: 'POST', body: { code: codeA } })
  const rename = (code, expectedCode) => call('/billing/affiliates/owner/pa/code', { method: 'PATCH', body: { code, expectedCode } })
  assert.equal((await rename('ELYOR', codeA)).status, 200)
  assert.equal((await rename('STUDY6', 'ELYOR')).status, 200)
  for (const code of [codeA, 'ELYOR', 'STUDY6', legacyA]) {
    const result = await call('/billing/affiliates/claim', { user: 'customer', method: 'POST', body: { code } })
    assert.equal(result.status, 200); assert.equal(result.body.code, 'STUDY6')
    assert.equal((await affiliatePromotion(code, billingProduct('PRO_1'), 'customer')).partnerId, 'pa')
  }
  assert.equal(referrals.length, 1)
  const enrolled = await join('outsider', 'ELYOR')
  assert.equal(enrolled.status, 201)
  assert.equal(partners.find(row => row.email === 'outsider@gmail.com').sponsorId, 'pa')
  await assert.rejects(createOwnerPromo('owner', { code: codeA, kind: 'DISCOUNT', percent: 20 }), error => error.code === 'PROMO_EXISTS')
  assert.equal((await call('/billing/affiliates/owner/pb/code', { method: 'PATCH', body: { code: 'ELYOR', expectedCode: codeB } })).body.code, 'PROMO_EXISTS')
  assert.equal((await rename(codeA, 'STUDY6')).status, 200, 'the same partner can return to one of its own aliases')
  assert.equal((await affiliatePromotion('STUDY6', billingProduct('PRO_1'), 'customer')).partnerId, 'pa')
})

test('conflicting or concurrent edits cannot take another code, and renaming does not activate a paused partner', async () => {
  const edit = (id, code, expectedCode) => call(`/billing/affiliates/owner/${id}/code`, { method: 'PATCH', body: { code, expectedCode } })
  assert.equal((await edit('pa', 'SAVE10', codeA)).body.code, 'PROMO_EXISTS')
  assert.equal((await edit('pa', codeB, codeA)).body.code, 'PROMO_EXISTS')
  assert.equal((await edit('missing', 'ELYOR', codeA)).status, 404)
  const attempts = await Promise.all([edit('pa', 'GROUP5', codeA), edit('pb', 'GROUP5', codeB)])
  assert.deepEqual(attempts.map(result => result.status).sort(), [200, 409])
  const selected = partners.find(row => row.code === 'GROUP5')
  selected.active = false
  assert.equal((await edit(selected.id, 'NEXT55', 'GROUP5')).status, 200)
  assert.equal(selected.active, false)
  assert.equal((await call('/billing/affiliates/claim', { user: 'customer', method: 'POST', body: { code: 'GROUP5' } })).body.code, 'PARTNER_CODE_INACTIVE')
})

test('manual codes cannot shadow an owner discount, personal reward or referral code', async () => {
  const owner = prisma.ownerPromoCode.findUnique, personal = prisma.promoCode.findUnique, user = prisma.user.findUnique
  prisma.ownerPromoCode.findUnique = async args => args.where.key === 'OWN123' ? { key: 'OWN123' } : owner(args)
  prisma.promoCode.findUnique = async args => args.where.code === 'PRIV55' ? { code: 'PRIV55' } : personal(args)
  prisma.user.findUnique = async args => args.where.referralCode === 'REF123' ? { id: 'referrer' } : user(args)
  try {
    for (const code of ['OWN123', 'PRIV55', 'REF123']) {
      const result = await call('/billing/affiliates/owner/pa/code', { method: 'PATCH', body: { code, expectedCode: codeA } })
      assert.equal(result.body.code, 'PROMO_EXISTS')
    }
    assert.equal(partners[0].code, codeA); assert.equal(aliases.length, 0)
  } finally { prisma.ownerPromoCode.findUnique = owner; prisma.promoCode.findUnique = personal; prisma.user.findUnique = user }
})

test('claims survive reload, are idempotent and reject self-referral, replacement and paused codes', async () => {
  const claim = (code, user = 'customer') => call('/billing/affiliates/claim', { user, method: 'POST', body: { code } })
  assert.equal((await claim(codeA, 'a')).body.code, 'SELF_REFERRAL')
  assert.equal((await claim(codeA)).status, 200)
  assert.equal((await claim(codeA)).status, 200); assert.equal(referrals.length, 1)
  assert.equal((await call('/billing/affiliates/referral', { user: 'customer' })).body.code, codeA)
  assert.equal((await claim(codeB)).body.code, 'ALREADY_CLAIMED')
  await call('/billing/affiliates/owner/pa', { method: 'PATCH', body: { active: false } })
  const pausedAccount = await call('/billing/affiliates/me', { user: 'a' })
  assert.equal(pausedAccount.status, 200)
  assert.equal(pausedAccount.body.partner.code, codeA)
  assert.equal(pausedAccount.body.partner.active, false, 'pausing a code does not hide the Gmail owner’s dashboard')
  assert.equal((await claim(codeA, 'outsider')).status, 400)
  assert.equal((await claim(codeA, 'outsider')).body.code, 'PARTNER_CODE_INACTIVE')
  assert.equal((await call(`/billing/quote?product=PRO_1&currency=USD&promoCode=${codeA}`, { user: 'outsider' })).body.code, 'PARTNER_CODE_INACTIVE')
  assert.equal((await call('/billing/affiliates/referral', { user: 'customer' })).body.code, null)
})

test('signup invitation capture uses the same partner attribution and discount; general owner codes cannot shadow partner codes', async () => {
  assert.deepEqual(await redeemCode('customer', codeA), { ok: true, kind: 'DISCOUNT', code: codeA, percent: 20, partner: true })
  assert.equal(referrals.length, 1)
  await redeemCode('customer', codeA); assert.equal(referrals.length, 1)
  assert.equal((await call('/billing/affiliates/referral', { user: 'customer' })).body.code, codeA)
  assert.equal(ownerPromoSchema.safeParse({ code: legacyA, kind: 'DISCOUNT', percent: 20 }).success, false)
  await assert.rejects(createOwnerPromo('owner', { code: codeA, kind: 'DISCOUNT', percent: 20 }), error => error.code === 'PROMO_EXISTS')
})

test('existing partner codes become six characters once, while old buyer and sponsor links keep working', async () => {
  partners[0].code = legacyA
  const result = await call('/billing/affiliates/me', { user: 'a' })
  const short = result.body.partner.code
  assert.match(short, /^[A-HJ-NP-Z2-9]{6}$/)
  assert.equal(partners[0].legacyCode, legacyA)
  assert.equal((await shortAffiliateCode({ id: 'pa', code: legacyA })).code, short, 'a stale concurrent reader does not allocate another code')
  assert.equal((await call('/billing/affiliates/me', { user: 'a' })).body.partner.code, short)
  assert.equal((await call('/billing/affiliates/owner')).body.items.find(row => row.id === 'pa').code, short)
  const claim = await call('/billing/affiliates/claim', { user: 'customer', method: 'POST', body: { code: legacyA.toLowerCase() } })
  assert.equal(claim.body.code, short)
  assert.equal((await call('/billing/affiliates/referral', { user: 'customer' })).body.code, short)
  const oldQuote = await call(`/billing/quote?product=PRO_1&currency=USD&promoCode=${legacyA}`, { user: 'customer' })
  const newQuote = await call(`/billing/quote?product=PRO_1&currency=USD&promoCode=${short.toLowerCase()}`, { user: 'customer' })
  assert.equal(oldQuote.status, 200); assert.equal(newQuote.status, 200)
  assert.equal(newQuote.body.amountUsd, oldQuote.body.amountUsd)
  assert.equal(newQuote.body.partnerPromo, true)
  const enrolled = await join('outsider', legacyA.toLowerCase())
  assert.equal(enrolled.status, 201)
  assert.equal(partners.find(row => row.email === 'outsider@gmail.com').sponsorId, 'pa')
  assert.equal((await redeemCode('buyer0', legacyA)).code, short)
})

test('ordinary six-character checkout promotions retain their meaning and do not claim a partner', async () => {
  const saved = prisma.ownerPromoCode.findUnique
  prisma.ownerPromoCode.findUnique = async ({ where }) => where.key === 'SAVE20' ? { key: 'SAVE20', kind: 'DISCOUNT', active: true, percent: 10 } : null
  try {
    const result = await call('/billing/affiliates/claim', { user: 'customer', method: 'POST', body: { code: 'save20', optional: true } })
    assert.deepEqual(result.body, { code: null }); assert.equal(referrals.length, 0)
    assert.equal((await affiliatePromotion('save20', billingProduct('PRO_1'), 'customer')).percent, 10)
    assert.equal((await call('/billing/affiliates/claim', { user: 'customer', method: 'POST', body: { code: 'SAVE20' } })).status, 400)
    assert.equal((await affiliatePromotion('save10', billingProduct('PRO_1'), 'customer')).percent, 10)
  } finally { prisma.ownerPromoCode.findUnique = saved }
})

test('short-code allocation retries occupied owner, personal, referral and partner codes', async () => {
  const owner = prisma.ownerPromoCode.findUnique, personal = prisma.promoCode.findUnique
  const user = prisma.user.findUnique, partner = prisma.affiliatePartner.findUnique
  const blocked = []
  let ownerBlocked = false, personalBlocked = false, referralBlocked = false, partnerBlocked = false
  prisma.ownerPromoCode.findUnique = async ({ where }) => {
    if (ownerBlocked) return null
    ownerBlocked = true; blocked.push(where.key); return { key: where.key }
  }
  prisma.promoCode.findUnique = async ({ where }) => {
    if (personalBlocked) return null
    personalBlocked = true; blocked.push(where.code); return { code: where.code }
  }
  prisma.user.findUnique = async args => {
    if (!args.where.referralCode || referralBlocked) return user(args)
    referralBlocked = true; blocked.push(args.where.referralCode); return { id: 'referral-owner' }
  }
  prisma.affiliatePartner.findUnique = async args => {
    if (!args.where.code || partnerBlocked) return partner(args)
    partnerBlocked = true; blocked.push(args.where.code); return { id: 'occupied' }
  }
  try {
    const result = await call('/billing/affiliates/owner', { method: 'POST', body: { email: 'new@gmail.com' } })
    assert.equal(result.status, 201); assert.match(result.body.code, /^[A-HJ-NP-Z2-9]{6}$/)
    assert.equal(blocked.length, 4); assert.equal(blocked.includes(result.body.code), false)
  } finally {
    prisma.ownerPromoCode.findUnique = owner; prisma.promoCode.findUnique = personal
    prisma.user.findUnique = user; prisma.affiliatePartner.findUnique = partner
  }
})

test('20% off ignores wheel stacking; signed quotes prevent changing partner or amount', async t => {
  t.mock.method(globalThis, 'fetch', async function(input, init) {
    if (String(input).startsWith('https://cbu.uz/')) return { ok: true, json: async () => [{ Ccy: 'USD', Nominal: '1', Rate: '13000', Date: new Date().toISOString().slice(0, 10).split('-').reverse().join('.') }] }
    return fetchOriginal(input, init)
  })
  const quote = await call(`/billing/quote?product=PRO_1&currency=UZS&promoCode=${codeA}`, { user: 'customer' })
  assert.equal(quote.status, 200); assert.equal(quote.body.amountUsd, 479); assert.equal(quote.body.amountUzs, 62270)
  assert.equal((await call('/billing/affiliates/owner/pa/code', { method: 'PATCH', body: { code: 'MANUA5', expectedCode: codeA } })).status, 200)
  const purchase = promoCode => call('/billing/checkout', { user: 'customer', method: 'POST', body: { product: 'PRO_1', currency: 'UZS', provider: 'PAYME', quote: quote.body.token, promoCode } })
  assert.equal((await purchase(codeB)).status, 409); assert.equal(orders.length, 0)
  assert.equal((await purchase(codeA)).status, 201)
  assert.equal(orders[0].affiliatePartnerId, 'pa'); assert.equal(orders[0].wheelSpinId, null)
  assert.equal(orders[0].amountMinor, 6227000); assert.equal(commissions.length, 0)
  assert.equal(referrals[0].partnerId, 'pa')
})
const fetchOriginal = globalThis.fetch

test('only confirmed payment earns 20% of actual money; repeated callbacks cannot duplicate commission', async () => {
  const quote = await call(`/billing/quote?product=PRO_1&currency=USD&promoCode=${codeA}`, { user: 'customer' })
  // Create a pending invoice without calling an external payment service.
  const order = await prisma.paymentRequest.create({ data: { userId: 'customer', affiliatePartnerId: 'pa', currency: 'USD', amountMinor: quote.body.amountUsd, amountUzs: 0, plan: 'PRO_1', audience: 'PRO', months: 1 } })
  assert.equal(order.amountMinor, 479)
  assert.equal((await call('/billing/affiliates/me', { user: 'a' })).body.summary.find(row => row.currency === 'USD').earned, 0)
  await prisma.$transaction(tx => fulfillPayment(tx, order, 'STRIPE'))
  assert.equal(commissions[0].commissionMinor, 95); assert.equal(commissions[0].payoutStatus, 'WAITING_SETUP')
  assert.equal(commissions[0].paidAt, null); assert.equal(subscriptions.length, 1)
  const expires = subscriptions[0].expiresAt.getTime()
  assert.equal(await prisma.$transaction(tx => fulfillPayment(tx, order, 'STRIPE')), false)
  assert.equal(commissions.length, 1)
  assert.equal(subscriptions[0].expiresAt.getTime(), expires)
  const account = (await call('/billing/affiliates/me', { user: 'a' })).body
  assert.equal(account.payoutReady, false)
  assert.deepEqual(account.summary.find(row => row.currency === 'USD'), { currency: 'USD', ownEarned: 95, bonusEarned: 0, earned: 95, paid: 0, pending: 95, sales: 1 })
  assert.equal(affiliateCommission(8000000), 1600000)
})

test('partner views cannot select another partner, leak buyer email or include another partner sales', async () => {
  await call('/billing/affiliates/claim', { user: 'customer', method: 'POST', body: { code: codeA } })
  await call('/billing/affiliates/claim', { user: 'outsider', method: 'POST', body: { code: codeB } })
  for (const [partnerId, userId] of [['pa', 'customer'], ['pb', 'outsider']]) {
    const order = await prisma.paymentRequest.create({ data: { userId, affiliatePartnerId: partnerId, currency: 'UZS', amountMinor: 8000000, amountUzs: 80000, plan: 'PRO_1', audience: 'PRO', months: 1 } })
    await prisma.$transaction(tx => fulfillPayment(tx, order, 'PAYME'))
  }
  const activity = await call('/billing/affiliates/me/activity?partnerId=pb', { user: 'a' })
  assert.equal(activity.body.items.length, 1); assert.equal(activity.body.items[0].user.fullName, 'customer')
  assert.equal(JSON.stringify(activity.body).includes('customer@gmail.com'), false)
  const sales = await call('/billing/affiliates/me/sales?partnerId=pb', { user: 'a' })
  assert.equal(sales.body.total, 1); assert.equal(sales.body.items[0].user.fullName, 'customer')
  assert.equal(JSON.stringify(sales.body).includes('customer@gmail.com'), false)
  assert.equal((await call('/billing/affiliates/owner/pb/sales', { user: 'a' })).status, 403)
  assert.equal((await call('/billing/affiliates/me/sales', { user: 'customer' })).status, 403)
  assert.equal((await call('/billing/affiliates/me/activity?page=0', { user: 'a' })).status, 400)
})

test('commission creation failure rolls back fulfillment; anonymized purchases retain earned balances', async () => {
  const order = await prisma.paymentRequest.create({ data: { userId: 'customer', affiliatePartnerId: 'pa', currency: 'UZS', amountMinor: 8000000, amountUzs: 80000, plan: 'PRO_1', audience: 'PRO', months: 1 } })
  const create = prisma.affiliateCommission.create
  prisma.affiliateCommission.create = async () => { throw new Error('ledger write failed') }
  try { await assert.rejects(prisma.$transaction(tx => fulfillPayment(tx, order, 'PAYME')), /ledger write failed/) }
  finally { prisma.affiliateCommission.create = create }
  assert.equal(orders[0].status, 'PENDING'); assert.equal(subscriptions.length, 0); assert.equal(commissions.length, 0)
  await prisma.$transaction(tx => fulfillPayment(tx, orders[0], 'PAYME'))
  // Payment deletion uses the migration's ON DELETE SET NULL ledger relation.
  orders = []; commissions[0].paymentId = null
  const account = (await call('/billing/affiliates/me', { user: 'a' })).body
  assert.equal(account.summary.find(row => row.currency === 'UZS').earned, 1600000)
  const sales = (await call('/billing/affiliates/me/sales', { user: 'a' })).body
  assert.equal(sales.items[0].user.fullName, null); assert.equal(sales.items[0].affiliateCommissionMinor, 1600000)
})

const join = (user, sponsorCode) => call('/billing/affiliates/join', { user, method: 'POST', body: { accepted: true, termsVersion: '2026-12-17', ...(sponsorCode ? { sponsorCode } : {}) } })
async function purchase(partnerId, userId = 'customer', createdAt = new Date()) {
  const order = await prisma.paymentRequest.create({ data: { userId, affiliatePartnerId: partnerId, currency: 'UZS', amountMinor: 8000000, amountUzs: 80000, plan: 'PRO_1', audience: 'PRO', months: 1, createdAt } })
  await prisma.$transaction(tx => fulfillPayment(tx, order, 'CLICK'))
  return order
}
test('any verified account can enroll for free, acceptance is required and inviter is immutable', async () => {
  assert.equal((await call('/billing/affiliates/join', { user: null, method: 'POST', body: {} })).status, 401)
  assert.equal((await call('/billing/affiliates/join', { user: 'customer', method: 'POST', body: { accepted: false, termsVersion: '2026-12-17' } })).status, 400)
  const enrolled = await join('customer', codeA)
  assert.equal(enrolled.status, 201)
  const record = partners.find(p => p.email === 'customer@gmail.com')
  assert.equal(record.sponsorId, 'pa'); assert.ok(record.joinedAt)
  const repeated = await join('customer', codeB)
  assert.equal(repeated.body.partner.code, record.code); assert.equal(record.sponsorId, 'pa')
  const plain = await join('outsider')
  assert.equal(plain.status, 201); assert.equal(partners.find(p => p.id === plain.body.partner.id).sponsorId, null)
  assert.equal(commissions.length, 0); assert.equal(bonuses.length, 0)
})
test('inviter receives only 10 percent of direct commission, never commission on a bonus or a third-level sale', async () => {
  await join('b', codeA)
  const c = (await join('outsider', codeB)).body.partner
  await purchase('pb', 'buyer0')
  assert.equal(commissions[0].commissionMinor, 1600000)
  assert.equal(bonuses[0].partnerId, 'pa'); assert.equal(bonuses[0].bonusMinor, 160000)
  await purchase(c.id, 'buyer1')
  assert.equal(bonuses.length, 2)
  assert.equal(bonuses[1].partnerId, 'pb')
  const a = (await call('/billing/affiliates/me', { user: 'a' })).body
  assert.equal(a.summary[0].ownEarned, 0); assert.equal(a.summary[0].bonusEarned, 160000)
  assert.equal(a.eligibility.qualifiedBuyers, 1, 'third-level buyers do not qualify A')
  const b = (await call('/billing/affiliates/me', { user: 'b' })).body
  assert.equal(b.summary[0].ownEarned, 1600000); assert.equal(b.summary[0].bonusEarned, 160000)
  const history = await call('/billing/affiliates/me/bonuses', { user: 'a' })
  assert.equal(history.body.total, 1); assert.equal(history.body.items[0].affiliateCommissionMinor, 160000)
  assert.equal(history.body.items[0].sourceCommissionMinor, 1600000); assert.equal(history.body.items[0].user.fullName, 'b')
  assert.equal(JSON.stringify(history.body).includes('@gmail.com'), false)
  const team = await call('/billing/affiliates/me/partners', { user: 'a' })
  assert.equal(team.body.items.length, 1); assert.equal(team.body.items[0].id, 'pb')
  assert.equal(team.body.items[0].sales, 1); assert.equal(team.body.items[0].directEarned[0].amountMinor, 1600000)
  assert.equal((await call('/billing/affiliates/owner/pb/bonuses', { user: 'a' })).status, 403)
})
test('withdrawal requires five distinct confirmed buyers across own and direct partner sales', async () => {
  await join('b', codeA)
  await purchase('pa', 'buyer0'); await purchase('pb', 'buyer0')
  for (const buyer of ['buyer1', 'buyer2', 'buyer3']) await purchase('pb', buyer)
  let a = (await call('/billing/affiliates/me', { user: 'a' })).body
  assert.equal(a.eligibility.qualifiedBuyers, 4)
  assert.equal((await call('/billing/affiliates/me/withdraw', { user: 'a', method: 'POST' })).body.code, 'BUYERS_REQUIRED')
  await purchase('pa', 'buyer4')
  a = (await call('/billing/affiliates/me', { user: 'a' })).body
  assert.equal(a.eligibility.unlocked, true); assert.equal(a.eligibility.qualifiedBuyers, 5)
  assert.equal((await call('/billing/affiliates/me/withdraw', { user: 'a', method: 'POST' })).body.code, 'PAYOUT_NOT_CONNECTED')
})
test('confirmed reversal removes direct and sponsor earnings and qualifying buyer, without changing transferred records', async () => {
  await join('b', codeA)
  const order = await purchase('pb', 'buyer0')
  const path = `/billing/affiliates/owner/commissions/${order.id}/reverse`
  assert.equal((await call(path, { user: 'customer', method: 'POST', body: { reference: 'refund-confirmed-1' } })).status, 403)
  assert.equal((await call(path, { method: 'POST', body: { reference: 'refund-confirmed-1' } })).status, 200)
  assert.equal((await call(path, { method: 'POST', body: { reference: 'refund-confirmed-1' } })).status, 200)
  assert.equal((await call('/billing/affiliates/me', { user: 'a' })).body.summary[0].earned, 0)
  assert.equal((await call('/billing/affiliates/me', { user: 'a' })).body.eligibility.qualifiedBuyers, 0)
  assert.equal((await call('/billing/affiliates/me', { user: 'b' })).body.summary[0].earned, 0)
  const paid = await purchase('pb', 'buyer1'); commissions.find(row => row.paymentId === paid.id).paidAt = new Date()
  assert.equal((await call(`/billing/affiliates/owner/commissions/${paid.id}/reverse`, { method: 'POST', body: { reference: 'paid-refund' } })).status, 409)
})
test('self-enrollment prevents invitation cycles, self invitations and retroactive bonuses', async () => {
  assert.equal((await join('a', codeA)).body.code, 'SELF_REFERRAL')
  await join('b', codeA)
  assert.equal((await join('a', codeB)).body.code, 'INVALID_SPONSOR')
  await purchase('pb', 'buyer0', new Date('2020-01-01'))
  assert.equal(bonuses.length, 0)
  await purchase('pb', 'a')
  assert.equal(bonuses.length, 0, 'the inviter does not earn a self-bonus for their own purchase')
})
