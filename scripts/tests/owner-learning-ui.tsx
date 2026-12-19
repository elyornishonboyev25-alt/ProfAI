import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import OwnerLearnerActivity from '@/components/owner/OwnerLearnerActivity'
import LearningActivityTracker from '@/components/owner/LearningActivityTracker'
import { apiClient } from '@/lib/apiClient'
import { useAuthStore } from '@/store/authStore'
import { accountStorageFor } from '@/utils/accountStorage'
import { LEARNER_ACTIVITY_PREFIX } from '@/utils/learnerActivity'

export async function run() {
  const originalGet = apiClient.get, previous = useAuthStore.getState()
  const element = document.getElementById('root')!, root = createRoot(element)
  const requests: string[] = []
  let fail = false, hold = false, finish: (() => void) | undefined
  const user = { id: 'learning-ui', fullName: 'Elyor', email: 'elyornishonboyev000@gmail.com', role: 'USER' as const, premium: true, xp: 0, level: 1, currentStreak: 0, onboardingCompleted: true }
  const person = { id: 'learner', fullName: 'Aziza Karimova', email: 'aziza@example.test', nickname: 'aziza', createdAt: '2026-12-01T12:00:00Z' }
  const detail = { user: { ...person, xp: 200, level: 3, currentStreak: 2 }, total: 2, pageSize: 30,
    summary: { tests: 1, speaking: 1, aiChats: 1, aiVoice: 1, durationSec: 1200, categories: { articles: { events: 1, durationSec: 90 }, podcast: { events: 1, durationSec: 60 } } },
    items: [{ id: 'reading', category: 'tests', kind: 'result', title: 'Reading Mock 1', at: '2026-12-19T10:00:00Z', score: 7, maxScore: 9, durationSec: 600, details: { correct: 30, total: 40 } },
      { id: 'chat', category: 'ai', kind: 'chat', title: 'Practice chat', at: '2026-12-19T11:00:00Z', score: null, maxScore: null, durationSec: null, details: { messages: 8 } }], aiUsage: [] }
  apiClient.get = async <T,>(path: string) => {
    requests.push(path)
    if (fail) throw Error('Unavailable')
    const params = new URL(path, 'http://localhost').searchParams
    if (!path.includes('/learners/')) return { items: params.get('page') === '2' ? [{ ...person, id: 'second', fullName: 'Second Learner' }] : [person], total: 21, pageSize: 20 } as T
    const result = params.get('category') === 'articles' ? { ...detail, total: 0, items: [] } : detail
    if (hold) return new Promise<T>(resolve => { finish = () => resolve(result as T) })
    return result as T
  }
  const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) }) }
  const button = (text: string) => [...element.querySelectorAll<HTMLButtonElement>('button')].find(node => node.textContent === text)!
  const click = async (node: HTMLButtonElement) => { assert.ok(node); await act(async () => node.click()); await settle() }
  const render = async (language: 'en' | 'uz' = 'en') => { await act(async () => root.render(<OwnerLearnerActivity language={language} reload={0} />)); await settle() }
  try {
    useAuthStore.setState({ user: { ...user, email: 'firdavsalimqulov998@gmail.com' } })
    await render(); assert.equal(element.textContent, ''); assert.equal(requests.length, 0, 'Other site owners must not request learning data')
    await act(async () => useAuthStore.setState({ user })); await render()
    assert.match(element.textContent!, /Aziza Karimova/)
    await click(button('Next')); assert.match(element.textContent!, /Second Learner/)
    await click(button('Previous'))
    await click(element.querySelector<HTMLButtonElement>('.learner-account')!)
    assert.match(element.textContent!, /Reading Mock 1/); assert.match(element.textContent!, /7 \/ 9/)
    assert.match(element.textContent!, /Correct: 30\/40/); assert.match(element.textContent!, /8 messages/)
    assert.match(element.textContent!, /Not recorded/)
    const select = element.querySelector<HTMLSelectElement>('select[aria-label="All activities"]')!
    hold = true
    await act(async () => { select.value = 'articles'; select.dispatchEvent(new Event('change', { bubbles: true })) }); await settle()
    assert.equal(element.querySelector('.learner-entry'), null, 'Do not show stale history under a changed filter')
    hold = false
    await click(button('Back to accounts'))
    await act(async () => finish!()); await settle()
    assert.ok(element.querySelector('.learner-account')); assert.equal(element.querySelector('.learner-entry'), null)
    fail = true; await click(button('Next')); assert.match(element.querySelector('[role="alert"]')?.textContent ?? '', /Could not load/)
    fail = false; await click(button('Retry')); assert.match(element.textContent!, /Second Learner/)
    await render('uz'); assert.match(element.textContent!, /O‘quv faoliyati/)
    await act(async () => useAuthStore.setState({ user: { ...user, email: 'someone@example.test', nickname: 'erkinov' } }))
    assert.equal(element.textContent, '', 'Owner nickname must not reveal this private panel')
    console.log('PASS private learner UI: email-only access, paging, results, missing time, stale response isolation, retry and Uzbek')

    // Exercise real timer storage without waiting for wall time. Paused and
    // hidden playback must not become podcast study time.
    await act(async () => useAuthStore.setState({ user }))
    const originalNow = Date.now, originalInterval = window.setInterval, originalClear = window.clearInterval
    let clock = originalNow(), timer: (() => void) | undefined
    Date.now = () => clock
    window.setInterval = ((callback: () => void) => { timer = callback; return 9876 }) as typeof window.setInterval
    window.clearInterval = (() => {}) as typeof window.clearInterval
    const key = LEARNER_ACTIVITY_PREFIX + new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(clock)).slice(0, 7)
    const storage = accountStorageFor(user.id)
    const read = () => Object.values(JSON.parse(storage.getItem(key) ?? '{}')) as { durationSec: number; title: string }[]
    try {
      await act(async () => root.render(<MemoryRouter initialEntries={['/podcast']}><LearningActivityTracker enabled /></MemoryRouter>))
      const tick = () => { clock += 15000; timer!() }
      await act(async () => tick()); assert.equal(read().length, 0)
      const playback = (playing: boolean) => window.dispatchEvent(new CustomEvent('profai:podcast-playback', { detail: { playing, id: 'episode-1', title: 'Science episode' } }))
      await act(async () => { playback(true); tick() })
      assert.equal(read()[0].durationSec, 15); assert.equal(read()[0].title, 'Science episode')
      await act(async () => { playback(false); tick() }); assert.equal(read()[0].durationSec, 15)
      await act(async () => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); playback(true); tick() })
      assert.equal(read()[0].durationSec, 15)
      Object.defineProperty(document, 'hidden', { configurable: true, value: false })
      console.log('PASS learning tracker: records real playback, ignores paused and hidden playback, preserves episode identity')
    } finally {
      await act(async () => root.render(null))
      Date.now = originalNow; window.setInterval = originalInterval; window.clearInterval = originalClear
    }
  } finally {
    await act(async () => root.unmount()); apiClient.get = originalGet
    useAuthStore.setState({ user: previous.user, accessToken: previous.accessToken, refreshToken: previous.refreshToken })
  }
}
