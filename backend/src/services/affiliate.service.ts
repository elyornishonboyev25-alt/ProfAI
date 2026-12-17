import { randomBytes } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import { BillingError } from './billing.service.js'
import { resolveCheckoutPromotion, normalizeCheckoutCode, isConfiguredCheckoutCode, type CheckoutPromotion } from './checkoutPromo.service.js'
import type { BillingProduct } from '../utils/billingCatalog.js'
import { AFFILIATE_PERCENT, affiliateCode } from '../utils/affiliate.js'
export { affiliateCommission, affiliateCode } from '../utils/affiliate.js'

type Tx = Prisma.TransactionClient

export async function partnerForUser(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } })
  // The authenticated account's verified Gmail is the invitation identity.
  return prisma.affiliatePartner.findUnique({ where: { email: user.email.trim().toLowerCase() } })
}

export async function affiliatePromotion(raw: string | undefined, product: BillingProduct, userId: string, tx: Tx = prisma): Promise<(CheckoutPromotion & { code: string; partnerId?: string; ownerPromoKey?: string }) | null> {
  const code = normalizeCheckoutCode(raw ?? '')
  if (!affiliateCode(code)) return resolveCheckoutPromotion(raw, product)
  const partner = await tx.affiliatePartner.findUnique({ where: { code } })
  if (!partner?.active) throw new BillingError('INVALID_PROMO_CODE', 'This partner code is inactive or invalid.', 400)
  const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } })
  if (partner.email === user.email.trim().toLowerCase()) throw new BillingError('SELF_REFERRAL', 'You cannot use your own partner code.', 400)
  const referral = await tx.affiliateReferral.findUnique({ where: { userId } })
  if (referral && referral.partnerId !== partner.id) throw new BillingError('ALREADY_CLAIMED', 'Your account already has a partner code.', 409)
  return { code, percent: AFFILIATE_PERCENT, partnerId: partner.id }
}

export async function claimAffiliate(tx: Tx, userId: string, partnerId: string) {
  // Serialize with owner activation changes and concurrent claims for the same user.
  await tx.$queryRaw`SELECT "id" FROM "AffiliatePartner" WHERE "id" = ${partnerId} FOR UPDATE`
  const partner = await tx.affiliatePartner.findUnique({ where: { id: partnerId } })
  if (!partner?.active) throw new BillingError('INVALID_PROMO_CODE', 'This partner code is inactive or invalid.', 400)
  const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } })
  if (partner.email === user.email.trim().toLowerCase()) throw new BillingError('SELF_REFERRAL', 'You cannot use your own partner code.', 400)
  const referral = await tx.affiliateReferral.upsert({ where: { userId }, create: { userId, partnerId }, update: {} })
  if (referral.partnerId !== partnerId) throw new BillingError('ALREADY_CLAIMED', 'Your account already has a partner code.', 409)
  return referral
}

export async function createAffiliate(email: string) {
  // Reserved namespace keeps partner codes distinct from reward and campaign codes.
  try {
    return await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1::int FROM pg_advisory_xact_lock(hashtextextended('owner-promo-registry', 0))`
      const user = await tx.user.findUnique({ where: { email }, select: { id: true } })
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = `PARTNER${randomBytes(6).toString('hex').toUpperCase()}`
        if (isConfiguredCheckoutCode(code) || await tx.ownerPromoCode.findUnique({ where: { key: code } }) ||
            await tx.affiliatePartner.findUnique({ where: { code } })) continue
        return tx.affiliatePartner.create({ data: { email, userId: user?.id, code } })
      }
      throw new BillingError('CODE_UNAVAILABLE', 'Could not generate a partner code. Please retry.', 503)
    })
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      throw new BillingError('PARTNER_EXISTS', 'This Gmail already has a partner invitation.', 409)
    }
    throw error
  }
}

export async function affiliateSummary(partnerId: string) {
  const rows = await prisma.affiliateCommission.groupBy({ by: ['currency', 'paidAt'],
    where: { partnerId }, _sum: { commissionMinor: true }, _count: true })
  return ['UZS', 'USD'].map(currency => {
    const items = rows.filter(row => row.currency === currency)
    const earned = items.reduce((sum, row) => sum + (row._sum.commissionMinor ?? 0), 0)
    const paid = items.filter(row => row.paidAt).reduce((sum, row) => sum + (row._sum.commissionMinor ?? 0), 0)
    return { currency, earned, paid, pending: earned - paid, sales: items.reduce((sum, row) => sum + row._count, 0) }
  })
}
