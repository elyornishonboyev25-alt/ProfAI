import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router-dom'
import assert from 'node:assert/strict'
import Premium from '../../src/pages/Premium'
import { useAuthStore } from '../../src/store/authStore'
import { useBillingStore } from '../../src/features/billing/store'
import { isPremiumUser } from '../../src/utils/premiumAccess'
import type { AuthUser } from '../../src/types/platform'
import i18n from '../../src/i18n'

function Query() {
  const { search } = useLocation()
  return <output id="query">{search}</output>
}

export async function run() {
  const container = document.getElementById('root')!
  const root = createRoot(container)
  const base: AuthUser = {
    id: 'premium-ui-test', fullName: 'Test learner', email: 'learner@example.test',
    nickname: 'ordinary-learner', role: 'USER', premium: false,
    xp: 0, level: 1, currentStreak: 0, onboardingCompleted: true,
  }
  let paid = false
  let pending = false
  let checkoutCount = 0
  const id = 'test-order'
  const url = 'https://my.click.uz/services/pay?merchant_id=1&service_id=2&transaction_param=' + id + '&amount=480000'
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (input, options) => {
    const path = new URL(String(input), 'http://localhost').pathname
    if (path.endsWith('/billing/plans')) return Response.json({ providers: [{ code: 'CLICK', enabled: true }] })
    if (path.endsWith('/billing/quote')) return Response.json({ token: 'test-quote', amountUzs: 480000 })
    if (path.endsWith('/billing/checkout')) {
      assert.deepEqual(JSON.parse(String(options?.body)), {
        product: 'MAX_12', currency: 'UZS', provider: 'CLICK', quote: 'test-quote',
      })
      checkoutCount++
      pending = true
      return Response.json({ id, url })
    }
    if (path.endsWith('/billing/account')) return Response.json({
      access: { active: paid, kind: paid ? 'UNLIMITED' : 'FREE', tier: paid ? 'MAX' : 'FREE', expiresAt: null },
      subscriptions: [],
      orders: pending ? [{
        id, method: 'CLICK', plan: 'MAX_12', currency: 'UZS', amountMinor: 48000000,
        status: paid ? 'APPROVED' : 'PENDING', checkoutUrl: url, createdAt: new Date().toISOString(),
      }] : [],
    })
    return Response.json({})
  }
  try {
    await act(async () => root.render(
      <MemoryRouter initialEntries={['/premium?plan=MAX_12']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Premium /><Query />
      </MemoryRouter>,
    ))
    assert.equal(container.querySelectorAll('.pm-plans button').length, 3)
    assert.equal(container.querySelectorAll('.pm-plans button')[2].getAttribute('aria-pressed'), 'true')
    const plans = container.querySelectorAll<HTMLButtonElement>('.pm-plans button')
    await act(async () => plans[0].click())
    assert.equal(container.querySelector('#query')?.textContent, '?plan=MAX_1')
    await act(async () => plans[2].click())
    assert.equal(container.querySelector('#query')?.textContent, '?plan=MAX_12')
    await act(async () => useAuthStore.getState().setSession({ user: base, accessToken: 'test', refreshToken: 'test' }))
    assert.equal(isPremiumUser(useAuthStore.getState().user), false)
    await act(async () => container.querySelector<HTMLButtonElement>('.pm-pay button')!.click())
    assert.equal(checkoutCount, 1)
    assert.equal(container.querySelector('.billing-click-open')?.getAttribute('href'), 'https://t.me/IvyGoo_bot?start=pay_' + id)
    assert.ok(Array.from(container.querySelectorAll('a')).some(a => a.href === url))
    assert.equal(container.querySelector('.pm-pay'), null)
    paid = true
    await act(async () => useBillingStore.getState().refresh())
    assert.equal(isPremiumUser(useAuthStore.getState().user), true)
    assert.equal(container.querySelector('.billing-click-open'), null)
    assert.equal(container.querySelector('.pm-plans'), null)
    assert.ok(container.querySelector('.pm-body a[href="/dashboard?view=plan"]'))
    await act(async () => i18n.changeLanguage('uz'))
    assert.match(container.textContent!, /Umrbod Premium faol/)
    await act(async () => i18n.changeLanguage('ru'))
    assert.match(container.textContent!, /бессрочный Premium активен/)
    console.log('Premium guest, selected plan, Click checkout, Telegram invoice, activation and languages passed.')
  } finally {
    await act(async () => root.unmount())
    globalThis.fetch = originalFetch
  }
}
