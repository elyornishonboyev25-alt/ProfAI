import assert from 'node:assert/strict'
import { act, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import Objective from '@/components/IELTSReadingInterface'
import SingleWriting from '@/components/IELTSWritingTestInterface'
import FullWriting from '@/components/IELTSWritingFullTestInterface'
import ExaminerSession from '@/components/speaking/ExaminerSession'
import SpeakingPage from '@/pages/IELTSSpeakingTest'
import { listeningFullTest15 } from '@/data/listeningFullTest15'
import { fullReadingTest } from '@/data/fullReadingTest'
import { getWritingDayCatalog, getWritingFullTestCatalog } from '@/data/writingTestData'
import { accountStorageFor } from '@/utils/accountStorage'
import { hasActiveTest } from '@/hooks/useActiveTest'
import { useAuthStore } from '@/store/authStore'
import i18n from '@/i18n'

export async function run() {
  await i18n.changeLanguage('en')
  useAuthStore.setState({ user: null, accessToken: null })
  const host = document.getElementById('root')!
  const storage = accountStorageFor('guest')
  const originalNow = Date.now, originalFetch = globalThis.fetch
  const originalInterval = window.setInterval, originalClearInterval = window.clearInterval
  const originalPlay = HTMLMediaElement.prototype.play, originalPause = HTMLMediaElement.prototype.pause
  const originalMedia = navigator.mediaDevices, originalRecorder = globalThis.MediaRecorder
  let now = originalNow(), timerId = 100000, plays = 0, microphoneRequests = 0, blocked = false
  const timers = new Map<number, () => void>()
  Date.now = () => now
  window.setInterval = ((fn: () => void) => { const id = ++timerId; timers.set(id, fn); return id }) as typeof window.setInterval
  window.clearInterval = id => { timers.delete(id) }
  globalThis.fetch = (async () => new Response('{}', { status: 404 })) as typeof fetch
  HTMLMediaElement.prototype.play = function () {
    plays++
    if (blocked) return Promise.reject(new DOMException('Audio blocked', 'NotAllowedError'))
    Object.defineProperty(this, 'paused', { configurable: true, value: false })
    this.dispatchEvent(new window.Event('play'))
    return Promise.resolve()
  }
  HTMLMediaElement.prototype.pause = function () { Object.defineProperty(this, 'paused', { configurable: true, value: true }); this.dispatchEvent(new window.Event('pause')) }
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => { microphoneRequests++; throw new DOMException('Test permission denied', 'NotAllowedError') } } })
  Object.defineProperty(globalThis, 'MediaRecorder', { configurable: true, value: class { static isTypeSupported() { return true } } })
  let root: ReturnType<typeof createRoot> | undefined
  const unmount = async () => { if (root) { await act(async () => root!.unmount()); root = undefined }; assert.equal(document.querySelector('[inert]'), null, 'Ready overlay restores the page on exit') }
  const mount = async (node: ReactNode, strict = false, path = '/') => {
    await unmount(); root = createRoot(host)
    await act(async () => root!.render(<MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{strict ? <StrictMode>{node}</StrictMode> : node}</MemoryRouter>))
  }
  const advance = async (seconds: number) => { now += seconds * 1000; await act(async () => { for (const fn of [...timers.values()]) fn() }) }
  const start = async (label = 'Start') => {
    const button = host.querySelector<HTMLButtonElement>(`[data-ielts-ready] .ielts-ready__start`)!
    assert.equal(button.textContent?.trim(), label)
    await act(async () => button.click())
  }
  const objective = (listening: boolean, mock = false, part = false) => <Objective
    test={listening ? listeningFullTest15 : fullReadingTest} fullMockId={mock ? 'full-mock-15' : undefined}
    launchPreset={mock ? undefined : { mode: 'simulation', ...(part ? { partIndex: 2 } : {}) }}
    onExit={() => {}} onComplete={() => assert.fail('An unopened test must never submit')} />
  try {
    for (const listening of [true, false]) for (const mock of [false, true]) {
      localStorage.clear(); plays = 0
      const node = objective(listening, mock)
      await mount(node, mock)
      const key = `ielts_test_session_${listening ? listeningFullTest15.id : fullReadingTest.id}${mock ? ':mock:full-mock-15' : ''}`
      const ready = host.querySelector<HTMLElement>('[data-ielts-ready]')!
      assert.ok(ready)
      assert.equal(document.activeElement?.className, 'ielts-ready__start')
      assert.equal(plays, 0, 'Full mocks also wait for Play')
      assert.equal(hasActiveTest(), false)
      if (listening) {
        await act(async () => host.querySelector('audio')!.dispatchEvent(new window.Event('ended')))
        assert.equal(host.querySelector('.listening-review-countdown'), null, 'Pre-start media events cannot begin answer review')
      }
      await advance(120)
      let saved = JSON.parse(storage.getItem(key)!)
      assert.equal(saved.deadline, null)
      assert.equal(saved.elapsedSeconds, 0)
      assert.equal(saved.attemptStarted, false)
      await mount(node)
      assert.ok(host.querySelector('[data-ielts-ready]'), 'Reload before Start stays ready')
      assert.equal(plays, 0)
      await start(listening ? 'Play' : 'Start')
      assert.equal(host.querySelector('[data-ielts-ready]'), null)
      assert.equal(hasActiveTest(), true)
      saved = JSON.parse(storage.getItem(key)!)
      assert.equal(saved.attemptStarted, true)
      if (listening) assert.ok(plays > 0)
      else {
        const deadline = saved.deadline
        assert.equal(deadline, now + fullReadingTest.duration * 60_000)
        await advance(15); await mount(node)
        assert.equal(JSON.parse(storage.getItem(key)!).deadline, deadline, 'A started exam keeps its original deadline on reload')
      }
      await unmount()
    }
    for (const listening of [true, false]) {
      localStorage.clear(); plays = 0
      await mount(objective(listening, false, true))
      const launch = [...host.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.trim() === 'Launch Final Simulation')!
      await act(async () => launch.click())
      assert.ok(host.querySelector('[data-ielts-ready]'), 'Individual parts wait for an explicit start')
      assert.equal(plays, 0)
      await start(listening ? 'Play' : 'Start'); await unmount()
    }
    localStorage.clear(); blocked = true
    await mount(objective(true, true)); await start('Play')
    assert.ok(host.querySelector('[data-ielts-ready] [role="alert"]'), 'Blocked audio leaves a retryable Play overlay')
    assert.equal(hasActiveTest(), false)
    blocked = false; await start('Play'); await unmount()

    const task = getWritingDayCatalog().find(task => task.available)!
    const full = getWritingFullTestCatalog().find(test => test.available)!
    for (const kind of ['single', 'full', 'mock'] as const) {
      localStorage.clear()
      const node = kind === 'single' ? <SingleWriting task={task} autoStart autoTimerEnabled onExit={() => {}} />
        : <FullWriting fullTest={full} autoStart inFullMock={kind === 'mock'} fullMockId={kind === 'mock' ? 'full-mock-1' : undefined} onExit={() => {}} />
      const key = `profai:writing:draft:guest:${kind === 'single' ? task.id : full.id}${kind === 'mock' ? ':mock:full-mock-1' : ''}:session`
      await mount(node)
      assert.ok(host.querySelector('[data-ielts-ready="Writing"]'))
      await advance(180)
      assert.equal(JSON.parse(storage.getItem(key)!).deadline, null)
      assert.equal(hasActiveTest(), false)
      await mount(node)
      assert.ok(host.querySelector('[data-ielts-ready="Writing"]'))
      await start()
      const deadline = JSON.parse(storage.getItem(key)!).deadline
      const duration = kind === 'single' ? task.durationMinutes : full.tasks.reduce((sum, task) => sum + task.durationMinutes, 0)
      assert.equal(deadline, now + duration * 60_000)
      assert.equal(hasActiveTest(), true)
      await advance(30); await mount(node)
      assert.equal(JSON.parse(storage.getItem(key)!).deadline, deadline)
      await unmount()
    }
    localStorage.clear()
    await mount(<SingleWriting task={task} autoStart autoTimerEnabled={false} onExit={() => {}} />)
    assert.ok(host.querySelector('[data-ielts-ready]')?.textContent?.includes('no time limit'))
    await start(); await advance(180)
    assert.equal(JSON.parse(storage.getItem(`profai:writing:draft:guest:${task.id}:session`)!).deadline, null, 'Untimed practice remains untimed after Start')
    await unmount()

    localStorage.clear()
    await mount(<Routes><Route path="/ielts/speaking/test/:id" element={<SpeakingPage />} /></Routes>, false, '/ielts/speaking/test/speaking-day-2')
    const dayKey = 'profai:speaking:day:speaking-day-2'
    assert.ok(host.querySelector('[data-ielts-ready="Speaking"]'))
    const preparation = JSON.parse(storage.getItem(dayKey)!).prepLeft
    await advance(20)
    assert.equal(JSON.parse(storage.getItem(dayKey)!).prepLeft, preparation, 'Part 2 preparation waits for Start')
    await start(); await advance(1)
    assert.equal(JSON.parse(storage.getItem(dayKey)!).prepLeft, preparation - 1)
    await unmount()
    for (const automatic of [false, true]) {
      localStorage.clear()
      await mount(<ExaminerSession config={{ mode: 'full_mock' }} modeLabel="IELTS Speaking fixture" autoStart={automatic} sessionId="ready-fixture" onSaved={() => {}} onExit={() => {}} />, automatic)
      const before = microphoneRequests
      await advance(120)
      assert.ok(host.querySelector('[data-ielts-ready="Speaking"]'))
      assert.equal(microphoneRequests, before, 'Neither examiner audio nor microphone starts automatically')
      await start()
      assert.equal(microphoneRequests, before + 1)
      assert.ok(host.querySelector('[data-ielts-ready] [role="alert"]'), 'Microphone permission errors can be retried')
      await unmount()
    }
    console.log('PASS: explicit IELTS start gates; all four skills; standalone, parts and mocks; no audio/microphone/timers before Start; keyboard focus; blocked audio retry; reload deadlines and cleanup')
  } finally {
    await unmount()
    Date.now = originalNow; globalThis.fetch = originalFetch
    window.setInterval = originalInterval; window.clearInterval = originalClearInterval
    HTMLMediaElement.prototype.play = originalPlay; HTMLMediaElement.prototype.pause = originalPause
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: originalMedia })
    Object.defineProperty(globalThis, 'MediaRecorder', { configurable: true, value: originalRecorder })
  }
}
