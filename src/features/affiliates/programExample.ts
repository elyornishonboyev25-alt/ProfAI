import { affiliateCommission } from '../../../backend/src/utils/affiliate'
import { discountedAmount } from '../billing/catalog'

export const MAX_EXAMPLE_BUYERS = 1000
export const EXAMPLE_PREMIUM_PRICE_MINOR = 600

export function partnerEarningsExample(count: number) {
  const buyers = Number.isFinite(count) ? Math.min(MAX_EXAMPLE_BUYERS, Math.max(0, Math.trunc(count))) : 0
  const paidPerBuyer = discountedAmount(EXAMPLE_PREMIUM_PRICE_MINOR, 20)
  const earnedPerBuyer = affiliateCommission(paidPerBuyer)
  // Match the ledger: round each purchase to cents before summing purchases.
  const bonusPerBuyer = Math.floor(earnedPerBuyer / 10)
  return { buyers, paidPerBuyer, earnedPerBuyer, bonusPerBuyer,
    paidTotal: paidPerBuyer * buyers, earnedTotal: earnedPerBuyer * buyers, bonusTotal: bonusPerBuyer * buyers }
}
