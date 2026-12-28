import type { Prisma } from '@prisma/client'
import { BILLING_PRODUCTS, membershipPrice, SPECIAL_OFFER_REFERENCE } from '../utils/billingCatalog.js'
import { BillingError, accountOverview, lockBilling } from './billing.service.js'
import { prisma } from '../lib/prisma.js'

type Tx = Prisma.TransactionClient

export async function activeSpecialOffer(tx: Tx, userId: string) {
  const welcome = await tx.welcomeExperience.findUnique({ where: { userId } })
  return Boolean(welcome?.specialOfferClaimedAt && !welcome.specialOfferUsedAt)
}

export async function specialOfferStatus(tx: Tx, userId: string) {
  const welcome = await tx.welcomeExperience.findUnique({ where: { userId } })
  const active = Boolean(welcome?.specialOfferClaimedAt && !welcome.specialOfferUsedAt)
  if (welcome?.specialOfferClaimedAt) return { active, eligible: false, orderId: null }
  const latest = await tx.paymentRequest.findFirst({ where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] })
  const product = BILLING_PRODUCTS.find(item => item.code === latest?.plan)
  const eligible = Boolean(latest && product && latest.method === 'CLICK' && latest.currency === 'UZS' &&
    latest.amountUzs === membershipPrice(product) && latest.discountPercent === 50 &&
    latest.checkoutUrl && !latest.preparedAt && !latest.providerId &&
    ['PENDING', 'CANCELED'].includes(latest.status) &&
    (await accountOverview(userId, tx)).access.kind !== 'UNLIMITED')
  return { active, eligible, orderId: eligible ? latest!.id : null }
}

export async function claimSpecialOffer(userId: string) {
  return prisma.$transaction(async tx => {
    await lockBilling(tx, userId)
    const offer = await specialOfferStatus(tx, userId)
    if (offer.active) return offer
    if (!offer.eligible || !offer.orderId) throw new BillingError('OFFER_UNAVAILABLE', 'This special offer is no longer available.', 409)
    const open = await tx.paymentRequest.findFirst({ where: { userId, status: { in: ['PENDING', 'PROCESSING', 'SUBMITTED'] } } })
    if (open && (open.id !== offer.orderId || open.status !== 'PENDING')) throw new BillingError('REQUEST_OPEN', 'Finish your current payment first.', 409)
    if (open) await tx.paymentRequest.update({ where: { id: open.id }, data: { status: 'CANCELED', canceledAt: new Date() } })
    await tx.welcomeExperience.upsert({ where: { userId }, create: { userId, specialOfferClaimedAt: new Date() },
      update: { specialOfferClaimedAt: new Date() } })
    return { active: true, eligible: false, orderId: null }
  })
}

export function specialOfferQuote(product: typeof BILLING_PRODUCTS[number], active: boolean) {
  return { amountUzs: membershipPrice(product, active), promoCode: active ? SPECIAL_OFFER_REFERENCE : '', discountPercent: active ? 60 : 50 }
}
