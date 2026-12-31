// Monetary amounts are integer USD cents.
export type BillingCurrency = 'UZS' | 'USD'
// PRO and MAX are sold today; STUDENT and TEACHER remain for subscriptions bought earlier.
export type BillingAudience = 'PRO' | 'MAX' | 'STUDENT' | 'TEACHER'
export type PlanTier = 'FREE' | 'PRO' | 'MAX'
export type AccessFeature = 'test' | 'mock' | 'writing' | 'speaking' | 'voice' | 'shadowing' | 'podcast' | 'ai'
export const BILLING_PERIODS = [1, 3, 12] as const
export type BillingProduct = { code: string; audience: BillingAudience; months: number; amountUsd: number; discount: number; amountUzs?: number; listAmountUzs?: number; dailyUzs?: number }

export const PLAN_MONTHLY_USD: Record<'PRO' | 'MAX', number> = { PRO: 599, MAX: 1199 }
const PLAN_PRICES_USD = {
  PRO: { 1: PLAN_MONTHLY_USD.PRO, 3: 1599, 12: 5499 },
  MAX: { 1: PLAN_MONTHLY_USD.MAX, 3: 2999, 12: 10999 },
} as const
// Groups of five or more people pay this per person for one month.
export const GROUP_MONTHLY_USD: Record<'PRO' | 'MAX', number> = { PRO: 499, MAX: 999 }
export const GROUP_MIN_SIZE = 10
export const GROUP_LIST_UZS = 105_000
export const GROUP_LIFETIME_UZS = GROUP_LIST_UZS / 2

const UZS_PRICES = { 1: 105_000, 3: 180_000, 12: 480_000 } as const
const DAILY_PRICES = { 1: 3500, 3: 2000, 12: 1300 } as const
export const BILLING_PRODUCTS: BillingProduct[] = BILLING_PERIODS.map(months => ({
  code: `MAX_${months}`, audience: 'MAX', months, amountUsd: PLAN_PRICES_USD.MAX[months],
  amountUzs: UZS_PRICES[months], listAmountUzs: UZS_PRICES[months] * 2, dailyUzs: DAILY_PRICES[months], discount: 50,
}))

// Owners can renew previously issued PRO memberships in addition to current public plans.
export const OWNER_GRANT_PLANS = [
  ...BILLING_PERIODS.map(months => ({ code: `PRO_${months}`, audience: 'PRO' as const, months })),
  ...BILLING_PRODUCTS,
]

/** Text AI is monthly; voice is seconds. Assessments are included with test access. */
export const PLAN_QUOTAS: Record<PlanTier, Record<AccessFeature, number | null>> = {
  FREE: { test: 1, mock: 0, writing: null, speaking: null, ai: 50, voice: 0, shadowing: null, podcast: null },
  PRO: { test: null, mock: null, writing: null, speaking: null, ai: null, voice: 62 * 3600, shadowing: null, podcast: null },
  MAX: { test: null, mock: null, writing: null, speaking: null, ai: null, voice: 62 * 3600, shadowing: null, podcast: null },
}

export function tierOfAudience(audience: string): PlanTier {
  return audience === 'MAX' || audience === 'TEACHER' ? 'MAX' : 'PRO'
}

export const TIER_RANK: Record<PlanTier, number> = { FREE: 0, PRO: 1, MAX: 2 }

export function remainingOfferSeconds(claimedAt: string | Date, now = Date.now()) {
  const start = new Date(claimedAt).getTime()
  if (!Number.isFinite(start) || now < start) return 0
  return Math.max(0, Math.ceil((start + 600_000 - now) / 1000))
}

export function membershipPrice(product: BillingProduct, welcomeOffer = false) {
  return welcomeOffer ? product.amountUzs! : product.listAmountUzs!
}

export function billingProduct(code: string) { return BILLING_PRODUCTS.find(product => product.code === code) }

export function discountedAmount(amountUsd: number, percent: number) {
  return Math.round(amountUsd * (100 - percent) / 100)
}

export function extendBillingExpiry(months: number, current: Date | null | undefined, now = new Date()) {
  const base = current && current > now ? new Date(current) : new Date(now)
  const start = base.getTime()
  if (months === 12) return new Date(start + 365 * 86_400_000)
  const day = base.getUTCDate()
  base.setUTCDate(1); base.setUTCMonth(base.getUTCMonth() + months)
  base.setUTCDate(Math.min(day, new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate()))
  return new Date(Math.max(base.getTime(), start + months * 30 * 86_400_000))
}
