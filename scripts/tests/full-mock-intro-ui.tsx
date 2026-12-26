import assert from 'node:assert/strict'
import { StrictMode, act, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import FullMockSectionGate from '@/components/ielts/FullMockSectionGate'
import MockIELTS from '@/pages/MockIELTS'
import MockIELTSRun from '@/pages/MockIELTSRun'
import { accountStorageFor } from '@/utils/accountStorage'
import { fullMockLaunchState, getFullMockCatalog, getFullMockCompletedSections, getFullMockOverallBand, retakeFullMock, saveFullMockSectionResult } from '@/utils/ieltsMockCatalog'
import i18n from '@/i18n'
import { useAuthStore } from '@/store/authStore'

export async function run() {
  await i18n.changeLanguage('en')
  const element = document.getElementById('root')!
  const [mock, second] = getFullMockCatalog().filter(mock => mock.fullyReady)
  let root: ReturnType<typeof createRoot> | undefined
  let mounts = 0
  let fullscreenCalls = 0
  let path = ''
  const oldFullscreen = document.documentElement.requestFullscreen
  const originalUser = useAuthStore.getState().user
  document.documentElement.requestFullscreen = async () => { fullscreenCalls++ }
  function Runner() { useEffect(() => { mounts++ }, []); path = useLocation().pathname; return <div data-runner>Actual exam runner</div> }
  const unmount = async () => { if (root) await act(async () => root!.unmount()); root = undefined }
  const mount = async (path: string, state?: unknown, strict = false) => {
    await unmount()
    root = createRoot(element)
    const tree = <MemoryRouter initialEntries={[{ pathname: path.split('?')[0], search: path.includes('?') ? '?' + path.split('?')[1] : '', state }]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Routes>
      <Route path="/test/:type/:id" element={<FullMockSectionGate><Runner /></FullMockSectionGate>} />
      <Route path="/ielts/:section/test/:id" element={<FullMockSectionGate><Runner /></FullMockSectionGate>} />
      <Route path="/mock/ielts" element={<MockIELTS embedded />} />
      <Route path="/mock/ielts/:mockId" element={<MockIELTSRun />} />
    </Routes></MemoryRouter>
    await act(async () => root!.render(strict ? <StrictMode>{tree}</StrictMode> : tree))
  }
  try {
    localStorage.clear()
    useAuthStore.setState({ user: { id: 'intro-mock-qa', fullName: 'QA', email: 'qa@example.test', role: 'USER', premium: true, xp: 0, level: 1, currentStreak: 0, onboardingCompleted: true,
      access: { kind: 'UNLIMITED', tier: 'MAX', active: true, startsAt: null, expiresAt: null, trialDays: null, daysRemaining: null } } })
    for (const section of mock.sections) {
      mounts = 0
      await mount(section.launchPath!, fullMockLaunchState(mock.id, section.key), true)
      assert.ok(mounts > 0, 'Every runner starts immediately, including StrictMode')
      assert.ok(element.querySelector('[data-runner]'))
      assert.equal(element.querySelector('video'), null)
      assert.equal(element.querySelector('.full-mock-intro'), null)
      await mount(section.launchPath! + '?mock=' + mock.id)
      assert.equal(path, section.launchPath, 'Reload without history state restores the same mock section')
      assert.ok(element.querySelector('[data-runner]'))
      saveFullMockSectionResult(mock.id, section.key, { band: 7, testId: section.key, completedAt: '2026-10-12' })
    }
    await mount(mock.sections[3].launchPath!, fullMockLaunchState(mock.id, 'speaking'))
    assert.ok(element.querySelector('.full-mock-results'), 'Completed mocks open results rather than another test')
    await mount('/test/listening/listening-full-1')
    assert.ok(element.querySelector('[data-runner]'), 'Standalone practice still opens normally')
    await mount(mock.sections[0].launchPath!, { ...fullMockLaunchState(mock.id, 'listening'), reviewPayload: { result: {} } })
    assert.ok(element.querySelector('[data-runner]'), 'Saved review bypasses exam order redirects')
    await mount(second.sections[3].launchPath!, fullMockLaunchState(second.id, 'speaking'))
    assert.equal(path, second.sections[0].launchPath, 'Stale later route goes directly to the first unfinished runner')
    await mount('/mock/ielts')
    const startExam = async () => {
      const start = element.querySelector<HTMLButtonElement>('.mrp-header .mock-run-start')
      assert.ok(start, `Missing mock start action: ${element.textContent?.slice(0, 1800)}`)
      await act(async () => start.click())
      const confirm = [...document.querySelectorAll<HTMLButtonElement>('.mrp-dialog button')].find(button => button.textContent?.includes('Start Listening'))
      assert.ok(confirm, `Missing Listening confirmation: ${document.body.textContent?.slice(-2200)}`)
      await act(async () => confirm.click())
    }
    assert.equal(element.querySelector(`[aria-label="Retake Full Mock ${mock.index}"]`), null, 'Catalog review never resets a completed exam')
    const search = element.querySelector<HTMLInputElement>('[aria-label="Search full mocks"]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(search, mock.title)
      search.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
    await act(async () => element.querySelector<HTMLButtonElement>(`[aria-label="Review Full Mock ${mock.index}"]`)!.click())
    assert.ok(element.querySelector('.full-mock-results'), 'Completed catalog cards open the saved report')
    assert.equal(getFullMockCompletedSections(mock.id).length, 4)
    await act(async () => { assert.equal(retakeFullMock(mock.id), true) })
    assert.equal(element.querySelector('[data-runner]'), null, 'Retake asks for the mode first')
    await startExam()
    assert.ok(element.querySelector('[data-runner]'), 'Exam mode opens Listening')
    assert.equal(element.querySelector('video'), null)
    assert.equal(fullscreenCalls, 1)
    localStorage.clear()
    await mount('/mock/ielts')
    const freshSearch = element.querySelector<HTMLInputElement>('[aria-label="Search full mocks"]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(freshSearch, mock.title)
      freshSearch.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
    await act(async () => element.querySelector<HTMLButtonElement>(`[aria-label="Start Full Mock ${mock.index}"]`)!.click())
    await startExam()
    assert.ok(element.querySelector('[data-runner]'), 'Start opens Listening after the mode choice, without an intro video')
    assert.equal(element.querySelector('video'), null)
    assert.equal(fullscreenCalls, 2)
    // https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail
    for (const [bands, expected] of [
      [[6.5, 6.5, 5, 7], 6.5], [[4, 3.5, 4, 4], 4], [[6.5, 6.5, 5.5, 6], 6],
      [[6.5, 6.5, 7, 7], 7], [[0, 0, 0, 0], 0], [[9, 9, 9, 9], 9],
    ] as [number[], number][]) {
      mock.sections.forEach((section, n) => saveFullMockSectionResult('full-mock-3', section.key, { band: bands[n], testId: 'qa', completedAt: '2026-10-12' }))
      assert.equal(getFullMockOverallBand('full-mock-3'), expected)
    }
    assert.equal(getFullMockOverallBand('full-mock-4'), null, 'All four grades are required')
    await unmount()
    localStorage.clear()
    accountStorageFor('intro-mock-qa').setItem(`ielts_test_session_${mock.sections[0].launchPath!.split('/').pop()}:mock:${mock.id}`, JSON.stringify({ isTestActive: true, deadline: Date.now() - 1 }))
    await mount(mock.sections[0].launchPath!, fullMockLaunchState(mock.id, 'listening'))
    assert.ok(element.querySelector('[data-runner]'), 'Expired saved sessions still reach the runner to submit')
    console.log('PASS: all four sections start without video; reload, StrictMode, stale routes, review, fullscreen, retake and official IELTS rounding')
  } finally {
    await unmount()
    document.documentElement.requestFullscreen = oldFullscreen
    useAuthStore.setState({ user: originalUser })
    localStorage.clear()
  }
}
