import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import OwnerAffiliates from '@/features/affiliates/AffiliatePanel'
import PartnerDashboard from '@/pages/PartnerDashboard'
import Membership from '@/features/billing/Membership'
import { BILLING_PRODUCTS } from '@/features/billing/catalog'
import { apiClient, ApiError } from '@/lib/apiClient'
import { useAuthStore } from '@/store/authStore'
import { useBillingStore, type WalletOverview } from '@/features/billing/store'
import i18n from '@/i18n'
import PartnerProgram, { ProgramExample } from '@/features/affiliates/ProgramPublic'
import PartnerDashboardCard from '@/features/affiliates/PartnerDashboardCard'
import { partnerEarningsExample } from '@/features/affiliates/programExample'
import AboutIvyGoo from '@/pages/AboutIvyGoo'
import { isPublicAccountRoute } from '@/utils/accountAccess'

function LocationProbe() { const location = useLocation(); return <pre data-testid="destination">{JSON.stringify({ path: location.pathname, state: location.state })}</pre> }

export async function run() {
  const element = document.getElementById('root')!, root = createRoot(element)
  const savedGet = apiClient.get, savedPost = apiClient.post, savedPatch = apiClient.patch
  const previousUser = useAuthStore.getState().user
  const partner = { id: 'partner-a', email: 'partner@gmail.com', code: 'K7M4Q9', active: true }
  const summary = [{ currency: 'UZS', earned: 1600000, paid: 0, pending: 1600000, sales: 1 }, { currency: 'USD', earned: 0, paid: 0, pending: 0, sales: 0 }]
  const page = <T,>(items: T[]) => ({ items, total: items.length, page: 1, pageSize: 20 })
  const posts: Array<{ path: string; body: unknown }> = []
  const patches: Array<{ path: string; body: unknown }> = []
  let codeConflict = false
  let invited = false, rejectInvite = false, hasPartner = true, restoredCode: string | null = partner.code, qualifiedBuyers = 4, failAccount = false
  const wallet: WalletOverview = { canCreateClass: false, canJoinClass: false, subscriptions: [], orders: [], access: { kind: 'FREE', tier: 'FREE', active: false, startsAt: null, expiresAt: null, trialDays: null, daysRemaining: null } }
  useAuthStore.setState({ user: { id: 'affiliate-ui', email: partner.email, fullName: 'Partner', role: 'USER', access: wallet.access } as NonNullable<typeof previousUser> })
  useBillingStore.setState({ userId: 'affiliate-ui', wallet })
  apiClient.get = async <T,>(path: string) => {
    if (path === '/billing/affiliates/me' && failAccount) throw new Error('Account check interrupted')
    if (path === '/billing/affiliates/me') return { partner: hasPartner ? { ...partner } : null, summary, referrals: 1, payoutReady: false, eligibility: { qualifiedBuyers, requiredBuyers: 5, unlocked: qualifiedBuyers >= 5, payoutReady: false, canWithdraw: false } } as T
    if (path.includes('/partners?')) return page([]) as T
    if (path === '/billing/affiliates/referral') return { code: restoredCode } as T
    if (path.startsWith('/billing/affiliates/owner?')) return page(invited ? [{ ...partner, summary, _count: { referrals: 1 } }] : []) as T
    if (path.includes('/activity?')) return page([{ createdAt: '2026-12-15T10:00:00Z', user: { id: 'customer', fullName: 'Aziza', createdAt: '2026-12-14T08:00:00Z' } }]) as T
    if (path.includes('/bonuses?')) return page([{ id: 'bonus', plan: 'PRO_1', currency: 'UZS', amountMinor: 8000000, sourceCommissionMinor: 1600000, affiliateCommissionMinor: 160000, status: 'APPROVED', createdAt: '2026-12-15T10:02:00Z', performedAt: null, affiliatePaidAt: null, user: { fullName: 'Dilshod' } }]) as T
    if (path.includes('/sales?')) return page([{ id: 'sale', plan: 'PRO_1', currency: 'UZS', amountMinor: 8000000, status: 'APPROVED', createdAt: '2026-12-15T10:01:00Z', performedAt: '2026-12-15T10:02:00Z', affiliateCommissionMinor: 1600000, affiliatePaidAt: null, affiliatePayoutStatus: 'WAITING_SETUP', user: { fullName: 'Aziza' } }]) as T
    if (path === '/billing/plans') return { products: BILLING_PRODUCTS, providers: [{ code: 'PAYME', currency: 'UZS', enabled: true }] } as T
    if (path === '/billing/discount') return { spun: true, discount: { id: 'wheel', percent: 50, expiresAt: new Date(Date.now() + 100000).toISOString() } } as T
    if (path.startsWith('/billing/quote?')) {
      const query = new URL(path, 'http://localhost').searchParams
      const product = BILLING_PRODUCTS.find(value => value.code === query.get('product'))!
      const promoCode = query.get('promoCode') ?? ''
      const amountUsd = Math.round(product.amountUsd * (promoCode ? .8 : .5))
      return { partnerPromo: !!promoCode, product: product.code, currency: 'UZS', promoCode, amountUsd, amountUzs: amountUsd * 130, subtotalUsd: product.amountUsd, subtotalUzs: product.amountUsd * 130, promoDiscountUsd: product.amountUsd - amountUsd, promoDiscountUzs: (product.amountUsd - amountUsd) * 130, rate: 13000, date: '2026-12-16', expiresAt: Date.now() + 900000, token: 'signed-affiliate-quote' } as T
    }
    if (path === '/promo/status') return { telegramEnabled: true, botUsername: 'IvyGoo_bot' } as T
    return wallet as T
  }
  apiClient.post = async <T,>(path: string, body?: unknown) => {
    posts.push({ path, body })
    if (path.endsWith('/owner')) {
      if (rejectInvite) throw new ApiError('duplicate', 409, 'PARTNER_EXISTS')
      invited = true; return partner as T
    }
    if (path.endsWith('/claim')) return { code: partner.code, percent: 20 } as T
    if (path.endsWith('/join')) { hasPartner = true; return { partner } as T }
    if (path === '/billing/checkout') throw new Error('Payment intercepted')
    throw new Error(`Unexpected POST ${path}`)
  }
  apiClient.patch = async <T,>(path: string, body?: unknown) => {
    patches.push({ path, body })
    if (path.endsWith('/code')) {
      if (codeConflict) throw new ApiError('occupied', 409, 'PROMO_EXISTS')
      partner.code = (body as { code: string }).code
      return { code: partner.code } as T
    }
    partner.active = (body as { active: boolean }).active; return { active: partner.active } as T
  }
  const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)) }) }
  const mount = async (node: React.ReactNode, path = '/') => { await act(async () => root.render(<MemoryRouter key={path + Math.random()} initialEntries={[path]}>{node}</MemoryRouter>)); await settle() }
  const click = async (label: string) => {
    const button = [...element.querySelectorAll<HTMLButtonElement>('button')].find(value => value.textContent === label)
    assert.ok(button, label); await act(async () => button.click()); await settle()
  }
  const input = async (selector: string, value: string) => { await act(async () => {
    const node = element.querySelector<HTMLInputElement>(selector)!; assert.ok(node)
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(node, value)
    node.dispatchEvent(new Event('input', { bubbles: true }))
  }) }
  const submit = async (selector: string) => { await act(async () => element.querySelector(selector)!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))); await settle() }
  try {
    await i18n.changeLanguage('en')
    await mount(<><ProgramExample /><ProgramExample compact /></>)
    assert.equal(element.querySelector('.program-receipt-earning dd')?.textContent, '$9.60')
    await input('#program-example-count', '25')
    assert.equal(element.querySelector<HTMLInputElement>('#program-example')?.value, '25')
    assert.equal(element.querySelector('.program-receipt-total dd')?.textContent, '$120.00')
    assert.equal(element.querySelector('.program-receipt-earning dd')?.textContent, '$24.00')
    assert.equal(element.querySelector('.program-receipt-bonus dd')?.textContent, '$2.25', 'sum individually rounded bonuses, not 10% of the total')
    await input('#program-example', '1')
    assert.equal(element.querySelector<HTMLInputElement>('#program-example-count')?.value, '1')
    assert.equal(element.querySelector('.program-receipt-earning dd')?.textContent, '$0.96')
    await input('#program-example-count', '0')
    assert.equal(element.querySelector('.program-receipt-earning dd')?.textContent, '$0.00')
    await input('#program-example-count', '10000')
    assert.equal(element.querySelector<HTMLInputElement>('#program-example-count')?.value, '1000')
    assert.equal(element.querySelector<HTMLInputElement>('#program-example-compact-count')?.value, '10', 'landing and public calculators have independent controls')
    assert.equal(partnerEarningsExample(-4).earnedTotal, 0)
    assert.equal(partnerEarningsExample(NaN).earnedTotal, 0)
    await mount(<PartnerDashboardCard />)
    assert.match(element.textContent ?? '', /K7M4Q9/)
    assert.equal(element.querySelector('a')?.getAttribute('href'), '/partner')
    assert.equal(element.querySelector('progress')?.value, 4)
    partner.active = false; await mount(<PartnerDashboardCard />)
    assert.match(element.textContent ?? '', /Code paused/)
    assert.equal(element.querySelector('a')?.getAttribute('href'), '/partner', 'paused invitations still have a visible dashboard entry')
    partner.active = true; hasPartner = false; await mount(<PartnerDashboardCard />)
    assert.equal(element.querySelector('.dashboard-partner-card'), null)
    hasPartner = true
    await act(async () => window.dispatchEvent(new Event('focus'))); await settle()
    assert.ok(element.querySelector('.dashboard-partner-card'), 'an invitation added while signed in appears on returning to the dashboard')
    failAccount = true; await mount(<PartnerDashboardCard />)
    assert.match(element.textContent ?? '', /could not load/)
    failAccount = false; await click('Retry')
    assert.ok(element.querySelector('.dashboard-partner-card'))
    const partnerUser = useAuthStore.getState().user
    hasPartner = false
    await act(async () => useAuthStore.setState({ user: { ...partnerUser!, id: 'uninvited-account', email: 'other@gmail.com' } }))
    assert.equal(element.querySelector('.dashboard-partner-card'), null, 'switching accounts never shows the previous partner’s code or balance')
    await settle()
    assert.equal(element.querySelector('.dashboard-partner-card'), null)
    hasPartner = true
    await act(async () => useAuthStore.setState({ user: partnerUser })); await settle()
    await mount(<OwnerAffiliates />)
    assert.match(element.textContent ?? '', /No partners yet/)
    await input('#affiliate-email', '  Partner@Gmail.com  '); await submit('.affiliate-invite')
    assert.deepEqual(posts[0], { path: '/billing/affiliates/owner', body: { email: 'partner@gmail.com' } })
    assert.match(element.textContent ?? '', /K7M4Q9/)
    assert.match(element.textContent ?? '', /no bank transfer has been made yet/)
    await click('Pause code'); assert.equal(partner.active, false); assert.match(element.textContent ?? '', /Paused/)
    await click('Activate code'); assert.equal(partner.active, true)
    await click('View people and purchases'); assert.match(element.textContent ?? '', /Aziza/)
    await click('Purchases'); assert.match(element.textContent ?? '', /IvyGoo Pro/); assert.match(element.textContent ?? '', /Awaiting payout connection/)
    rejectInvite = true
    await input('#affiliate-email', 'partner@gmail.com'); await submit('.affiliate-invite')
    assert.match(element.querySelector('[role="alert"]')?.textContent ?? '', /already a partner/)
    await mount(<PartnerDashboard />)
    assert.ok(element.querySelector('#partner')); assert.match(element.textContent ?? '', /20% of the amount actually paid/)
    assert.match(element.textContent ?? '', /Aziza/)
    await click('Purchases'); assert.match(element.textContent ?? '', /Awaiting payout connection/)
    assert.equal(element.querySelector('.affiliate-withdraw-button'), null, 'withdrawal button is hidden before five qualified buyers')
    await click('Partner bonuses'); assert.match(element.textContent ?? '', /Dilshod/); assert.match(element.textContent ?? '', /Partner commission/)
    assert.equal(element.querySelector('.affiliate-reversal-toggle'), null, 'a partner cannot reverse bonus records')
    qualifiedBuyers = 5; await mount(<PartnerDashboard />)
    assert.equal(element.querySelector<HTMLButtonElement>('.affiliate-withdraw-button')?.disabled, true, 'threshold does not pretend the payout provider is connected')
    hasPartner = false; await mount(<PartnerDashboard />)
    assert.equal(element.querySelector('#partner'), null, 'ordinary accounts have no partner dashboard')
    assert.match(element.textContent ?? '', /Join the partner program/)
    assert.equal(isPublicAccountRoute('/partners'), true); assert.equal(isPublicAccountRoute('/about'), true); assert.equal(isPublicAccountRoute('/partner'), false)
    await act(async () => useAuthStore.setState({ user: null }))
    await mount(<Routes><Route path="/partners" element={<PartnerProgram />} /><Route path="/register" element={<LocationProbe />} /></Routes>, `/partners?via=${partner.code}`)
    assert.match(element.textContent ?? '', /Recommend the tools you study with/)
    await act(async () => element.querySelector<HTMLInputElement>('.program-consent input')!.click())
    await submit('.program-join form')
    assert.match(element.querySelector('[data-testid="destination"]')?.textContent ?? '', /\/partners/)
    assert.match(element.querySelector('[data-testid="destination"]')?.textContent ?? '', /via=K7M4Q9/)
    await act(async () => useAuthStore.setState({ user: { id: 'affiliate-ui', email: partner.email, fullName: 'Partner', role: 'USER', access: wallet.access } as NonNullable<typeof previousUser> }))
    await mount(<Routes><Route path="/partners" element={<PartnerProgram />} /><Route path="/partner" element={<PartnerDashboard />} /></Routes>, `/partners?via=${partner.code}`)
    await act(async () => element.querySelector<HTMLInputElement>('.program-consent input')!.click()); await submit('.program-join form')
    assert.deepEqual(posts.find(value => value.path.endsWith('/join'))?.body, { accepted: true, termsVersion: '2026-12-17', sponsorCode: partner.code })
    await mount(<AboutIvyGoo />)
    assert.ok(element.querySelector('#ai')); assert.ok(element.querySelector('#data')); assert.match(element.textContent ?? '', /Google Gemini/)
    await mount(<Membership />, '/premium')
    assert.equal(element.querySelector('.billing-plan-featured .billing-plan-price strong')?.textContent, '$4.79', 'a verified partner code discounts the plan cards before opening checkout')
    assert.equal(element.querySelector('.plans-card-max .billing-plan-price strong')?.textContent, '$9.59')
    assert.equal(element.querySelector('.billing-plan-featured .plans-old-price')?.textContent, '$5.99')
    assert.equal(element.querySelector('.billing-plan-featured .plans-discount-chip')?.getAttribute('data-discount-source'), 'promo')
    assert.doesNotMatch(element.querySelector('.billing-plan-featured .plans-discount-chip')?.textContent ?? '', /🎡/)
    assert.equal(element.querySelector('.promo-live'), null, 'the wheel must not claim to be applied while partner pricing is active')
    assert.match(element.querySelector('.membership-offers summary')?.textContent ?? '', /20%/)
    await act(async () => element.querySelector<HTMLButtonElement>('.billing-segment button:nth-child(2)')!.click()); await settle()
    assert.equal(element.querySelector('.billing-plan-featured .billing-plan-price strong')?.textContent, '$12.79')
    await act(async () => element.querySelector<HTMLButtonElement>('.billing-segment button:nth-child(3)')!.click()); await settle()
    assert.equal(element.querySelector('.billing-plan-featured .billing-plan-price strong')?.textContent, '$43.99')
    await act(async () => element.querySelector<HTMLButtonElement>('.billing-segment button:first-child')!.click()); await settle()
    await act(async () => element.querySelector<HTMLButtonElement>('.billing-plan-featured button')!.click()); await settle()
    assert.equal(element.querySelector<HTMLInputElement>('#checkout-promo-code')?.value, partner.code, 'saved attribution restores the checkout code')
    assert.equal(element.querySelector('.billing-checkout-discount'), null, 'wheel copy must not imply a stacked partner discount')
    await act(async () => element.querySelector<HTMLButtonElement>('.billing-checkout-pay')!.click()); await settle()
    assert.equal((posts.find(value => value.path === '/billing/checkout')?.body as { promoCode?: string }).promoCode, partner.code)
    restoredCode = null; posts.length = 0
    await mount(<Membership />, `/premium?promo=${partner.code}`)
    assert.ok(posts.some(value => value.path.endsWith('/claim')), 'invitation links record attribution before a purchase')
    await act(async () => i18n.changeLanguage('uz')); await mount(<OwnerAffiliates />)
    assert.match(element.textContent ?? '', /Hamkorlar/); assert.match(element.textContent ?? '', /pul o‘tkazish xizmati ulanishi kutilmoqda/)
    await act(async () => { i18n.changeLanguage('en'); useAuthStore.setState({ user: { ...useAuthStore.getState().user!, email: 'elyornishonboyev000@gmail.com' } }) })
    await mount(<OwnerAffiliates />)
    await click('Edit promo code')
    assert.equal(element.querySelector<HTMLButtonElement>('.affiliate-code-save')?.disabled, true)
    await input('#partner-code-partner-a', 'ABCD')
    assert.equal(element.querySelector<HTMLButtonElement>('.affiliate-code-save')?.disabled, true)
    await input('#partner-code-partner-a', 'A'.repeat(21))
    assert.equal(element.querySelector<HTMLInputElement>('#partner-code-partner-a')?.value, 'A'.repeat(21), 'drafts remain editable without silently truncating')
    assert.equal(element.querySelector<HTMLButtonElement>('.affiliate-code-save')?.disabled, true)
    assert.match(element.querySelector('.affiliate-code-length')?.textContent ?? '', /Shorten/)
    await input('#partner-code-partner-a', '')
    assert.equal(element.querySelector<HTMLInputElement>('#partner-code-partner-a')?.value, '')
    await input('#partner-code-partner-a', 'satpremium')
    codeConflict = true; await click('Save code')
    assert.equal(element.querySelector<HTMLInputElement>('#partner-code-partner-a')?.value, 'satpremium')
    assert.match(element.querySelector('.affiliate-code-editor')?.textContent ?? '', /already in use/)
    codeConflict = false; await click('Save code')
    assert.equal(element.querySelector('.affiliate-code code')?.textContent, 'SATPREMIUM')
    assert.deepEqual(patches.at(-1)?.body, { code: 'SATPREMIUM', expectedCode: 'K7M4Q9' })
    assert.match(element.querySelector('.affiliate-code-saved')?.textContent ?? '', /Previously shared links still work/)
    await act(async () => useAuthStore.setState({ user: { ...useAuthStore.getState().user!, email: 'firdavsalimqulov998@gmail.com', nickname: 'erkinov' } }))
    await mount(<OwnerAffiliates />)
    assert.equal(element.querySelector('.affiliate-code-editor'), null, 'other authorised owners and owner handles cannot edit partner codes')
  } finally {
    await act(async () => root.unmount())
    apiClient.get = savedGet; apiClient.post = savedPost; apiClient.patch = savedPatch
    useAuthStore.setState({ user: previousUser })
  }
  console.log('Affiliate partner UI checks passed')
}
