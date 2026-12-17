import { createHash } from 'node:crypto'
import type { PaymentRequest, Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import { BillingError } from './billing.service.js'
import { affiliateCommission } from '../utils/affiliate.js'

type Tx = Prisma.TransactionClient
export const PARTNER_TERMS_VERSION = '2026-12-17'
export const WITHDRAWAL_BUYERS = 5
// Stable, private account grouping; this digest is not an authentication token.
export const affiliateBuyerKey = (userId: string) => createHash('md5').update(`affiliate:${userId}`).digest('hex')

export async function creditAffiliateSale(tx: Tx, order: PaymentRequest) {
  if (!order.affiliatePartnerId) return
  const direct = await tx.affiliateCommission.create({ data: {
    partnerId: order.affiliatePartnerId, paymentId: order.id, plan: order.plan, currency: order.currency,
    paidAmountMinor: order.amountMinor, commissionMinor: affiliateCommission(order.amountMinor), buyerKey: affiliateBuyerKey(order.userId),
  } })
  const partner = await tx.affiliatePartner.findUnique({ where: { id: order.affiliatePartnerId } })
  // Only direct sales generate one bonus. Bonus rows never generate other bonuses.
  if (!partner?.sponsorId || !partner.sponsorLinkedAt || partner.sponsorLinkedAt > order.createdAt) return
  const sponsor = await tx.affiliatePartner.findUnique({ where: { id: partner.sponsorId } })
  if (!sponsor || sponsor.id === partner.id) return
  // An inviter buying through their own invited partner does not earn a self-bonus.
  const buyer = await tx.user.findUnique({ where: { id: order.userId }, select: { email: true } })
  if (buyer?.email.trim().toLowerCase() === sponsor.email) return
  await tx.affiliateBonus.create({ data: { partnerId: sponsor.id, sourcePartnerId: partner.id, commissionId: direct.id,
    plan: order.plan, currency: order.currency, paidAmountMinor: order.amountMinor, directCommissionMinor: direct.commissionMinor,
    bonusMinor: Math.floor(direct.commissionMinor / 10), buyerKey: affiliateBuyerKey(order.userId) } })
}

export async function programBalances(partnerId: string) {
  const [sales, bonuses] = await Promise.all([
    prisma.affiliateCommission.findMany({ where: { partnerId, reversedAt: null }, select: { currency: true, commissionMinor: true, paidAt: true, buyerKey: true } }),
    prisma.affiliateBonus.findMany({ where: { partnerId, reversedAt: null }, select: { currency: true, bonusMinor: true, paidAt: true, buyerKey: true } }),
  ])
  const buyers = new Set([...sales, ...bonuses].map(row => row.buyerKey).filter(Boolean))
  const summary = ['UZS', 'USD'].map(currency => {
    const direct = sales.filter(row => row.currency === currency), team = bonuses.filter(row => row.currency === currency)
    const ownEarned = direct.reduce((sum, row) => sum + row.commissionMinor, 0)
    const bonusEarned = team.reduce((sum, row) => sum + row.bonusMinor, 0)
    const paid = direct.filter(row => row.paidAt).reduce((sum, row) => sum + row.commissionMinor, 0) + team.filter(row => row.paidAt).reduce((sum, row) => sum + row.bonusMinor, 0)
    return { currency, ownEarned, bonusEarned, earned: ownEarned + bonusEarned, paid, pending: ownEarned + bonusEarned - paid, sales: direct.length }
  })
  return { summary, eligibility: { qualifiedBuyers: buyers.size, requiredBuyers: WITHDRAWAL_BUYERS,
    unlocked: buyers.size >= WITHDRAWAL_BUYERS, payoutReady: false, canWithdraw: false } }
}

export async function reverseAffiliateSale(paymentId: string, reference: string) {
  return prisma.$transaction(async tx => {
    const located = await tx.affiliateCommission.findUnique({ where: { paymentId } }) ?? await tx.affiliateCommission.findUnique({ where: { id: paymentId } })
    if (!located) throw new BillingError('COMMISSION_NOT_FOUND', 'Commission not found.', 404)
    await tx.$queryRaw`SELECT "id" FROM "AffiliateCommission" WHERE "id" = ${located.id} FOR UPDATE`
    const commission = await tx.affiliateCommission.findUnique({ where: { id: located.id } })
    if (!commission) throw new BillingError('COMMISSION_NOT_FOUND', 'Commission not found.', 404)
    if (commission.paidAt) throw new BillingError('ALREADY_PAID', 'This commission has already been transferred. Contact support for reconciliation.', 409)
    const paidBonus = await tx.affiliateBonus.findFirst({ where: { commissionId: commission.id, paidAt: { not: null } } })
    if (paidBonus) throw new BillingError('ALREADY_PAID', 'The related bonus has already been transferred. Contact support for reconciliation.', 409)
    const reversedAt = new Date()
    await tx.affiliateCommission.updateMany({ where: { id: commission.id, reversedAt: null }, data: { reversedAt, reversalReference: reference } })
    await tx.affiliateBonus.updateMany({ where: { commissionId: commission.id, reversedAt: null, paidAt: null }, data: { reversedAt } })
    return { status: 'REVERSED' }
  })
}
