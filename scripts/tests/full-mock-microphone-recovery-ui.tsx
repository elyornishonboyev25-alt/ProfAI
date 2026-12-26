import assert from 'node:assert/strict'
import { act, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import IELTSSpeakingTest from '@/pages/IELTSSpeakingTest'
import MockIELTSRun from '@/pages/MockIELTSRun'
import FullMockDeviceCheck from '@/components/ielts/FullMockDeviceCheck'
import { microphoneError, requestSpeakingMicrophone, MICROPHONE_CONNECTION_TIMEOUT_MS } from '@/lib/speakingMedia'
import { fullMockLaunchState, getFullMockCatalog, getFullMockCompletedSections, getFullMockOverallBand, getFullMockResults, saveFullMockSectionResult } from '@/utils/ieltsMockCatalog'
import { apiClient } from '@/lib/apiClient'
import { useAuthStore } from '@/store/authStore'
import i18n from '@/i18n'

export async function run() {
  await i18n.changeLanguage('en')
  const originalDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices')
  const originalRecorder = globalThis.MediaRecorder
  const originalPost = apiClient.post
  const originalUser = useAuthStore.getState().user
  const originalTimeout = globalThis.setTimeout
  const originalFetch = globalThis.fetch
  let request: () => Promise<MediaStream> = () => new Promise(() => {})
  let requests = 0
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: () => { requests++; return request() } } })
  globalThis.MediaRecorder = class {} as typeof MediaRecorder
  apiClient.post = (async () => ({})) as typeof apiClient.post
  globalThis.fetch = async () => new Response(JSON.stringify({ rows: [], me: null }), { headers: { 'Content-Type': 'application/json' } })
  const element = document.getElementById('root')!
  let root: ReturnType<typeof createRoot> | undefined
  let location = ''
  function Location() { const route = useLocation(); location = route.pathname + route.search; return null }
  const flush = () => act(async () => { await new Promise(resolve => originalTimeout(resolve, 40)) })
  const mount = async (path: string, state?: unknown) => {
    if (root) await act(async () => root!.unmount())
    root = createRoot(element)
    await act(async () => root!.render(<StrictMode><MemoryRouter initialEntries={[{ pathname: path.split('?')[0], search: path.includes('?') ? `?${path.split('?')[1]}` : '', state }]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Location /><Routes><Route path="/ielts/speaking/test/:id" element={<IELTSSpeakingTest />} /><Route path="/mock/ielts/:mockId" element={<MockIELTSRun />} /><Route path="/device-check" element={<FullMockDeviceCheck />} /></Routes></MemoryRouter></StrictMode>))
    await flush()
  }
  const click = async (label: string) => {
    const button = [...element.querySelectorAll<HTMLButtonElement>('button')].find(node => node.textContent?.trim() === label)
    assert.ok(button, `Missing action ${label}`)
    assert.equal(button.disabled, false)
    await act(async () => button.click())
    await flush()
  }
  let released = 0
  const stream = { getTracks: () => [{ stop() { released++ } }] } as unknown as MediaStream
  try {
    let late!: (stream: MediaStream) => void
    request = () => new Promise(resolve => { late = resolve })
    await assert.rejects(requestSpeakingMicrophone({ timeoutMs: 5 }), { name: 'TimeoutError' })
    late(stream); await Promise.resolve()
    assert.equal(released, 1, 'A late permission grant after timeout releases its stream')
    const controller = new AbortController()
    const pending = requestSpeakingMicrophone({ signal: controller.signal })
    controller.abort()
    await assert.rejects(pending, { name: 'AbortError' })
    late(stream); await Promise.resolve()
    assert.equal(released, 2, 'A cancelled permission request also releases late streams')
    const calls = requests
    await assert.rejects(requestSpeakingMicrophone({ signal: controller.signal }), { name: 'AbortError' })
    assert.equal(requests, calls, 'An already cancelled attempt never opens a prompt')
    request = async () => { throw new DOMException('Denied', 'NotAllowedError') }
    await assert.rejects(requestSpeakingMicrophone(), { name: 'NotAllowedError' })
    assert.match(microphoneError(new DOMException('', 'TimeoutError')), /saved answers are safe/)
    request = async () => stream
    assert.equal(await requestSpeakingMicrophone(), stream, 'A successful connection returns the live stream')
    assert.equal(released, 2, 'Successful streams belong to the caller and stay open')

    localStorage.clear()
    useAuthStore.setState({ user: { id: 'microphone-recovery-qa', fullName: 'QA', email: 'qa@example.test', role: 'USER', premium: true, xp: 0, level: 1, currentStreak: 0, onboardingCompleted: true } })
    const mock = getFullMockCatalog().find(mock => mock.fullyReady)!
    for (const section of ['listening', 'reading', 'writing'] as const) saveFullMockSectionResult(mock.id, section, { band: 7, testId: section, completedAt: '2026-12-26', ...(section === 'writing' ? { review: [{ label: 'Task 1', response: 'Saved writing answer.' }] } : { result: { testId: section, date: '2026-12-26', score: 7, correctAnswers: 30, totalQuestions: 40, answers: {}, timeSpent: 1500 } }) })
    const before = JSON.stringify(getFullMockResults(mock.id))
    const speaking = mock.sections.find(section => section.key === 'speaking')!
    request = () => new Promise(resolve => { late = resolve })
    await mount(speaking.launchPath!, fullMockLaunchState(mock.id, 'speaking'))
    assert.ok(element.querySelector('[data-ielts-ready="Speaking"]'))
    const beforeStart = requests
    await click('Back to tests')
    const exitDialog = document.querySelector<HTMLElement>('[role="alertdialog"]')!
    assert.ok(exitDialog, 'Exit confirmation can open above the ready overlay')
    await act(async () => exitDialog.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    assert.equal(document.querySelector('[role="alertdialog"]'), null, 'The foreground confirmation owns Escape')
    assert.equal(requests, beforeStart, 'Cancelling an exit never starts Speaking')
    await click('Start')
    await click('Cancel connection')
    assert.equal(element.querySelector('[aria-busy="true"]'), null)
    assert.ok(element.querySelector('.ielts-ready__start'))
    late(stream); await Promise.resolve()
    assert.equal(released, 3)

    globalThis.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) => originalTimeout(handler as (...args: unknown[]) => void, delay === MICROPHONE_CONNECTION_TIMEOUT_MS ? 5 : delay, ...args)) as typeof setTimeout
    await click('Start')
    assert.ok(element.querySelector('[role="alert"]')?.textContent?.includes('browser has not connected'))
    request = async () => { throw new DOMException('Denied', 'NotAllowedError') }
    await click('Start')
    assert.ok(element.querySelector('[role="alert"]')?.textContent?.includes('blocked'))
    await click('View saved results')
    assert.equal(location, `/mock/ielts/${mock.id}?results=saved`, 'Saved report opens directly through the real exit guard')
    assert.equal(element.querySelector('[role="dialog"]'), null)
    assert.ok(element.querySelector('.full-mock-results'))
    assert.equal(element.querySelector<HTMLButtonElement>('#result-card-speaking')!.disabled, true)
    assert.ok(element.querySelector('#result-card-speaking')?.textContent?.includes('Not completed'))
    assert.equal(element.querySelector('#result-card-speaking')?.textContent?.includes('0.0'), false)
    assert.equal(getFullMockOverallBand(mock.id), null)
    assert.deepEqual(getFullMockCompletedSections(mock.id), ['listening', 'reading', 'writing'])
    assert.equal(JSON.stringify(getFullMockResults(mock.id)), before, 'Viewing a report never completes or changes a section')
    await act(async () => element.querySelector<HTMLButtonElement>('#result-card-writing')!.click())
    assert.ok(element.textContent?.includes('Saved writing answer.'))
    await mount(`/mock/ielts/${mock.id}?results=saved`)
    assert.ok(element.querySelector('.full-mock-results'), 'Saved reports survive URL reload without history state')
    await click('Continue test')
    assert.ok(location.startsWith(speaking.launchPath!))
    assert.ok(element.querySelector('[data-ielts-ready="Speaking"]'))
    assert.equal(JSON.stringify(getFullMockResults(mock.id)), before)

    await mount('/device-check')
    request = async () => stream
    await click('Check microphone')
    assert.ok(element.textContent?.includes('Microphone permission checked'))
    assert.equal(released, 4, 'Preflight releases the microphone immediately')
    localStorage.clear()
    const incomplete = getFullMockCatalog().find(mock => !mock.fullyReady)!
    await mount(incomplete.sections.find(section => section.key === 'speaking')!.launchPath!, fullMockLaunchState(incomplete.id, 'speaking'))
    assert.equal(location, `/mock/ielts/${incomplete.id}`, 'An exam with a missing paper returns to its overview')
    assert.equal(element.querySelector('[role="dialog"]'), null, 'A safe availability redirect needs no exit confirmation')
    assert.ok(element.querySelector('.mrp-availability-notice'))
    await click('Practise available sections')
    const exam = document.querySelector<HTMLButtonElement>('.mrp-mode[aria-checked="false"]')!
    assert.equal(exam.disabled, true, 'Missing content cannot be started in Exam mode')
    assert.ok(document.querySelector('.mrp-mode[aria-checked="true"]')?.textContent?.includes('Practice mode'))
    await act(async () => [...document.querySelectorAll<HTMLButtonElement>('.mrp-dialog button')].find(button => button.textContent === 'Continue in practice mode')!.click())
    await flush()
    await act(async () => {
      for (const section of incomplete.sections.filter(section => section.available)) saveFullMockSectionResult(incomplete.id, section.key, { band: 7, testId: section.key, completedAt: '2026-12-26' })
    })
    await click('View saved results')
    assert.ok(element.textContent?.includes('A remaining section is unavailable'))
    assert.equal([...element.querySelectorAll('button')].some(button => button.textContent?.trim() === 'Continue test'), false, 'A report with no runnable section never offers an inert resume button')
    assert.equal(getFullMockOverallBand(incomplete.id), null)
    console.log('PASS: permission timeout/success/cancel, stream cleanup, denied/retry, StrictMode, saved report/reload/resume, device preflight, missing-paper redirect and complete practice reports')
  } finally {
    if (root) await act(async () => root!.unmount())
    globalThis.setTimeout = originalTimeout
    globalThis.fetch = originalFetch
    globalThis.MediaRecorder = originalRecorder
    apiClient.post = originalPost
    useAuthStore.setState({ user: originalUser })
    if (originalDevices) Object.defineProperty(navigator, 'mediaDevices', originalDevices)
    else Reflect.deleteProperty(navigator, 'mediaDevices')
    localStorage.clear()
  }
}
