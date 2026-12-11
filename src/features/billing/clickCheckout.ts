import type { BillingOrder } from './store'

/** Both the payment button and QR must use the server's link for this order. */
export function clickCheckoutUrl(order: BillingOrder): string | null {
  if (order.method !== 'CLICK' || order.currency !== 'UZS' ||
    !['PENDING', 'PROCESSING'].includes(order.status) || !order.checkoutUrl ||
    !Number.isSafeInteger(order.amountMinor) || order.amountMinor <= 0) return null
  try {
    const url = new URL(order.checkoutUrl)
    if (url.origin !== 'https://my.click.uz' || url.username || url.password || url.hash ||
      !/^\/services\/pay\/?$/.test(url.pathname)) return null
    for (const key of ['merchant_id', 'service_id', 'transaction_param', 'amount']) {
      if (url.searchParams.getAll(key).length !== 1) return null
    }
    if (!/^\d+$/.test(url.searchParams.get('merchant_id') ?? '') ||
      !/^\d+$/.test(url.searchParams.get('service_id') ?? '') ||
      url.searchParams.get('transaction_param') !== order.id) return null
    const amount = url.searchParams.get('amount') ?? ''
    if (!/^\d+(?:\.\d{1,2})?$/.test(amount) || Math.round(Number(amount) * 100) !== order.amountMinor) return null
    return order.checkoutUrl
  } catch { return null }
}
