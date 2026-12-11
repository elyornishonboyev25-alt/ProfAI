import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import Membership from '@/features/billing/Membership'
import { clickCheckoutUrl } from '@/features/billing/clickCheckout'
import { BILLING_PRODUCTS } from '@/features/billing/catalog'
import { useBillingStore, type BillingOrder, type WalletOverview } from '@/features/billing/store'
import { useAuthStore } from '@/store/authStore'
import { apiClient } from '@/lib/apiClient'
import i18n from '@/i18n'

export async function run() {
  const element = document.getElementById('root')!
  const root = createRoot(element)
  const previousUser = useAuthStore.getState().user
  const previousGet = apiClient.get, previousPost = apiClient.post, previousDelete = apiClient.delete
  const previousInterval = window.setInterval, previousClearInterval = window.clearInterval
  const timers = new Map<number, { run: () => void; delay: number }>()
  let nextTimer = 0, purchases = 0, accountReads = 0, enabled = true
  window.setInterval = ((callback: () => void, delay: number) => { const id = ++nextTimer; timers.set(id, { run: callback, delay }); return id }) as typeof window.setInterval
  window.clearInterval = (id => { if (id !== undefined) timers.delete(id) }) as typeof window.clearInterval
  const wallet: WalletOverview = { canCreateClass: false, canJoinClass: false, subscriptions: [], orders: [],
    access: { kind: 'FREE', tier: 'FREE', active: false, startsAt: null, expiresAt: null, trialDays: null, daysRemaining: null } }
  const product = BILLING_PRODUCTS.find(item => item.code === 'PRO_1')!
  const order: BillingOrder = { id: 'click-qr-order', plan: product.code, currency: 'UZS', method: 'CLICK', status: 'PENDING',
    amountMinor: product.amountUsd * 13100, createdAt: new Date().toISOString(), checkoutUrl: null }
  const url = new URL('https://my.click.uz/services/pay')
  url.search = new URLSearchParams({ merchant_id: '123', service_id: '456', transaction_param: order.id,
    amount: (order.amountMinor / 100).toFixed(2), return_url: `https://ivygoo.com/premium?order=${order.id}` }).toString()
  order.checkoutUrl = url.href
  const user = { id: 'click-qr-user', email: 'qr@example.com', fullName: 'QR Test', role: 'USER', access: wallet.access } as NonNullable<typeof previousUser>
  useAuthStore.setState({ user })
  useBillingStore.setState({ userId: user.id, wallet, error: '' })
  apiClient.get = async <T,>(path: string) => {
    if (path === '/billing/plans') return { products: BILLING_PRODUCTS, providers: [{ code: 'CLICK', currency: 'UZS', enabled }] } as T
    if (path === '/billing/account') { accountReads++; return { ...wallet, orders: wallet.orders.map(item => ({ ...item })) } as T }
    if (path.startsWith('/billing/quote')) return { product: product.code, currency: 'UZS', promoCode: '',
      amountUsd: product.amountUsd, amountUzs: order.amountMinor / 100, rate: 13100, date: '2026-12-03',
      expiresAt: Date.now() + 900000, token: 'signed-qr-quote' } as T
    if (path === '/billing/discount') return { spun: false, discount: null } as T
    if (path === '/promo/status') return { telegramEnabled: false } as T
    throw new Error(`Unexpected GET ${path}`)
  }
  apiClient.post = async <T,>(path: string, body?: unknown) => {
    assert.equal(path, '/billing/checkout')
    assert.deepEqual(body, { product: product.code, currency: 'UZS', provider: 'CLICK', quote: 'signed-qr-quote' })
    purchases++
    wallet.orders = [{ ...order }]
    return { id: order.id, url: order.checkoutUrl } as T
  }
  apiClient.delete = async <T,>(path: string) => {
    assert.equal(path, `/billing/requests/${order.id}`)
    wallet.orders = [{ ...order, status: 'CANCELED' }]
    return { status: 'CANCELED' } as T
  }
  const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)) }) }
  const render = async (key: string) => {
    await act(async () => root.render(<MemoryRouter key={key} initialEntries={['/premium']}><Membership /></MemoryRouter>))
    await settle()
  }
  const click = async (selector: string) => {
    await act(async () => { const button = element.querySelector<HTMLButtonElement>(selector); assert.ok(button, selector); button.click() })
    await settle()
  }
  const paymentTimers = () => [...timers.values()].filter(timer => timer.delay === 5000)
  try {
    assert.equal(clickCheckoutUrl(order), order.checkoutUrl)
    for (const invalid of [
      { ...order, status: 'APPROVED' }, { ...order, status: 'CANCELED' }, { ...order, currency: 'USD' as const },
      { ...order, checkoutUrl: order.checkoutUrl!.replace('my.click.uz', 'my.click.uz.evil.example') },
      { ...order, checkoutUrl: order.checkoutUrl!.replace('https:', 'http:') },
      { ...order, checkoutUrl: order.checkoutUrl! + '&amount=1.00' },
      { ...order, amountMinor: order.amountMinor + 100 }, { ...order, id: 'another-order' },
    ]) assert.equal(clickCheckoutUrl(invalid), null, 'a mismatched, terminal or untrusted payment cannot be shown as a QR')
    await i18n.changeLanguage('en')
    await render('create')
    await click('.billing-plan-featured button')
    const pay = element.querySelector<HTMLButtonElement>('.billing-checkout-pay')!
    assert.equal(pay.disabled, false)
    await act(async () => { pay.click(); pay.click() })
    await settle()
    assert.equal(purchases, 1, 'a double click creates just one order')
    assert.equal(element.querySelector('.billing-checkout'), null)
    const link = element.querySelector<HTMLAnchorElement>('.billing-click-open')!
    assert.equal(link.href, order.checkoutUrl)
    assert.equal(link.target, '_blank', 'the QR tab remains available to receive confirmation')
    assert.equal(element.querySelectorAll('.billing-click-qr svg[role="img"], .billing-click-qr>svg').length, 1)
    assert.ok(element.querySelector('.billing-click-qr>svg path'), 'a local SVG contains the encoded payment')
    assert.equal(element.querySelector('.billing-click-payment input'), null, 'card details belong to CLICK')
    assert.equal(wallet.access?.active, false, 'creating or viewing a QR does not activate access')
    const activeTimers = paymentTimers().length
    assert.ok(activeTimers > 0)
    const beforePolling = accountReads
    for (let i = 0; i < 14; i++) {
      await act(async () => { for (const timer of paymentTimers()) timer.run() })
      await settle()
    }
    assert.ok(accountReads >= beforePolling + 14, 'QR confirmation polling continues beyond one minute')
    await render('reload')
    assert.equal(purchases, 1)
    assert.equal(element.querySelector<HTMLAnchorElement>('.billing-click-open')?.href, order.checkoutUrl, 'reload resumes the stored order')
    for (const language of ['uz', 'ru']) {
      await act(async () => { await i18n.changeLanguage(language) })
      assert.match(element.querySelector('.billing-click-payment')?.textContent ?? '', language === 'uz' ? /CLICK orqali to‘lash/ : /Оплата через CLICK/)
    }
    await act(async () => { await i18n.changeLanguage('en') })
    wallet.orders = [{ ...order, status: 'PROCESSING' }]
    await act(async () => { await useBillingStore.getState().refresh() })
    assert.match(element.querySelector('.billing-click-status')?.textContent ?? '', /confirmation/)
    assert.equal([...element.querySelectorAll('.billing-click-actions button')].some(button => /Cancel/.test(button.textContent ?? '')), false)
    wallet.orders = [{ ...order, status: 'APPROVED' }]
    wallet.access = { ...wallet.access!, kind: 'PREMIUM', tier: 'PRO', active: true }
    await act(async () => { for (const timer of paymentTimers()) timer.run() })
    await settle()
    assert.equal(element.querySelector('.billing-click-payment'), null, 'a confirmed order removes its QR')
    assert.equal(paymentTimers().length, 0, 'confirmation stops payment polling')
    assert.match(element.textContent ?? '', /Pro is active/)
    wallet.orders = [{ ...order }]
    await act(async () => { await useBillingStore.getState().refresh() })
    await click('.billing-click-actions button:last-child')
    assert.equal(element.querySelector('.billing-click-payment'), null, 'cancel removes the payable QR')
    assert.equal(paymentTimers().length, 0)
    wallet.orders = []
    enabled = false
    await act(async () => { await useBillingStore.getState().refresh() })
    await render('disabled')
    await click('.billing-plan-featured button')
    assert.equal(element.querySelector<HTMLButtonElement>('.billing-checkout-pay')?.disabled, true)
    assert.equal(element.querySelector('.billing-click-qr'), null, 'unconfigured payments never show a demonstration QR')
    console.log('PASS: CLICK order creation, double-click, local QR, persisted order, delayed confirmation, cancellation, locales and disabled provider')
  } finally {
    await act(async () => root.unmount())
    apiClient.get = previousGet; apiClient.post = previousPost; apiClient.delete = previousDelete
    window.setInterval = previousInterval; window.clearInterval = previousClearInterval
    useAuthStore.setState({ user: previousUser })
  }
}
