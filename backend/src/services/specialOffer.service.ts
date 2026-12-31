import { type BillingProduct, membershipPrice } from '../utils/billingCatalog.js'

// One public promotion. Welcome eligibility never stacks a second discount.
export function premiumQuote(product: BillingProduct) {
  return { amountUzs: membershipPrice(product, true), promoCode: 'premium-50', discountPercent: product.discount }
}
