import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { requireOwner } from '../middleware/owner.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { affiliateCode, affiliateSummary, claimAffiliate, createAffiliate, partnerForUser } from '../services/affiliate.service.js'
import { normalizeCheckoutCode } from '../services/checkoutPromo.service.js'
import { BillingError, lockBilling } from '../services/billing.service.js'

const router = Router()
router.use(requireAuth)
router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next() })
const paging = z.object({ page: z.coerce.number().int().min(1).max(10000).default(1) })
const pageSize = 20
const partnerFields = { id: true, email: true, code: true, active: true, createdAt: true } as const

router.get('/me', asyncHandler(async (req, res) => {
  const partner = await partnerForUser(req.user!.id)
  if (!partner) return res.json({ partner: null })
  return res.json({ partner: { id: partner.id, email: partner.email, code: partner.code, active: partner.active }, payoutReady: false,
    summary: await affiliateSummary(partner.id), referrals: await prisma.affiliateReferral.count({ where: { partnerId: partner.id } }) })
}))

router.get('/referral', asyncHandler(async (req, res) => {
  const referral = await prisma.affiliateReferral.findUnique({ where: { userId: req.user!.id }, select: { partner: { select: { code: true, active: true } } } })
  return res.json({ code: referral?.partner.active ? referral.partner.code : null })
}))

router.post('/claim', asyncHandler(async (req, res) => {
  const { code: raw } = z.object({ code: z.string().min(3).max(40) }).parse(req.body)
  const code = normalizeCheckoutCode(raw)
  if (!affiliateCode(code)) throw new BillingError('INVALID_PROMO_CODE', 'Invalid partner code.', 400)
  const partner = await prisma.affiliatePartner.findUnique({ where: { code } })
  if (!partner) throw new BillingError('INVALID_PROMO_CODE', 'Invalid partner code.', 400)
  await prisma.$transaction(async tx => { await lockBilling(tx, req.user!.id); await claimAffiliate(tx, req.user!.id, partner.id) })
  return res.json({ code, percent: 20 })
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
      select: { id: true, plan: true, currency: true, paidAmountMinor: true, commissionMinor: true, createdAt: true, paidAt: true, payoutStatus: true,
        payment: { select: { user: { select: { fullName: true } } } } } }),
  ])
  return { items: items.map(row => ({ id: row.id, plan: row.plan, currency: row.currency, amountMinor: row.paidAmountMinor,
    status: 'APPROVED', createdAt: row.createdAt, performedAt: row.createdAt, affiliateCommissionMinor: row.commissionMinor,
    affiliatePaidAt: row.paidAt, affiliatePayoutStatus: row.payoutStatus, user: { fullName: row.payment?.user.fullName ?? null } })), total, page, pageSize }
}

for (const kind of ['activity', 'sales'] as const) {
  router.get(`/me/${kind}`, asyncHandler(async (req, res) => {
    const partner = await partnerForUser(req.user!.id)
    if (!partner) return res.status(403).json({ message: 'Partner access required.' })
    const { page } = paging.parse(req.query)
    return res.json(await (kind === 'activity' ? activity : sales)(partner.id, page))
  }))
  router.get(`/owner/:id/${kind}`, requireOwner, asyncHandler(async (req, res) => {
    const { page } = paging.parse(req.query)
    return res.json(await (kind === 'activity' ? activity : sales)(req.params.id, page))
  }))
}

router.get('/owner', requireOwner, asyncHandler(async (req, res) => {
  const { page } = paging.parse(req.query)
  const [total, partners] = await Promise.all([
    prisma.affiliatePartner.count(),
    prisma.affiliatePartner.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize,
      select: { ...partnerFields, _count: { select: { referrals: true } } } }),
  ])
  const items = await Promise.all(partners.map(async partner => ({ ...partner, summary: await affiliateSummary(partner.id) })))
  return res.json({ items, total, page, pageSize, payoutReady: false })
}))

router.post('/owner', requireOwner, asyncHandler(async (req, res) => {
  const { email } = z.object({ email: z.string().trim().toLowerCase().email().max(254).refine(value => value.endsWith('@gmail.com'), 'Enter a Gmail address.') }).parse(req.body)
  const partner = await createAffiliate(email)
  return res.status(201).json({ id: partner.id, email: partner.email, code: partner.code, active: partner.active, createdAt: partner.createdAt })
}))

router.patch('/owner/:id', requireOwner, asyncHandler(async (req, res) => {
  const { active } = z.object({ active: z.boolean() }).parse(req.body)
  const changed = await prisma.affiliatePartner.updateMany({ where: { id: req.params.id }, data: { active } })
  if (!changed.count) return res.status(404).json({ message: 'Partner not found.' })
  return res.json({ active })
}))
export default router
