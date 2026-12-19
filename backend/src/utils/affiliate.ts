export const AFFILIATE_PERCENT = 20
export const affiliateCommission = (amountMinor: number) => Math.floor(amountMinor * AFFILIATE_PERCENT / 100)
export const affiliateCode = (raw: string) => /^(?:[A-Z0-9]{5,6}|PARTNER[A-Z0-9]{12})$/.test(raw)
