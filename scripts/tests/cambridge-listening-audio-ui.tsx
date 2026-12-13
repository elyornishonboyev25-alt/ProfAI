import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import Listening from '@/components/IELTSReadingInterface'
import { findCambridgeIeltsSource, findCambridgeIeltsTest } from '@/data/cambridgeIeltsTests'
import { isAvailableIeltsTrackTest, getIeltsVisibleFullTestCatalog } from '@/utils/ieltsTrackCatalog'
import i18n from '@/i18n'

export async function run() {
  await i18n.changeLanguage('en')
  const fetchBefore = globalThis.fetch
  globalThis.fetch = (async (url: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public${url}`, 'utf8')) })) as typeof fetch
  const container = document.getElementById('root')!
  const catalog = getIeltsVisibleFullTestCatalog('listening')
  const delay = (ms: number) => act(async () => { await new Promise(resolve => setTimeout(resolve, ms)) })
  try {
    for (const book of [11, 13, 14, 15, 16, 17, 18, 19, 20, 21]) for (let ordinal = 1; ordinal <= 4; ordinal++) {
      localStorage.clear()
      const id = `cambridge-${book}-test-${ordinal}-listening`
      const source = findCambridgeIeltsSource(id)!
      const test = findCambridgeIeltsTest(id)!
      assert.equal(source.status, undefined)
      assert.equal(isAvailableIeltsTrackTest('listening', id), true)
      assert.equal(catalog.find(entry => entry.testId === id)?.index, (book - 11) * 4 + ordinal)
      assert.equal(test.sections.length, 4)
      assert.equal(test.continuousAudioUrl, undefined, 'Practice must retain access to each complete part')
      const results: unknown[] = []
      const root = createRoot(container)
      try {
        await act(async () => root.render(<MemoryRouter><Listening test={test} launchPreset={{ mode: 'simulation' }} onComplete={result => results.push(result)} onExit={() => {}} /></MemoryRouter>))
        await delay(2400)
        const play = [...container.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Play')
        assert.ok(play, `${id}: audio start control`)
        await act(async () => play.click())
        for (let part = 1; part <= 4; part++) {
          const audio = container.querySelector('audio')!
          const expected = test.sections[part - 1].audioUrl!
          const url = new URL(expected, 'https://ivygoo.com')
          const extension = [14, 20].includes(book) ? 'm4a' : 'mp3'
          assert.equal(url.pathname, `/audio/cambridge-ielts/${book}-test-${ordinal}-part-${part}.${extension}`)
          assert.match(url.searchParams.get('v') ?? '', /^[a-f0-9]{12}$/)
          assert.equal(audio.getAttribute('src'), expected)
          assert.equal(container.querySelector('.listening-review-countdown'), null)
          await act(async () => audio.dispatchEvent(new window.Event('ended')))
          if (part < 4) assert.equal(container.querySelector('.listening-review-countdown'), null, `${id}: an earlier part must not start the countdown`)
        }
        assert.equal(container.querySelector('[role="timer"]')?.textContent, '02:00')
        assert.equal(results.length, 0, 'The last part starts answer review before submission')
      } finally {
        await act(async () => root.unmount())
      }
    }
    for (const ordinal of [1, 3, 4]) assert.equal(isAvailableIeltsTrackTest('listening', `cambridge-12-test-${ordinal}-listening`), false, 'Unprovided recordings remain unavailable')
    const corrected = findCambridgeIeltsTest('cambridge-14-test-2-listening')!.sections[3]
    assert.ok(corrected.duration! > 510 && corrected.duration! < 516, 'The weather lecture must end before the appended next test')
    console.log('PASS: Cambridge 11/13–21 forty real papers, original catalog order, 160 MP3/M4A recordings, automatic playlist progression and final-track-only 2-minute review')
  } finally {
    globalThis.fetch = fetchBefore
  }
}
