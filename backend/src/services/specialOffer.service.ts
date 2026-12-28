import type { Prisma } from '@prisma/client'
import { type BillingProduct, membershipPrice, remainingOfferSeconds } from '../utils/billingCatalog.js'

export async function welcomeQuote(tx: Prisma.TransactionClient, userId: string, product: BillingProduct) {
  const welcome = await tx.welcomeExperience.findUnique({ where: { userId }, select: { bonusClaimedAt: true } })
  const active = Boolean(welcome?.bonusClaimedAt && remainingOfferSeconds(welcome.bonusClaimedAt) > 0)
  return { amountUzs: membershipPrice(product, active), promoCode: active ? 'welcome-50' : '', discountPercent: active ? 50 : 0 }
}
