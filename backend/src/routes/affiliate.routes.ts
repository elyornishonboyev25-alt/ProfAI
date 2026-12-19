import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { requireOwner } from '../middleware/owner.js'
import { requirePartnerCodeOwner } from '../middleware/partnerCodeOwner.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { affiliateCode, changeAffiliateCode, claimAffiliate, createAffiliate, findAffiliateByCode, partnerForUser, shortAffiliateCode } from '../services/affiliate.service.js'
import { normalizeCheckoutCode } from '../services/checkoutPromo.service.js'
import { BillingError, lockBilling } from '../services/billing.service.js'
import { PARTNER_TERMS_VERSION, WITHDRAWAL_BUYERS, programBalances, reverseAffiliateSale } from '../services/affiliateProgram.service.js'

const router = Router()
router.use(requireAuth)
router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next() })
const paging = z.object({ page: z.coerce.number().int().min(1).max(10000).default(1) })
const pageSize = 20
const partnerFields = { id: true, email: true, code: true, active: true, createdAt: true } as const

router.get('/me', asyncHandler(async (req, res) => {
  const partner = await partnerForUser(req.user!.id)
  if (!partner) return res.json({ partner: null })
  const balances = await programBalances(partner.id)
  return res.json({ partner: { id: partner.id, email: partner.email, code: partner.code, active: partner.active, joinedAt: partner.joinedAt,
    sponsorId: partner.sponsorId }, payoutReady: false, ...balances,
    referrals: await prisma.affiliateReferral.count({ where: { partnerId: partner.id } }),
    invitedPartners: await prisma.affiliatePartner.count({ where: { sponsorId: partner.id } }) })
}))

router.post('/join', asyncHandler(async (req, res) => {
  const payload = z.object({ accepted: z.literal(true), termsVersion: z.literal(PARTNER_TERMS_VERSION),
    sponsorCode: z.string().trim().toUpperCase().refine(affiliateCode).optional() }).parse(req.body)
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id }, select: { email: true } })
  const partner = await createAffiliate(user.email.trim().toLowerCase(), payload)
  return res.status(201).json({ partner: { id: partner.id, email: partner.email, code: partner.code, active: partner.active } })
}))

router.post('/me/withdraw', asyncHandler(async (req, _res) => {
  const partner = await partnerForUser(req.user!.id)
  if (!partner?.active) throw new BillingError('PARTNER_REQUIRED', 'Active partner access required.', 403)
  const { eligibility } = await programBalances(partner.id)
  if (!eligibility.unlocked) throw new BillingError('BUYERS_REQUIRED', `At least ${WITHDRAWAL_BUYERS} unique confirmed buyers are required.`, 409)
  throw new BillingError('PAYOUT_NOT_CONNECTED', 'Automatic card payouts are not connected yet. Your balance is saved.', 503)
}))

router.get('/me/partners', asyncHandler(async (req, res) => {
  const partner = await partnerForUser(req.user!.id)
  if (!partner) throw new BillingError('PARTNER_REQUIRED', 'Partner access required.', 403)
  return res.json(await invitedPartners(partner.id, paging.parse(req.query).page))
}))

router.get('/owner/:id/partners', requireOwner, asyncHandler(async (req, res) => res.json(await invitedPartners(req.params.id, paging.parse(req.query).page))))

async function invitedPartners(sponsorId: string, page: number) {
  const where = { sponsorId }
  const [total, partners] = await Promise.all([prisma.affiliatePartner.count({ where }), prisma.affiliatePartner.findMany({ where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize,
    select: { id: true, active: true, joinedAt: true, createdAt: true, user: { select: { fullName: true } }, _count: { select: { referrals: true } } } })])
  const items = await Promise.all(partners.map(async partner => {
    const [sales, bonus] = await Promise.all([
      prisma.affiliateCommission.groupBy({ by: ['currency'], where: { partnerId: partner.id, reversedAt: null }, _sum: { commissionMinor: true }, _count: true }),
      prisma.affiliateBonus.groupBy({ by: ['currency'], where: { partnerId: sponsorId, sourcePartnerId: partner.id, reversedAt: null }, _sum: { bonusMinor: true } }),
    ])
    return { id: partner.id, name: partner.user?.fullName ?? null, active: partner.active, joinedAt: partner.joinedAt ?? partner.createdAt,
      referrals: partner._count.referrals, sales: sales.reduce((sum, row) => sum + row._count, 0),
      directEarned: sales.map(row => ({ currency: row.currency, amountMinor: row._sum.commissionMinor ?? 0 })),
      bonus: bonus.map(row => ({ currency: row.currency, amountMinor: row._sum.bonusMinor ?? 0 })) }
  }))
  return { items, total, page, pageSize }
}

router.post('/owner/commissions/:paymentId/reverse', requireOwner, asyncHandler(async (req, res) => {
  const { reference } = z.object({ reference: z.string().trim().min(3).max(160) }).parse(req.body)
  return res.json(await reverseAffiliateSale(req.params.paymentId, reference))
}))

router.get('/referral', asyncHandler(async (req, res) => {
  const referral = await prisma.affiliateReferral.findUnique({ where: { userId: req.user!.id }, select: { partner: { select: { id: true, code: true, active: true } } } })
  const partner = referral?.partner.active ? await shortAffiliateCode(referral.partner) : null
  return res.json({ code: partner?.code ?? null })
}))

router.post('/claim', asyncHandler(async (req, res) => {
  const { code: raw, optional } = z.object({ code: z.string().min(3).max(40), optional: z.boolean().default(false) }).parse(req.body)
  const code = normalizeCheckoutCode(raw)
  if (!affiliateCode(code)) throw new BillingError('INVALID_PROMO_CODE', 'Invalid partner code.', 400)
  const partner = await findAffiliateByCode(code)
  // A six-character checkout code can also belong to an ordinary promotion.
  if (!partner && optional) return res.json({ code: null })
  if (!partner) throw new BillingError('INVALID_PROMO_CODE', 'Invalid partner code.', 400)
  await prisma.$transaction(async tx => { await lockBilling(tx, req.user!.id); await claimAffiliate(tx, req.user!.id, partner.id) })
  return res.json({ code: (await shortAffiliateCode(partner)).code, percent: 20 })
}))

async function activity(partnerId: string, page: number) {
  const [total, items] = await Promise.all([
    prisma.affiliateReferral.count({ where: { partnerId } }),
    prisma.affiliateReferral.findMany({ where: { partnerId }, orderBy: [{ createdAt: 'desc' }, { userId: 'desc' }], skip: (page - 1) * pageSize, take: pageSize,
      select: { createdAt: true, user: { select: { id: true, fullName: true, createdAt: true } } } }),
  ])
  return { items, total, page, pageSize }
}
async function sales(partnerId: string, page: number) {
  const where = { partnerId }
  const [total, items] = await Promise.all([
    prisma.affiliateCommission.count({ where }),
    prisma.affiliateCommission.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize,
      select: { id: true, paymentId: true, plan: true, currency: true, paidAmountMinor: true, commissionMinor: true, createdAt: true, paidAt: true, payoutStatus: true, reversedAt: true,
        payment: { select: { user: { select: { fullName: true } } } } } }),
  ])
  return { items: items.map(row => ({ id: row.id, paymentId: row.paymentId, plan: row.plan, currency: row.currency, amountMinor: row.paidAmountMinor,
    status: row.reversedAt ? 'REVERSED' : 'APPROVED', createdAt: row.createdAt, performedAt: row.createdAt, affiliateCommissionMinor: row.commissionMinor,
    affiliatePaidAt: row.paidAt, affiliatePayoutStatus: row.payoutStatus, user: { fullName: row.payment?.user.fullName ?? null } })), total, page, pageSize }
}

async function bonusHistory(partnerId: string, page: number) {
  const where = { partnerId }
  const [total, rows] = await Promise.all([
    prisma.affiliateBonus.count({ where }),
    prisma.affiliateBonus.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize,
      select: { id: true, plan: true, currency: true, paidAmountMinor: true, directCommissionMinor: true, bonusMinor: true, createdAt: true,
        paidAt: true, payoutStatus: true, reversedAt: true, sourcePartner: { select: { user: { select: { fullName: true } } } } } }),
  ])
  return { items: rows.map(row => ({ id: row.id, plan: row.plan, currency: row.currency, amountMinor: row.paidAmountMinor,
    sourceCommissionMinor: row.directCommissionMinor, affiliateCommissionMinor: row.bonusMinor, createdAt: row.createdAt, performedAt: row.createdAt,
    status: row.reversedAt ? 'REVERSED' : 'APPROVED', affiliatePaidAt: row.paidAt, affiliatePayoutStatus: row.payoutStatus,
    user: { fullName: row.sourcePartner?.user?.fullName ?? null } })), total, page, pageSize }
}

for (const kind of ['activity', 'sales', 'bonuses'] as const) {
  router.get(`/me/${kind}`, asyncHandler(async (req, res) => {
    const partner = await partnerForUser(req.user!.id)
    if (!partner) return res.status(403).json({ message: 'Partner access required.' })
    const { page } = paging.parse(req.query)
    return res.json(await (kind === 'activity' ? activity : kind === 'sales' ? sales : bonusHistory)(partner.id, page))
  }))
  router.get(`/owner/:id/${kind}`, requireOwner, asyncHandler(async (req, res) => {
    const { page } = paging.parse(req.query)
    return res.json(await (kind === 'activity' ? activity : kind === 'sales' ? sales : bonusHistory)(req.params.id, page))
  }))
}

router.get('/owner', requireOwner, asyncHandler(async (req, res) => {
  const { page } = paging.parse(req.query)
  const [total, partners] = await Promise.all([
    prisma.affiliatePartner.count(),
    prisma.affiliatePartner.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize,
      select: { ...partnerFields, _count: { select: { referrals: true } } } }),
  ])
  const items = await Promise.all(partners.map(async partner => ({ ...await shortAffiliateCode(partner), ...await programBalances(partner.id) })))
  return res.json({ items, total, page, pageSize, payoutReady: false })
}))

router.post('/owner', requireOwner, asyncHandler(async (req, res) => {
  const { email } = z.object({ email: z.string().trim().toLowerCase().email().max(254).refine(value => value.endsWith('@gmail.com'), 'Enter a Gmail address.') }).parse(req.body)
  const partner = await createAffiliate(email)
  return res.status(201).json({ id: partner.id, email: partner.email, code: partner.code, active: partner.active, createdAt: partner.createdAt })
}))

router.patch('/owner/:id/code', requirePartnerCodeOwner, asyncHandler(async (req, res) => {
  const partner = await changeAffiliateCode(req.params.id, req.body)
  return res.json({ id: partner.id, code: partner.code })
}))

router.patch('/owner/:id', requireOwner, asyncHandler(async (req, res) => {
  const { active } = z.object({ active: z.boolean() }).parse(req.body)
  const changed = await prisma.affiliatePartner.updateMany({ where: { id: req.params.id }, data: { active } })
  if (!changed.count) return res.status(404).json({ message: 'Partner not found.' })
  return res.json({ active })
}))
export default router
