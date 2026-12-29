import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import ListeningAudioClock from '@/components/ielts/ListeningAudioClock'
import Timer from '@/components/Timer'
import i18n from '@/i18n'

export async function run() {
  await i18n.changeLanguage('en')
  const host = document.getElementById('root')!
  const root = createRoot(host)
  const sources = ['/part-a.wav', '/part-b.wav', '/part-c.wav']
  const probes: HTMLAudioElement[] = []
  const originalAudio = globalThis.Audio
  const realNow = Date.now
  globalThis.Audio = function () { const probe = document.createElement('audio'); probes.push(probe); return probe } as unknown as typeof Audio
  const clock = (index = 0, duration = 80, position = 20, reviewRemaining: number | null = null) => <ListeningAudioClock sources={sources} currentIndex={index} duration={duration} currentTime={position} active review={false} finished={reviewRemaining !== null} reviewRemaining={reviewRemaining} />
  try {
    await act(async () => root.render(clock()))
    assert.equal(host.querySelector('[role="timer"]')?.textContent, '01:00', 'Unknown future tracks show actual current-track time')
    assert.equal(probes.length, 3)
    await act(async () => {
      for (const [index, duration] of [80, 10, 20].entries()) {
        Object.defineProperty(probes[index], 'duration', { configurable: true, value: duration })
        probes[index].dispatchEvent(new Event('loadedmetadata'))
      }
    })
    assert.equal(host.querySelector('[role="timer"]')?.textContent, '01:30', 'Playlist clock sums actual remaining metadata durations')
    await act(async () => root.render(clock(1, 0, 3)))
    assert.equal(host.querySelector('[role="timer"]')?.textContent, '00:27', 'Next track uses its own cached duration, not the previous duration')
    await act(async () => root.render(clock(2, 20, 20, 120)))
    assert.equal(host.querySelector('[role="timer"]')?.textContent, '02:00')
    assert.equal(host.querySelector('[data-urgent]')?.getAttribute('data-urgent'), 'true')
    await act(async () => root.render(null))
    let now = realNow()
    const deadline = now + 301000
    Date.now = () => now
    const synchronized: number[] = []
    await act(async () => root.render(<Timer duration={3600} timeLeft={301} isActive deadline={deadline} syncIntervalSeconds={5} setTimeLeft={value => synchronized.push(value)} />))
    now += 2000
    await act(async () => document.dispatchEvent(new Event('visibilitychange')))
    // Use the compact variant so the parent clock surround can react immediately.
    await act(async () => root.render(<Timer variant="readingCompact" duration={3600} timeLeft={301} isActive deadline={deadline} syncIntervalSeconds={5} setTimeLeft={value => synchronized.push(value)} />))
    await act(async () => document.dispatchEvent(new Event('visibilitychange')))
    assert.equal(host.querySelector('[data-low-time]')?.getAttribute('data-low-time'), 'true', 'Five-minute warning uses the displayed clock even between parent syncs')
    assert.equal(host.querySelector('[role="timer"]')?.textContent, '04:59')
    assert.deepEqual(synchronized, [], 'Warning does not require a full paper rerender each second')
    console.log('PASS: real playlist durations, track transitions, red final review and exact five-minute warning between parent syncs')
  } finally {
    Date.now = realNow
    globalThis.Audio = originalAudio
    await act(async () => root.unmount())
  }
}
