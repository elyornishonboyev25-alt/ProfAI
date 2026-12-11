import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { apiClient } from '@/lib/apiClient'

export async function run() {
  const personal = process.env.WHEEL_UI_CONTEXT === 'personal'
  window.history.replaceState({}, '', personal ? '/spin' : '/spin?class=c123456789012345678901234')
  const opened: string[] = []
  const methods: string[] = []
  window.Telegram = { WebApp: { initData: 'signed-test-data', ready() {}, expand() {},
    openLink: url => { methods.push('website'); opened.push(url) }, openTelegramLink: url => { methods.push('telegram'); opened.push(url) }, initDataUnsafe: { user: { language_code: 'uz' } } } }
  const originalPost = apiClient.post
  apiClient.post = async <T,>(path: string, body?: unknown) => {
    assert.equal(path, '/wheel/state')
    assert.deepEqual(body, { initData: 'signed-test-data', ...(personal ? {} : { classId: 'c123456789012345678901234' }) })
    return { subscribed: true, linked: false, botUsername: 'IvyGoo_bot', segments: [50, 10, 15, 5, 25, 15, 20, 10],
      spin: { percent: 25, expiresAt: new Date(Date.now() + 3600000).toISOString(), active: true, used: false }, language: 'uz' } as T
  }
  const { default: SpinWheel } = await import('@/pages/SpinWheel')
  const element = document.getElementById('root')!
  const root = createRoot(element)
  try {
    await act(async () => { root.render(<SpinWheel />); await new Promise(resolve => setTimeout(resolve, 30)) })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)) })
    const button = element.querySelector<HTMLButtonElement>('.spin-result .spin-primary')
    assert.ok(button, element.textContent ?? 'missing wheel')
    assert.match(button.textContent!, personal ? /Saytda chegirma bilan olish/ : /Class hisobiga/)
    await act(async () => button.click())
    assert.equal(opened[0], personal ? new URL('/premium', window.location.origin).href : 'https://t.me/IvyGoo_bot?start=bill_c123456789012345678901234')
    assert.equal(methods[0], personal ? 'website' : 'telegram')
    assert.match(element.textContent!, personal ? /Hisob → Telegram/ : /ustoz va barcha o‘quvchilarga/)
    console.log(`${personal ? 'Personal website' : 'Class bot'} checkout opens from the wheel.`)
  } finally { await act(async () => root.unmount()); apiClient.post = originalPost; delete window.Telegram }
}
