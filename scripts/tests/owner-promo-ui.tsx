import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import OwnerDashboard from '@/pages/OwnerDashboard'
import PromoCode from '@/features/billing/PromoCode'
import { ApiError, apiClient } from '@/lib/apiClient'
import i18n from '@/i18n'
import { installOwnerDashboardFixture } from './owner-dashboard-fixture'

export async function run() {
  await i18n.changeLanguage('en')
  const element = document.getElementById('root')!
  const root = createRoot(element)
  const { restore } = installOwnerDashboardFixture()
  const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) }) }
  const input = async (selector: string, value: string) => {
    const field = element.querySelector<HTMLInputElement>(selector)!
    assert.ok(field, selector)
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value)
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const select = async (name: string, value: string) => {
    const field = element.querySelector<HTMLSelectElement>(`select[name="${name}"]`)!
    await act(async () => { field.value = value; field.dispatchEvent(new Event('change', { bubbles: true })) })
  }
  const submit = async (selector: string) => {
    await act(async () => { element.querySelector(selector)!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) }); await settle()
  }
  try {
    await act(async () => root.render(<MemoryRouter><OwnerDashboard /></MemoryRouter>)); await settle()
    const nav = element.querySelectorAll<HTMLButtonElement>('.owner-navigation button')
    assert.equal(nav.length, 7); assert.match(nav[4].textContent ?? '', /^Reviews/); assert.equal(nav[5].textContent, 'Promocode'); assert.equal(nav[6].textContent, 'Partners')
    await act(async () => nav[5].click()); await settle()
    assert.equal(nav[5].getAttribute('aria-pressed'), 'true')
    const activate = () => element.querySelector<HTMLButtonElement>('.owner-promo-activate')!
    assert.equal(activate().disabled, true)
    await input('input[name="code"]', 'launch_20')
    assert.equal(activate().disabled, true)
    await select('percent', '20')
    assert.equal(activate().disabled, false)
    await select('duration', 'WEEK')
    assert.equal(element.querySelector<HTMLSelectElement>('select[name="percent"]')!.value, '')
    await select('percent', '30')
    assert.equal(element.querySelector<HTMLSelectElement>('select[name="duration"]')!.value, '')
    await submit('.owner-promo-form')
    assert.match(element.querySelector('.owner-promo-message')?.textContent ?? '', /LAUNCH_20 is active/)
    assert.match(element.querySelector('.owner-promo-row')?.textContent ?? '', /LAUNCH_20.*30% discount/)
    assert.equal(element.querySelector<HTMLInputElement>('input[name="code"]')!.value, '')
    for (const duration of ['WEEK', 'MONTH', 'QUARTER', 'UNLIMITED']) {
      await input('input[name="code"]', `GIFT_${duration}`); await select('duration', duration); await submit('.owner-promo-form')
      assert.match(element.querySelector('.owner-promo-message')?.textContent ?? '', new RegExp(`GIFT_${duration} is active`))
    }
    const row = () => element.querySelector<HTMLElement>('.owner-promo-row')!
    const toggle = () => row().querySelectorAll<HTMLButtonElement>('button')[1]
    await act(async () => toggle().click()); await settle()
    assert.match(row().textContent ?? '', /Inactive/)
    await act(async () => toggle().click()); await settle()
    assert.match(row().textContent ?? '', /Active/)
    const deleteButton = () => row().querySelector<HTMLButtonElement>('.owner-promo-delete')!
    assert.equal(deleteButton().getAttribute('aria-label'), 'Delete GIFT_UNLIMITED')
    assert.ok(deleteButton().querySelector('svg'), 'Delete is a compact icon button')
    const realDelete = apiClient.delete
    let finishDelete: (() => void) | undefined, deletes = 0
    apiClient.delete = async <T,>(path: string) => {
      deletes++
      await new Promise<void>(resolve => { finishDelete = resolve })
      return realDelete<T>(path)
    }
    await act(async () => { deleteButton().click(); deleteButton().click() })
    assert.equal(deletes, 1); assert.equal(deleteButton().disabled, true)
    assert.ok(row().textContent?.includes('GIFT_UNLIMITED'), 'The row stays until deletion succeeds')
    await act(async () => finishDelete!()); await settle()
    assert.match(element.querySelector('.owner-promo-message')?.textContent ?? '', /GIFT_UNLIMITED has been deleted/)
    assert.ok(!element.querySelector('.owner-promo-list')?.textContent?.includes('GIFT_UNLIMITED'))
    apiClient.delete = async () => { throw new Error('Delete failed') }
    await act(async () => deleteButton().click()); await settle()
    assert.match(element.querySelector('.owner-promo-message[role="alert"]')?.textContent ?? '', /Could not delete/)
    assert.ok(row().textContent?.includes('GIFT_QUARTER'), 'Failed deletion preserves the row')
    assert.equal(deleteButton().disabled, false)
    apiClient.delete = realDelete
    await input('input[name="code"]', 'DUPLICATE')
    apiClient.post = async () => { throw new ApiError('Exists', 409, 'PROMO_EXISTS') }
    await submit('.owner-promo-form')
    assert.match(element.querySelector('.owner-promo-message[role="alert"]')?.textContent ?? '', /already exists/)
    assert.equal(element.querySelector<HTMLInputElement>('input[name="code"]')!.value, 'DUPLICATE')
    await act(async () => i18n.changeLanguage('uz'))
    assert.equal(element.querySelector('#owner-promo-title')?.textContent, 'Promokod')
    assert.equal(activate().textContent, 'Promokodni faollashtirish')
    await act(async () => i18n.changeLanguage('ru'))
    assert.equal(element.querySelector('#owner-promo-title')?.textContent, 'Промокоды')

    // Both new reward responses work in the user's existing promo input.
    await act(async () => i18n.changeLanguage('en'))
    let discount = '', refreshes = 0
    let response: object = { kind: 'DISCOUNT', code: 'LAUNCH_20', percent: 20 }
    apiClient.get = async <T,>() => ({ telegramEnabled: true }) as T
    apiClient.post = async <T,>() => response as T
    await act(async () => root.render(<MemoryRouter><PromoCode wheel={{ spun: true, discount: null, refresh: async () => {} }} onDiscount={code => { discount = code }} onRedeemed={() => { refreshes++ }} /></MemoryRouter>)); await settle()
    await input('#promo-code-input', 'LAUNCH_20'); await submit('.promo-form')
    assert.equal(discount, 'LAUNCH_20'); assert.equal(refreshes, 0)
    assert.match(element.querySelector('[role="status"]')?.textContent ?? '', /20% off/)
    for (const duration of ['WEEK', 'MONTH', 'QUARTER', 'UNLIMITED']) {
      response = { kind: 'OWNER_PREMIUM', duration, deferred: false }
      await input('#promo-code-input', `GIFT_${duration}`); await submit('.promo-form')
      assert.match(element.querySelector('[role="status"]')?.textContent ?? '', /Premium activated/)
    }
    assert.equal(refreshes, 4)
    console.log('PASS owner promo UI: activation, durations, toggles, icon deletion, duplicate clicks, failed deletion recovery, translations, and user redemption')
  } finally { await act(async () => root.unmount()); restore() }
}
