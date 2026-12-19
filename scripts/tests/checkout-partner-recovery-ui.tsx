import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router-dom'
import Membership from '@/features/billing/Membership'
import { BILLING_PRODUCTS } from '@/features/billing/catalog'
import { useAuthStore } from '@/store/authStore'
import { useBillingStore, type WalletOverview } from '@/features/billing/store'
import { ApiError, apiClient } from '@/lib/apiClient'
import i18n from '@/i18n'

function LocationProbe() { const location = useLocation(); return <output id="test-location">{location.search}</output> }

export async function run() {
  const element = document.getElementById('root')!, root = createRoot(element)
  const previousUser = useAuthStore.getState().user, previousGet = apiClient.get, previousPost = apiClient.post
  const wallet: WalletOverview = { canCreateClass: false, canJoinClass: false, subscriptions: [], orders: [],
    access: { kind: 'FREE', tier: 'FREE', active: false, startsAt: null, expiresAt: null, trialDays: null, daysRemaining: null } }
  const user = { id: 'recovery-buyer', email: 'buyer@gmail.com', fullName: 'Buyer', role: 'USER', access: wallet.access } as NonNullable<typeof previousUser>
  useAuthStore.setState({ user })
  useBillingStore.setState({ userId: user.id, wallet })
  let savedCode: string | null = 'SAVED6'
  let claimBehavior: (code: string) => Promise<{ code: string | null }> = async code => ({ code })
  const claims: string[] = [], quotes: string[] = [], purchases: Record<string, unknown>[] = []
  apiClient.get = async <T,>(path: string) => {
    if (path === '/billing/plans') return { products: BILLING_PRODUCTS, providers: [{ code: 'PAYME', currency: 'UZS', enabled: true }] } as T
    if (path === '/billing/discount') return { spun: false, discount: null } as T
    if (path === '/billing/affiliates/referral') return { code: savedCode } as T
    if (path === '/promo/status') return { telegramEnabled: false } as T
    if (path.startsWith('/billing/quote?')) {
      const query = new URL(path, 'https://example.test').searchParams
      const promoCode = query.get('promoCode') ?? '', product = BILLING_PRODUCTS.find(item => item.code === query.get('product'))!
      quotes.push(promoCode)
      const amountUsd = promoCode ? Math.round(product.amountUsd * .8) : product.amountUsd
      return { product: product.code, currency: 'UZS', promoCode, partnerPromo: !!promoCode,
        amountUsd, amountUzs: amountUsd * 130, subtotalUsd: product.amountUsd, subtotalUzs: product.amountUsd * 130,
        promoDiscountUsd: product.amountUsd - amountUsd, promoDiscountUzs: (product.amountUsd - amountUsd) * 130,
        rate: 13000, date: '2026-12-19', expiresAt: Date.now() + 900000, token: `quote-${promoCode}` } as T
    }
    return wallet as T
  }
  apiClient.post = async <T,>(path: string, body?: unknown) => {
    if (path === '/promo/redeem') throw new ApiError('Already linked', 409, 'ALREADY_CLAIMED')
    if (path === '/billing/affiliates/claim') {
      const { code } = body as { code: string }; claims.push(code)
      return await claimBehavior(code) as T
    }
    assert.equal(path, '/billing/checkout')
    purchases.push(body as Record<string, unknown>)
    throw new Error('Test stops before payment')
  }
  const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)) }) }
  let scene = 0
  const mount = async (code: string) => {
    claims.length = 0; quotes.length = 0; purchases.length = 0
    await act(async () => root.render(<MemoryRouter key={++scene} initialEntries={[`/premium?promo=${code}`]}><Membership /><LocationProbe /></MemoryRouter>))
    await settle()
  }
  const click = async (selector: string) => {
    await act(async () => { const button = element.querySelector<HTMLElement>(selector); assert.ok(button, selector); button.click() })
    await settle()
  }
  const choose = () => click('.billing-plan-featured button')
  const pay = () => element.querySelector<HTMLButtonElement>('.billing-checkout-pay')!
  const notice = () => element.querySelector('.billing-promo-notice')
  const codeValue = () => element.querySelector<HTMLInputElement>('#checkout-promo-code')?.value
  try {
    await i18n.changeLanguage('en')
    claimBehavior = async () => { throw new ApiError('Already linked', 409, 'ALREADY_CLAIMED') }
    await mount('OTHER6'); await choose()
    assert.equal(codeValue(), 'SAVED6')
    assert.equal(notice()?.getAttribute('data-reason'), 'RESTORED')
    assert.equal(pay().disabled, false, JSON.stringify({ code: codeValue(), quote: quotes.at(-1), checking: !!element.querySelector('.billing-promo-checking'), notice: notice()?.textContent }))
    await click('.billing-checkout-pay')
    assert.equal(purchases.at(-1)?.promoCode, 'SAVED6', 'checkout retains the original partner; a different link does not switch attribution')

    claimBehavior = async () => { throw new ApiError('Own code', 400, 'SELF_REFERRAL') }
    await mount('OWN123'); await choose()
    assert.match(notice()?.textContent ?? '', /your own partner code/)
    assert.match(element.querySelector('#checkout-promo-error')?.textContent ?? '', /your own partner code/)
    assert.equal(pay().disabled, true, 'a failed promo needs correction or an explicit choice to continue without it')
    assert.equal(notice()?.querySelector('a')?.getAttribute('href'), '/partner')
    await click('.billing-promo-notice button')
    assert.equal(notice(), null)
    assert.equal(element.querySelector('#test-location')?.textContent, '')
    assert.equal(codeValue(), '')
    assert.equal(pay().disabled, false, JSON.stringify({ code: codeValue(), quote: quotes.at(-1), checking: !!element.querySelector('.billing-promo-checking'), notice: notice()?.textContent }))
    await click('.billing-checkout-pay')
    assert.equal(purchases.at(-1)?.promoCode, undefined, 'continue without a code does not silently restore a referral')

    claimBehavior = async () => { throw new ApiError('Paused', 400, 'PARTNER_CODE_INACTIVE') }
    await mount('PAUSE6'); await choose()
    assert.match(notice()?.textContent ?? '', /owner has paused/)
    claimBehavior = async () => ({ code: 'GOOD20' })
    await act(async () => {
      const input = element.querySelector<HTMLInputElement>('#checkout-promo-code')!
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'GOOD20')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    assert.equal(pay().disabled, true, 'editing a rejected code does not charge the undiscounted amount before Apply')
    await act(async () => element.querySelector('.billing-checkout-promo')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    await settle()
    assert.equal(notice(), null, 'a valid replacement clears the previous failure')
    assert.equal(codeValue(), 'GOOD20')
    assert.equal(pay().disabled, false, JSON.stringify({ code: codeValue(), quote: quotes.at(-1), checking: !!element.querySelector('.billing-promo-checking'), notice: notice()?.textContent }))

    claimBehavior = async () => { throw new Error('Connection interrupted') }
    await mount('RETRY6'); await choose()
    assert.equal(notice()?.getAttribute('data-reason'), 'UNAVAILABLE')
    assert.doesNotMatch(notice()?.textContent ?? '', /not valid|paused/)
    claimBehavior = async () => ({ code: 'GOOD20' })
    await click('.billing-promo-notice button')
    assert.equal(codeValue(), 'GOOD20'); assert.equal(notice(), null)

    for (const late of ['success', 'failure'] as const) {
      let resolve!: (value: { code: string }) => void, reject!: (error: unknown) => void
      claimBehavior = async () => new Promise((done, fail) => { resolve = done; reject = fail })
      await mount('WAIT20'); await choose()
      assert.equal(pay().disabled, true, 'payment waits while the linked code is checked')
      await click('.billing-promo-checking button')
      await act(async () => { if (late === 'success') resolve({ code: 'GOOD20' }); else reject(new ApiError('Late own code', 400, 'SELF_REFERRAL')) })
      await settle()
      assert.equal(notice(), null, 'a late response cannot bring back a removed error')
      assert.equal(codeValue(), '', 'a late response cannot reapply a removed code')
      assert.equal(pay().disabled, false, JSON.stringify({ code: codeValue(), quote: quotes.at(-1), checking: !!element.querySelector('.billing-promo-checking'), notice: notice()?.textContent }))
    }

    claimBehavior = async () => ({ code: 'GOOD20' })
    await mount('PARTNERABCDEF123456'); await choose()
    assert.equal(codeValue(), 'GOOD20', 'old invitation links resolve to their short code')
    await mount('SAVE_20'); await choose()
    assert.equal(codeValue(), 'SAVE_20'); assert.equal(quotes.at(-1), 'SAVE_20')
    assert.equal(claims.length, 0, 'ordinary underscore promos are not mistaken for partner codes')

    claimBehavior = async code => ({ code })
    for (const code of ['SATPREMIUM', 'IELTS2026PREMIUMCODE']) {
      await mount(code); await choose()
      assert.equal(claims[0], code, 'long custom codes are checked with the partner service')
      assert.equal(codeValue(), code)
      assert.equal(quotes.at(-1), code)
      assert.equal(element.querySelector('.billing-plan-featured .billing-plan-price strong')?.textContent, '$4.79')
    }
    claimBehavior = async () => ({ code: null })
    await mount('ORDINARYPROMO2026'); await choose()
    assert.equal(codeValue(), 'ORDINARYPROMO2026', 'long ordinary promos continue to the quote without claiming a partner')
    assert.equal(notice(), null)

    savedCode = null
    claimBehavior = async () => { throw new ApiError('Already linked', 409, 'ALREADY_CLAIMED') }
    await mount('OTHER6'); await choose()
    assert.equal(notice()?.getAttribute('data-reason'), 'ALREADY_CLAIMED')
    assert.equal(element.querySelector('.billing-checkout-promo-applied'), null)
    savedCode = 'SAVED6'; claimBehavior = async code => ({ code })
    await mount(''); await choose()
    await act(async () => {
      const input = element.querySelector<HTMLInputElement>('#promo-code-input')!
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'OTHER6')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => element.querySelector('.promo-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    await settle()
    assert.equal(codeValue(), 'SAVED6', 'the general promo box also recovers the original partner')
    assert.match(element.querySelector('#test-location')?.textContent ?? '', /promo=SAVED6/)
    console.log('PASS: exact promo failures, saved-code recovery, non-discounted continuation, retry, stale responses, old links and underscore promos')
  } finally {
    await act(async () => root.unmount())
    apiClient.get = previousGet; apiClient.post = previousPost
    useAuthStore.setState({ user: previousUser })
  }
}
