import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import assert from 'node:assert/strict'
import Interface from '@/components/IELTSReadingInterface'
import { findCambridgeIeltsTest } from '@/data/cambridgeIeltsTests'
import { listeningWaveformPath, listeningWaveformUrl } from '@/utils/listeningWaveform'
import { useAuthStore } from '@/store/authStore'
import type { TestResult } from '@/types/ieltsTypes'
import i18n from '@/i18n'

export async function run() {
  await i18n.changeLanguage('en')
  useAuthStore.setState({ user: null, accessToken: null })
  const container = document.getElementById('root')!
  const source = findCambridgeIeltsTest('cambridge-11-test-2-listening')!
  const test = { ...source, continuousAudioUrl: source.sections[0].audioUrl }
  const originalFetch = globalThis.fetch, originalTimeout = globalThis.setTimeout
  const play = HTMLMediaElement.prototype.play, pause = HTMLMediaElement.prototype.pause
  globalThis.fetch = (async () => new Response(JSON.stringify({ version: 1, source: test.continuousAudioUrl, sha256: 'a'.repeat(64), duration: 240, peaks: Array.from({ length: 128 }, (_, i) => (i * 31) % 256) }), { headers: { 'Content-Type': 'application/json' } })) as typeof fetch
  globalThis.setTimeout = ((fn: (...args: unknown[]) => void, ms?: number, ...args: unknown[]) => originalTimeout(fn, ms === 2200 ? 0 : ms, ...args)) as typeof setTimeout
  let playCount = 0
  HTMLMediaElement.prototype.play = function () { playCount++; Object.defineProperty(this, 'paused', { configurable: true, value: false }); this.dispatchEvent(new window.Event('play')); return Promise.resolve() }
  HTMLMediaElement.prototype.pause = function () { Object.defineProperty(this, 'paused', { configurable: true, value: true }); this.dispatchEvent(new window.Event('pause')) }
  const delay = () => act(async () => { await new Promise(resolve => originalTimeout(resolve, 35)) })
  let root = createRoot(container)
  const click = async (label: string) => {
    const button = [...container.querySelectorAll<HTMLButtonElement>('button')].find(button => button.getAttribute('aria-label') === label || button.textContent?.trim() === label)
    assert.ok(button, label)
    await act(async () => button.click())
  }
  const change = async (element: HTMLInputElement | HTMLSelectElement, value: string) => act(async () => {
    const prototype = element instanceof window.HTMLSelectElement ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value)
    element.dispatchEvent(new window.Event(element instanceof window.HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
  })
  const mount = async (mode: 'practice' | 'simulation' | 'review') => {
    localStorage.clear(); window.sessionStorage.clear()
    const result: TestResult = { testId: test.id, date: new Date().toISOString(), score: 5, correctAnswers: 20, totalQuestions: 40, timeSpent: 1800, answers: {} }
    await act(async () => root.render(<MemoryRouter><Interface test={test} launchPreset={mode === 'review' ? undefined : { mode }} reviewPayload={mode === 'review' ? { result } : undefined} onComplete={() => assert.fail('Playback never submits before the review deadline')} onExit={() => {}} /></MemoryRouter>))
    await delay()
    const audio = container.querySelector('audio')!
    assert.ok(audio)
    Object.defineProperty(audio, 'duration', { configurable: true, value: 240 })
    Object.defineProperty(audio, 'readyState', { configurable: true, value: 4 })
    await act(async () => audio.dispatchEvent(new window.Event('loadedmetadata')))
    await click('Play')
    return audio
  }
  const reset = async () => { await act(async () => root.unmount()); localStorage.clear(); root = createRoot(container) }
  try {
    assert.equal(listeningWaveformUrl('/audio/cambridge-ielts/11-test-2-part-1.mp3?v=abc'), '/waveforms/listening/cambridge-ielts/11-test-2-part-1.json?v=abc')
    assert.equal(listeningWaveformUrl('/audio/ielts-listening/listening-full-test-8.mp3'), '/waveforms/listening/ielts-listening/listening-full-test-8.json')
    assert.ok(listeningWaveformPath([0, 255, 128, 0], 4).includes('v60.00'))
    for (const mode of ['practice', 'review'] as const) {
      const audio = await mount(mode)
      const slider = container.querySelector<HTMLInputElement>('[aria-label="Seek Listening audio"]')!
      assert.ok(slider && !slider.disabled)
      assert.equal(container.querySelector('input[type="file"]'), null, 'Only original audio is available')
      assert.ok(container.querySelector('.listening-studio__peaks'))
      await act(async () => {
        slider.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
        slider.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
        slider.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
      })
      assert.equal(audio.currentTime, 10, 'Rapid keyboard seeks use the native playback position')
      await change(slider, '40')
      assert.equal(audio.currentTime, 40)
      await click('Back 10 seconds'); assert.equal(audio.currentTime, 30)
      await click('Forward 10 seconds'); assert.equal(audio.currentTime, 40)
      await click('Pause'); assert.equal(audio.paused, true)
      await click('Resume'); assert.equal(audio.paused, false)
      await change(container.querySelector<HTMLSelectElement>('[aria-label="Playback speed"]')!, '1.5')
      assert.equal(audio.playbackRate, 1.5)
      await change(container.querySelector<HTMLInputElement>('[aria-label="Volume"]')!, '.4')
      assert.equal(audio.volume, .4)
      await click('Mute audio'); assert.equal(audio.muted, true)
      await click('Unmute audio'); assert.equal(audio.muted, false)
      await click('Set loop start A')
      await change(slider, '70'); await click('Set loop end B'); await click('Loop')
      audio.currentTime = 71
      await act(async () => audio.dispatchEvent(new window.Event('timeupdate')))
      assert.equal(audio.currentTime, 40, 'A–B playback returns to A')
      await act(async () => audio.dispatchEvent(new window.Event('ended')))
      assert.equal(audio.currentTime, 40, 'A loop at a track end does not advance the playlist')
      assert.equal(container.querySelector('.listening-review-countdown'), null, 'Looping never starts answer review')
      await click('Loop')
      await act(async () => audio.dispatchEvent(new window.Event('ended')))
      assert.equal(Boolean(container.querySelector('.listening-review-countdown')), mode === 'practice', 'Only the final practice audio starts the 2-minute review')
      if (mode === 'review') { await click('Replay'); assert.equal(audio.currentTime, 0) }
      await reset()
    }
    const audio = await mount('simulation')
    assert.equal(container.querySelector('[aria-label="Practice audio controls"]'), null, 'The reference design only exposes practice transport during practice')
    assert.equal(container.querySelector('[aria-label="Exam audio controls"]'), null, 'Exam uses the header audio clock without interactive transport')
    assert.equal(container.querySelector('[aria-label="Seek Listening audio"]'), null)
    assert.ok(container.querySelector('.reading-reference-listening-clock'))
    audio.currentTime = 20
    await act(async () => audio.dispatchEvent(new window.Event('timeupdate')))
    audio.currentTime = 80
    await act(async () => audio.dispatchEvent(new window.Event('seeking')))
    assert.equal(audio.currentTime, 20)
    audio.playbackRate = 2
    await act(async () => audio.dispatchEvent(new window.Event('ratechange')))
    assert.equal(audio.playbackRate, 1)
    const before = playCount
    await act(async () => audio.pause())
    assert.ok(playCount > before, 'Exam resumes a pause from external media controls')
    assert.equal(container.querySelector('.listening-review-countdown'), null)
    console.log('PASS waveform player: real waveform, seek, ±10s, speed, volume, mute, A–B loop, review replay, exam locks and final-audio countdown')
  } finally {
    await act(async () => root.unmount())
    globalThis.fetch = originalFetch; globalThis.setTimeout = originalTimeout
    HTMLMediaElement.prototype.play = play; HTMLMediaElement.prototype.pause = pause
  }
}
