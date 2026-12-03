import { prisma } from '../lib/prisma.js'
import { extendBillingExpiry } from '../utils/billingCatalog.js'
import { lockBilling } from './billing.service.js'
import { claimLaunchGift } from './launchGift.service.js'
import { recordPremiumEvent } from './premiumHistory.service.js'

export const CAMPAIGN_PROMOS = [
  { code: 'FIRDAVSS7', months: 3 },
  { code: 'TUTOR_JURAEV', months: 1 },
] as const
type CampaignPromo = typeof CAMPAIGN_PROMOS[number]

export type CampaignRedeemResult =
  | { ok: true; kind: 'CAMPAIGN'; months: number; startsAt: string; expiresAt: string; deferred: boolean; afterLaunchGift: boolean }
  | { ok: false; code: 'ALREADY_USED' }

/** Save each campaign once per account and append its calendar months after existing access. */
export async function redeemCampaignPromo(userId: string, campaign: CampaignPromo): Promise<CampaignRedeemResult> {
  const { code, months } = campaign
  const plan = `PRO_${months}`
  // The launch dialog may still be loading when a new account enters the code.
  // Claim its reserved month first, so the two rewards always run in this order.
  await claimLaunchGift(userId)
  return prisma.$transaction(async tx => {
    await lockBilling(tx, userId)
    const where = { userId_code: { userId, code } }
    if (await tx.campaignRedemption.findUnique({ where })) return { ok: false, code: 'ALREADY_USED' }
    const now = new Date()
    const [subscriptions, grant, gift] = await Promise.all([
      tx.billingSubscription.findMany({ where: { userId, expiresAt: { gt: now } } }),
      tx.premiumGrant.findUnique({ where: { userId } }),
      tx.launchGift.findUnique({ where: { userId } }),
    ])
    const grantExpiry = grant && !grant.plan.startsWith('TRIAL_') ? grant.expiresAt?.getTime() ?? 0 : 0
    const startsAt = new Date(Math.max(now.getTime(), grantExpiry, ...subscriptions.map(item => item.expiresAt.getTime())))
    const expiresAt = extendBillingExpiry(months, startsAt, now)
    const currentPro = subscriptions.find(item => item.audience === 'PRO')
    await tx.billingSubscription.upsert({
      where: { userId_audience: { userId, audience: 'PRO' } },
      create: { userId, audience: 'PRO', plan, startsAt, expiresAt },
      update: currentPro ? { expiresAt } : { plan, startsAt, expiresAt },
    })
    await tx.campaignRedemption.create({ data: { userId, code, months, startsAt, expiresAt } })
    await recordPremiumEvent(tx, { userId, originKey: `campaign:${userId}:${code}`, source: 'PROMO', plan,
      promoCode: code, months, startsAt, expiresAt, createdAt: now })
    return { ok: true, kind: 'CAMPAIGN', months,
      startsAt: startsAt.toISOString(), expiresAt: expiresAt.toISOString(), deferred: startsAt > now,
      afterLaunchGift: Boolean(gift?.claimedAt && gift.expiresAt && gift.expiresAt > now && startsAt >= gift.expiresAt) }
  })
}
