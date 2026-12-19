import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import { BillingError } from './billing.service.js'
import { resolveCheckoutPromotion, normalizeCheckoutCode, isConfiguredCheckoutCode, type CheckoutPromotion } from './checkoutPromo.service.js'
import type { BillingProduct } from '../utils/billingCatalog.js'
import { AFFILIATE_PERCENT, affiliateCode } from '../utils/affiliate.js'
import { PARTNER_TERMS_VERSION } from './affiliateProgram.service.js'
import { CAMPAIGN_PROMOS } from './campaignPromo.service.js'
export { affiliateCommission, affiliateCode } from '../utils/affiliate.js'

type Tx = Prisma.TransactionClient
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const legacyGeneratedCode = (code: string) => /^PARTNER[A-F0-9]{12}$/.test(code)

export async function findAffiliateByCode(code: string, tx: Tx = prisma) {
  if (!affiliateCode(code)) return null
  const partner = await tx.affiliatePartner.findUnique({ where: { code } }) ??
    (code.startsWith('PARTNER') ? await tx.affiliatePartner.findUnique({ where: { legacyCode: code } }) : null)
  if (partner) return partner
  const alias = await tx.affiliateCodeAlias.findUnique({ where: { code }, include: { partner: true } })
  return alias?.partner ?? null
}

async function occupiedCode(tx: Tx, code: string) {
  return isConfiguredCheckoutCode(code) || CAMPAIGN_PROMOS.some(promo => normalizeCheckoutCode(promo.code).replace(/_/g, '') === code) ||
    !!await tx.ownerPromoCode.findUnique({ where: { key: code } }) ||
    !!await tx.promoCode.findUnique({ where: { code } }) ||
    !!await tx.user.findUnique({ where: { referralCode: code }, select: { id: true } })
}

async function allocateCode(tx: Tx) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = Array.from(randomBytes(6), byte => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('')
    if (await occupiedCode(tx, code) || await findAffiliateByCode(code, tx)) continue
    return code
  }
  throw new BillingError('CODE_UNAVAILABLE', 'Could not generate a partner code. Please retry.', 503)
}

async function shortenCode(tx: Tx, id: string) {
  const current = await tx.affiliatePartner.findUniqueOrThrow({ where: { id } })
  // Manual codes, including legacy-shaped ones, must keep their chosen spelling.
  if (!legacyGeneratedCode(current.code) || current.legacyCode || await tx.affiliateCodeAlias.count({ where: { partnerId: id } })) return current
  return tx.affiliatePartner.update({ where: { id }, data: { code: await allocateCode(tx), legacyCode: current.code } })
}

/** Recheck after locking: concurrent page loads must allocate the same stable code. */
export async function shortAffiliateCode<T extends { id: string; code: string }>(partner: T): Promise<T> {
  if (!legacyGeneratedCode(partner.code)) return partner
  const current = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT 1::int FROM pg_advisory_xact_lock(hashtextextended('owner-promo-registry', 0))`
    return shortenCode(tx, partner.id)
  })
  return { ...partner, code: current.code }
}

const changeCodeSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{5,20}$/),
  expectedCode: z.string().trim().toUpperCase().refine(affiliateCode),
}).strict()

export async function changeAffiliateCode(partnerId: string, input: unknown) {
  const { code, expectedCode } = changeCodeSchema.parse(input)
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT 1::int FROM pg_advisory_xact_lock(hashtextextended('owner-promo-registry', 0))`
    await tx.$queryRaw`SELECT "id" FROM "AffiliatePartner" WHERE "id" = ${partnerId} FOR UPDATE`
    const partner = await tx.affiliatePartner.findUnique({ where: { id: partnerId } })
    if (!partner) throw new BillingError('PARTNER_NOT_FOUND', 'Partner not found.', 404)
    // Retrying a successful request after a lost response is harmless.
    if (partner.code === code) return partner
    if (partner.code !== expectedCode) throw new BillingError('CODE_CHANGED', 'This code was changed elsewhere. Refresh before editing.', 409)
    const existing = await findAffiliateByCode(code, tx)
    if (await occupiedCode(tx, code) || (existing && existing.id !== partnerId)) {
      throw new BillingError('PROMO_EXISTS', 'This code is already in use. Choose another code.', 409)
    }
    await tx.affiliateCodeAlias.upsert({ where: { code: partner.code }, create: { code: partner.code, partnerId }, update: {} })
    return tx.affiliatePartner.update({ where: { id: partnerId }, data: { code } })
  })
}

export async function partnerForUser(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } })
  // The authenticated account's verified Gmail is the invitation identity.
  const partner = await prisma.affiliatePartner.findUnique({ where: { email: user.email.trim().toLowerCase() } })
  return partner ? shortAffiliateCode(partner) : null
}

export async function affiliatePromotion(raw: string | undefined, product: BillingProduct, userId: string, tx: Tx = prisma): Promise<(CheckoutPromotion & { code: string; partnerId?: string; ownerPromoKey?: string }) | null> {
  const code = normalizeCheckoutCode(raw ?? '')
  if (!affiliateCode(code)) return resolveCheckoutPromotion(raw, product)
  const partner = await findAffiliateByCode(code, tx)
  if (!partner) return resolveCheckoutPromotion(raw, product)
  if (!partner.active) throw new BillingError('PARTNER_CODE_INACTIVE', 'This partner code has been paused by its owner.', 400)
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
  if (!partner) throw new BillingError('INVALID_PROMO_CODE', 'This partner code is invalid.', 400)
  if (!partner.active) throw new BillingError('PARTNER_CODE_INACTIVE', 'This partner code has been paused by its owner.', 400)
  const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } })
  if (partner.email === user.email.trim().toLowerCase()) throw new BillingError('SELF_REFERRAL', 'You cannot use your own partner code.', 400)
  const referral = await tx.affiliateReferral.upsert({ where: { userId }, create: { userId, partnerId }, update: {} })
  if (referral.partnerId !== partnerId) throw new BillingError('ALREADY_CLAIMED', 'Your account already has a partner code.', 409)
  return referral
}

export async function createAffiliate(email: string, enrollment?: { sponsorCode?: string; accepted: true }) {
  // All promo issuers that can allocate six-character codes share this lock.
  try {
    return await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1::int FROM pg_advisory_xact_lock(hashtextextended('owner-promo-registry', 0))`
      const user = await tx.user.findUnique({ where: { email }, select: { id: true } })
      const existing = await tx.affiliatePartner.findUnique({ where: { email } })
      if (existing?.joinedAt && enrollment) return shortenCode(tx, existing.id)
      if (existing && !enrollment) throw new BillingError('PARTNER_EXISTS', 'This Gmail already has a partner invitation.', 409)
      let sponsorId: string | null = null
      if (enrollment?.sponsorCode) {
        const sponsor = await findAffiliateByCode(enrollment.sponsorCode, tx)
        if (!sponsor?.active) throw new BillingError('INVALID_SPONSOR', 'This partner invitation is inactive or invalid.', 400)
        if (sponsor.email === email) throw new BillingError('SELF_REFERRAL', 'You cannot invite yourself.', 400)
        const visited = new Set<string>(existing ? [existing.id] : [])
        let ancestor: typeof sponsor | null = sponsor
        for (let depth = 0; ancestor; depth++) {
          if (visited.has(ancestor.id) || depth >= 128) throw new BillingError('INVALID_SPONSOR', 'This invitation would create an invalid partner connection.', 400)
          visited.add(ancestor.id)
          ancestor = ancestor.sponsorId ? await tx.affiliatePartner.findUnique({ where: { id: ancestor.sponsorId } }) : null
        }
        sponsorId = sponsor.id
      }
      const enrollmentData = enrollment ? { joinedAt: new Date(), termsVersion: PARTNER_TERMS_VERSION, sponsorId,
        sponsorLinkedAt: sponsorId ? new Date() : null, userId: user?.id } : {}
      if (existing) {
        await tx.affiliatePartner.update({ where: { id: existing.id }, data: enrollmentData })
        return shortenCode(tx, existing.id)
      }
      return tx.affiliatePartner.create({ data: { email, userId: user?.id, code: await allocateCode(tx), ...enrollmentData } })
    })
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      throw new BillingError('PARTNER_EXISTS', 'This Gmail already has a partner invitation.', 409)
    }
    throw error
  }
}
