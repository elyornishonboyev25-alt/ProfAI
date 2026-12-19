import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { BillingError, lockBilling } from './billing.service.js'
import { CAMPAIGN_PROMOS } from './campaignPromo.service.js'
import { isConfiguredCheckoutCode } from './checkoutPromo.service.js'
import { extendBillingExpiry } from '../utils/billingCatalog.js'
import { recordPremiumEvent } from './premiumHistory.service.js'
import { claimLaunchGift } from './launchGift.service.js'

export const ownerPromoKey = (code: string) => code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
const codeSchema = z.string().trim().min(3).max(24).regex(/^[A-Za-z0-9_]+$/).transform(code => code.toUpperCase())
  .refine(code => ownerPromoKey(code).length >= 3)
  .refine(code => !/^PARTNER[A-Z0-9]{12}$/.test(ownerPromoKey(code)), 'This code format is reserved for partner invitations.')
export const ownerPromoSchema = z.discriminatedUnion('kind', [
  z.object({ code: codeSchema, kind: z.literal('DISCOUNT'), percent: z.union([z.literal(10), z.literal(20), z.literal(30)]) }).strict(),
  z.object({ code: codeSchema, kind: z.literal('PREMIUM'), duration: z.enum(['WEEK', 'MONTH', 'QUARTER', 'UNLIMITED']) }).strict(),
])

export async function createOwnerPromo(actorId: string, input: unknown) {
  const value = ownerPromoSchema.parse(input)
  const key = ownerPromoKey(value.code)
  return prisma.$transaction(async tx => {
    // Serialize registry changes, including simultaneous creates by two owners.
    await tx.$queryRaw`SELECT 1::int FROM pg_advisory_xact_lock(hashtextextended('owner-promo-registry', 0))`
    const [existing, personal, referral, partner, alias] = await Promise.all([
      tx.ownerPromoCode.findUnique({ where: { key } }),
      tx.promoCode.findUnique({ where: { code: key } }),
      tx.user.findUnique({ where: { referralCode: key }, select: { id: true } }),
      tx.affiliatePartner.findUnique({ where: { code: key }, select: { id: true } }),
      tx.affiliateCodeAlias.findUnique({ where: { code: key }, select: { code: true } }),
    ])
    if (existing || personal || referral || partner || alias || isConfiguredCheckoutCode(key) || CAMPAIGN_PROMOS.some(promo => ownerPromoKey(promo.code) === key)) {
      throw new BillingError('PROMO_EXISTS', 'This code already exists. Choose another code.', 409)
    }
    return tx.ownerPromoCode.create({ data: { ...value, key, createdBy: actorId } })
  })
}

/** Permanently remove the code; already-granted access and its history remain. */
export async function deleteOwnerPromo(rawCode: string) {
  const key = ownerPromoKey(rawCode)
  await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT 1::int FROM pg_advisory_xact_lock(hashtextextended('owner-promo-registry', 0))`
    // Serialize against redemption and checkout before removing dependent rows.
    await tx.$queryRaw`SELECT "key" FROM "OwnerPromoCode" WHERE "key" = ${key} FOR UPDATE`
    await tx.ownerPromoRedemption.deleteMany({ where: { promoKey: key } })
    const deleted = await tx.ownerPromoCode.deleteMany({ where: { key } })
    if (!deleted.count) throw new BillingError('PROMO_NOT_FOUND', 'Promo code not found.', 404)
  })
}

export type OwnerPromoResult =
  | { ok: true; kind: 'DISCOUNT'; code: string; percent: number; partner?: boolean }
  | { ok: true; kind: 'OWNER_PREMIUM'; duration: string; startsAt: string; expiresAt: string | null; deferred: boolean }
  | { ok: false; code: 'INVALID_CODE' | 'ALREADY_USED' }

export async function redeemOwnerPromo(userId: string, key: string): Promise<OwnerPromoResult | null> {
  const promo = await prisma.ownerPromoCode.findUnique({ where: { key } })
  if (!promo) return null
  if (!promo.active) return { ok: false, code: 'INVALID_CODE' }
  if (promo.kind === 'DISCOUNT') return { ok: true, kind: 'DISCOUNT', code: promo.code, percent: promo.percent! }
  await claimLaunchGift(userId)
  return prisma.$transaction(async tx => {
    await lockBilling(tx, userId)
    // A concurrent deactivation must complete before (or after) this redemption.
    await tx.$queryRaw`SELECT "key" FROM "OwnerPromoCode" WHERE "key" = ${key} FOR UPDATE`
    const promo = await tx.ownerPromoCode.findUnique({ where: { key } })
    if (!promo?.active || promo.kind !== 'PREMIUM') return { ok: false, code: 'INVALID_CODE' }
    if (await tx.ownerPromoRedemption.findUnique({ where: { userId_promoKey: { userId, promoKey: key } } })) return { ok: false, code: 'ALREADY_USED' }
    // A deleted and recreated name cannot award the same account a second time.
    const originKey = `owner-promo:${userId}:${key}`
    if (await tx.premiumEvent.findUnique({ where: { originKey } })) return { ok: false, code: 'ALREADY_USED' }
    const now = new Date()
    const [subscriptions, grant] = await Promise.all([
      tx.billingSubscription.findMany({ where: { userId, expiresAt: { gt: now } } }),
      tx.premiumGrant.findUnique({ where: { userId } }),
    ])
    const unlimited = promo.duration === 'UNLIMITED'
    const startsAt = unlimited ? now : new Date(Math.max(now.getTime(),
      grant && !grant.plan.startsWith('TRIAL_') ? grant.expiresAt?.getTime() ?? 0 : 0,
      ...subscriptions.map(item => item.expiresAt.getTime())))
    const months = promo.duration === 'QUARTER' ? 3 : 1
    const expiresAt = unlimited ? null : promo.duration === 'WEEK' ? new Date(startsAt.getTime() + 7 * 86400000) : extendBillingExpiry(months, startsAt, now)
    const plan = unlimited ? 'UNLIMITED' : promo.duration === 'WEEK' ? 'PRO_WEEK' : `PRO_${months}`
    if (unlimited) {
      // Existing unlimited owner access retains its original source and grant.
      if (!grant || grant.expiresAt !== null || grant.plan.startsWith('TRIAL_')) {
        const data = { plan, source: 'PROMO', startsAt, expiresAt: null, grantedBy: null }
        await tx.premiumGrant.upsert({ where: { userId }, create: { userId, ...data }, update: data })
      }
    } else {
      const current = subscriptions.find(item => item.audience === 'PRO')
      await tx.billingSubscription.upsert({ where: { userId_audience: { userId, audience: 'PRO' } },
        create: { userId, audience: 'PRO', plan, startsAt, expiresAt: expiresAt! },
        update: current ? { expiresAt: expiresAt! } : { plan, startsAt, expiresAt: expiresAt! } })
    }
    await tx.ownerPromoRedemption.create({ data: { userId, promoKey: key, startsAt, expiresAt } })
    await recordPremiumEvent(tx, { userId, originKey, source: 'PROMO', promoCode: promo.code,
      plan, startsAt, expiresAt, ...(promo.duration === 'WEEK' ? { days: 7 } : unlimited ? {} : { months }), createdAt: now })
    return { ok: true, kind: 'OWNER_PREMIUM', duration: promo.duration!, startsAt: startsAt.toISOString(),
      expiresAt: expiresAt?.toISOString() ?? null, deferred: startsAt > now }
  })
}
