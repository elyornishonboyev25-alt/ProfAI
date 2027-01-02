import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import assert from 'node:assert/strict'
import ListeningInterface from '../../src/components/IELTSReadingInterface'
import { MemoryRouter } from 'react-router-dom'
import { listeningFullTest15 } from '../../src/data/listeningFullTest15'
import type { IELTSTest, TestResult } from '../../src/types/ieltsTypes'
import i18n from '../../src/i18n'

const container = document.getElementById('root')!
const IELTSReadingInterface = (props: React.ComponentProps<typeof ListeningInterface>) => <MemoryRouter><ListeningInterface {...props} /></MemoryRouter>
const delay = (ms: number) => act(async () => { await new Promise(resolve => setTimeout(resolve, ms)) })
const base: IELTSTest = { ...listeningFullTest15, duration: 0.01 }

export async function run() {
  await i18n.changeLanguage('en')
  const originalTimeout = window.setTimeout.bind(window)
  const originalClear = window.clearTimeout.bind(window)
  const originalNow = Date.now
  let now = originalNow()
  Date.now = () => now
  const deadlines = new Map<number, () => void>()
  let counter = 100000
  window.setTimeout = ((fn: () => void, ms: number, ...args: unknown[]) => {
    if (ms === 120000) { const id = ++counter; deadlines.set(id, fn); return id }
    return originalTimeout(fn, ms, ...args)
  }) as typeof window.setTimeout
  window.clearTimeout = id => { deadlines.delete(id); originalClear(id) }
  const fire = async () => {
    now += 120001
    await act(async () => { for (const fn of [...deadlines.values()]) fn() })
  }
  const ended = () => act(async () => { container.querySelector('audio')!.dispatchEvent(new window.Event('ended')) })
  const click = async (label: string) => {
    const button = [...document.querySelectorAll('button')].find(el => el.textContent?.trim() === label || el.getAttribute('aria-label') === label)
    assert.ok(button, label)
    await act(async () => button.click())
  }
  try {
    for (const playlist of [false, true]) {
      localStorage.clear()
      const results: TestResult[] = []
      const test = playlist ? { ...base, continuousAudioUrl: undefined, sections: base.sections.map((s, i) => ({ ...s, audioUrl: `/part-${i}.mp3` })) } : base
      const root = createRoot(container)
      await act(async () => root.render(<IELTSReadingInterface test={test} launchPreset={{ mode: 'simulation' }} onComplete={r => results.push(r)} onExit={() => {}} />))
      await delay(2400)
      assert.ok(container.querySelector('.reading-reference-listening-clock'), 'Listening displays an audio clock')
      assert.equal(container.querySelector('.reading-reference-timer'), null, 'Listening never uses the Reading wall-clock deadline')
      assert.equal(results.length, 0, 'Short nominal duration must not submit Listening')
      assert.equal(container.querySelector('.listening-review-countdown'), null, 'No answer-review countdown before the audio ends')
      await click('Play')
      assert.equal(container.querySelector('[aria-label="Practice audio controls"]'), null, 'Simulation hides playback controls')
      if (playlist) {
        for (let i = 1; i < 4; i++) {
          await ended()
          assert.equal(container.querySelector('audio')!.getAttribute('src'), `/part-${i}.mp3`)
          assert.equal(deadlines.size, 0, 'Intermediate tracks must not start grace period')
          assert.equal(container.querySelector('.listening-review-countdown'), null)
        }
      }
      await act(async () => container.querySelector('audio')!.dispatchEvent(new window.Event('error')))
      assert.equal(deadlines.size, 0, 'Audio failure must not submit')
      assert.equal(container.querySelector('.listening-review-countdown'), null)
      await act(async () => container.querySelector('audio')!.dispatchEvent(new window.Event('canplay')))
      await ended()
      assert.equal(deadlines.size, 1)
      assert.equal(container.querySelector('[role="timer"]')?.textContent, '02:00')
      assert.equal(container.querySelector('.reading-reference-listening-clock')?.getAttribute('data-urgent'), 'true', 'The full two-minute review has a red clock surround')
      const deadlineId = [...deadlines.keys()][0]
      for (const [language, heading] of [['uz', 'Javoblaringizni tekshiring'], ['ru', 'Проверьте ответы'], ['en', 'Check your answers']]) {
        await act(async () => { await i18n.changeLanguage(language) })
        assert.equal(container.querySelector('.listening-review-countdown h2')?.textContent, heading)
        assert.equal([...deadlines.keys()][0], deadlineId, 'Changing language must not reset the countdown')
      }
      now += 1000
      await act(async () => document.dispatchEvent(new window.Event('visibilitychange')))
      assert.equal(container.querySelector('[role="timer"]')?.textContent, '01:59', 'Countdown uses elapsed time')
      await ended()
      assert.equal([...deadlines.keys()][0], deadlineId, 'Duplicate audio end cannot restart the countdown')
      const input = container.querySelector('input[placeholder="1"]')!
      await act(async () => {
        Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(input, '14 September')
        input.dispatchEvent(new window.Event('input', { bubbles: true }))
      })
      assert.equal([...deadlines.keys()][0], deadlineId, 'Editing answers must not restart the 2 minutes')
      now += 89000
      await act(async () => document.dispatchEvent(new window.Event('visibilitychange')))
      assert.equal(container.querySelector('[role="timer"]')?.textContent, '00:30')
      assert.ok(container.querySelector('.listening-review-countdown.is-urgent'), 'Final 30 seconds have a visible warning')
      await act(async () => deadlines.get(deadlineId)!())
      assert.equal(results.length, 0, 'No submission before the deadline')
      await fire()
      assert.equal(results.length, 1)
      assert.equal(results[0].answers['lt15-q1'], '14 September', 'Submit latest answers')
      assert.equal(results[0].correctAnswers, 1)
      await fire()
      assert.equal(results.length, 1, 'Submit once')
      await act(async () => root.unmount())
      assert.equal(deadlines.size, 0)

      const reviewRoot = createRoot(container)
      await act(async () => reviewRoot.render(<IELTSReadingInterface test={test} reviewPayload={{ result: results[0], showCorrectAnswers: true }} onComplete={() => assert.fail('Review must not submit')} onExit={() => {}} />))
      const reviewAudio = container.querySelector('audio')!
      Object.defineProperty(reviewAudio, 'duration', { configurable: true, value: 180 })
      await act(async () => reviewAudio.dispatchEvent(new window.Event('loadedmetadata')))
      const slider = container.querySelector<HTMLInputElement>('[aria-label="Seek Listening audio"]')!
      await act(async () => {
        Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(slider, '134')
        slider.dispatchEvent(new window.Event('input', { bubbles: true }))
      })
      assert.equal(reviewAudio.currentTime, 134, 'Review slider sets the recording position while paused')
      await ended()
      if (playlist) {
        assert.equal(reviewAudio.getAttribute('src'), '/part-0.mp3', 'Ending review audio does not advance to another part')
        await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Go to Part 2"]')!.click())
        assert.equal(reviewAudio.getAttribute('src'), '/part-1.mp3', 'Review loads the displayed part audio')
      }
      assert.equal(deadlines.size, 0, 'Review is not a timed attempt')
      assert.equal(container.querySelector('.listening-review-countdown'), null, 'Review playback has no answer-review countdown')
      await act(async () => reviewRoot.unmount())
    }

    localStorage.clear()
    const manualResults: TestResult[] = []
    const manualRoot = createRoot(container)
    await act(async () => manualRoot.render(<IELTSReadingInterface test={base} launchPreset={{ mode: 'practice' }} onComplete={r => manualResults.push(r)} onExit={() => {}} />))
    await delay(2400)
    await click('Play')
    const practiceControls = container.querySelector('[aria-label="Practice audio controls"]')!
    assert.ok(practiceControls, 'Practice shows playback controls')
    const audio = container.querySelector('audio')!
    Object.defineProperty(audio, 'duration', { configurable: true, value: 100 })
    await act(async () => audio.dispatchEvent(new window.Event('loadedmetadata')))
    const back = practiceControls.querySelector<HTMLButtonElement>('[aria-label="Back 10 seconds"]')!
    const forward = practiceControls.querySelector<HTMLButtonElement>('[aria-label="Forward 10 seconds"]')!
    assert.equal(back.disabled, true, 'Back is disabled at the start')
    await act(async () => forward.click())
    assert.equal(audio.currentTime, 10, 'Forward skips ten seconds')
    assert.equal(container.querySelector('.reading-reference-listening-time')?.textContent, '01:30', 'Audio clock follows practice seeking')
    await act(async () => back.click())
    assert.equal(audio.currentTime, 0, 'Back skips ten seconds')
    await click('Pause')
    assert.ok(practiceControls.textContent?.includes('Resume'), 'Practice can pause')
    await click('Resume')
    assert.ok(practiceControls.textContent?.includes('Pause'), 'Practice can resume')
    await ended()
    assert.equal(deadlines.size, 1)
    assert.equal(practiceControls.querySelector<HTMLButtonElement>('[aria-label="Forward 10 seconds"]')!.disabled, true, 'Controls stop after the final audio')
    await click('Submit')
    await click('Submit test')
    assert.equal(document.querySelector('[role=alertdialog]'), null, 'Short attempts submit without an eligibility interruption')
    assert.equal(deadlines.size, 0, 'Manual submit cancels automatic submission')
    await delay(3200)
    assert.equal(manualResults.length, 1)
    await fire()
    assert.equal(manualResults.length, 1)
    await act(async () => manualRoot.unmount())

    localStorage.clear()
    const root = createRoot(container)
    await act(async () => root.render(<IELTSReadingInterface test={base} launchPreset={{ mode: 'practice' }} onComplete={() => assert.fail('Unmounted test submitted')} onExit={() => {}} />))
    await delay(2400)
    await click('Play')
    await ended()
    assert.equal(deadlines.size, 1, 'Practice also follows audio')
    await act(async () => root.unmount())
    assert.equal(deadlines.size, 0, 'Leaving clears automatic submission')

    localStorage.clear()
    const partialTest = { ...base, continuousAudioUrl: undefined, sections: base.sections.map((section, index) => ({ ...section, audioUrl: `/practice-part-${index}.mp3` })) }
    const partialRoot = createRoot(container)
    await act(async () => partialRoot.render(<IELTSReadingInterface test={partialTest} launchPreset={{ mode: 'practice', partIndex: 2 }} onComplete={() => assert.fail('Partial practice submitted early')} onExit={() => {}} />))
    assert.equal(Boolean(container.querySelector('[role="dialog"]')), false, 'Part selection shows the mode choice before setup')
    await click('Enter Practice Library')
    assert.ok(container.querySelector('[role="dialog"]'), 'Practice opens the selected part setup before audio can start')
    await click('Start Training Session')
    await delay(2400)
    await click('Play')
    assert.equal(container.querySelector('audio')?.getAttribute('src'), '/practice-part-1.mp3', 'Part selection uses the existing one-based part number')
    await ended()
    assert.equal(container.querySelector('[role="timer"]')?.textContent, '02:00', 'Single-part practice gets the same 2-minute review')
    assert.equal(deadlines.size, 1)
    await act(async () => partialRoot.unmount())
    assert.equal(deadlines.size, 0)

    localStorage.clear()
    const reading = { ...base, id: 'reading-timer-control', module: 'Reading' as const, duration: 60 }
    const readingRoot = createRoot(container)
    await act(async () => readingRoot.render(<IELTSReadingInterface test={reading} launchPreset={{ mode: 'simulation' }} onComplete={() => {}} onExit={() => {}} />))
    await delay(2400)
    assert.match(container.querySelector('.reading-toolbar')!.textContent!, /\d+:\d{2}/, 'Reading keeps its timer')
    await act(async () => readingRoot.unmount())
    console.log('PASS: Listening practice playback controls; simulation restrictions; final audio + 120s countdown; playlists; errors; repeated end; latest answers; review; unmount; Reading timer')
  } finally {
    window.setTimeout = originalTimeout
    window.clearTimeout = originalClear
    Date.now = originalNow
  }
}
