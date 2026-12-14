import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import Listening from '@/components/IELTSReadingInterface'
import { findCambridgeIeltsSource, findCambridgeIeltsTest } from '@/data/cambridgeIeltsTests'
import { isAvailableIeltsTrackTest, getIeltsVisibleFullTestCatalog } from '@/utils/ieltsTrackCatalog'
import { resolveIeltsTestById } from '@/utils/ieltsTestCatalog'
import { evaluateReadingAnswers } from '@/utils/ieltsUtils'
import type { IELTSTest, TestResult } from '@/types/ieltsTypes'
import i18n from '@/i18n'

export async function run() {
  await i18n.changeLanguage('en')
  const fetchBefore = globalThis.fetch
  globalThis.fetch = (async (url: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public${url}`, 'utf8')) })) as typeof fetch
  const container = document.getElementById('root')!
  const catalog = getIeltsVisibleFullTestCatalog('listening')
  const delay = (ms: number) => act(async () => { await new Promise(resolve => setTimeout(resolve, ms)) })
  try {
    for (const book of [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]) for (let ordinal = 1; ordinal <= 4; ordinal++) {
      localStorage.clear()
      const id = `cambridge-${book}-test-${ordinal}-listening`
      const source = findCambridgeIeltsSource(id)!
      const test = findCambridgeIeltsTest(id)!
      assert.equal(source.status, undefined)
      assert.equal(isAvailableIeltsTrackTest('listening', id), true)
      assert.equal(catalog.find(entry => entry.testId === id)?.index, (book - 11) * 4 + ordinal)
      assert.equal(test.sections.length, 4)
      const existingContinuous = book === 12 && ordinal === 2
      if (existingContinuous) assert.equal(test.continuousAudioUrl, '/audio/cambridge-ielts/12-test-2.mp3', 'Retain the existing verified Test 6 recording')
      else assert.equal(test.continuousAudioUrl, undefined, 'Practice must retain access to each complete part')
      const tracks = existingContinuous ? [test.continuousAudioUrl!] : test.sections.map(section => section.audioUrl!)
      const results: unknown[] = []
      const root = createRoot(container)
      try {
        await act(async () => root.render(<MemoryRouter><Listening test={test} launchPreset={{ mode: 'simulation' }} onComplete={result => results.push(result)} onExit={() => {}} /></MemoryRouter>))
        await delay(2400)
        const play = [...container.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Play')
        assert.ok(play, `${id}: audio start control`)
        const firstQuestion = test.sections[0].questions[0]
        assert.ok(container.querySelector(`#question-card-${firstQuestion.id} :is(input, button)`), `${id}: answer control should be inside the question`)
        assert.equal(container.querySelector('[data-cambridge-panel], .cambridge-answer-grid'), null, `${id}: use native Listening components`)
        await act(async () => play.click())
        for (const [index, expected] of tracks.entries()) {
          const part = index + 1
          const audio = container.querySelector('audio')!
          const url = new URL(expected, 'https://ivygoo.com')
          const extension = [14, 20].includes(book) ? 'm4a' : 'mp3'
          assert.equal(url.pathname, existingContinuous ? '/audio/cambridge-ielts/12-test-2.mp3' : `/audio/cambridge-ielts/${book}-test-${ordinal}-part-${part}.${extension}`)
          if (!existingContinuous) assert.match(url.searchParams.get('v') ?? '', /^[a-f0-9]{12}$/)
          assert.equal(audio.getAttribute('src'), expected)
          assert.equal(container.querySelector('.listening-review-countdown'), null)
          await act(async () => audio.dispatchEvent(new window.Event('ended')))
          if (part < tracks.length) assert.equal(container.querySelector('.listening-review-countdown'), null, `${id}: an earlier part must not start the countdown`)
        }
        assert.equal(container.querySelector('[role="timer"]')?.textContent, '02:00')
        assert.equal(results.length, 0, 'The last part starts answer review before submission')
      } finally {
        await act(async () => root.unmount())
      }
    }
    assert.equal(catalog.filter(entry => entry.cambridge && isAvailableIeltsTrackTest('listening', entry.testId)).length, 44, 'Every Cambridge Listening paper now has matching audio')
    const corrected = findCambridgeIeltsTest('cambridge-14-test-2-listening')!.sections[3]
    assert.ok(corrected.duration! > 510 && corrected.duration! < 516, 'The weather lecture must end before the appended next test')
    const archived = JSON.parse(readFileSync('src/data/cambridgeIeltsPapers.json', 'utf8')) as { listening: { paper: IELTSTest } }[]
    const snapshot = archived[0].listening.paper
    const answer = snapshot.sections[1].questions[0]
    const savedAnswers = { [answer.id]: String(answer.correctAnswer) }
    const result = {
      testId: snapshot.id, date: new Date().toISOString(), score: 0, correctAnswers: 1, totalQuestions: 40, timeSpent: 1,
      answers: savedAnswers, detailedBreakdown: { paperSnapshot: snapshot, activeSectionIds: [snapshot.sections[1].id] },
    } as TestResult
    const restored = resolveIeltsTestById(snapshot.id, result)!
    const root = createRoot(container)
    try {
      await act(async () => root.render(<MemoryRouter><Listening test={restored}
        reviewPayload={{ result, showCorrectAnswers: true, initialQuestionId: answer.id }}
        onComplete={() => {}} onExit={() => {}} /></MemoryRouter>))
      assert.equal(container.querySelector<HTMLInputElement>(`#question-card-${answer.id} input`)?.value, savedAnswers[answer.id])
      assert.ok(container.querySelector('svg[aria-label="Fiddy Working Heritage Farm"] path'), 'Archived review retains the inline map')
      assert.equal(container.querySelector('[data-cambridge-panel], .cambridge-answer-grid'), null)
    } finally {
      await act(async () => root.unmount())
    }

    const section = findCambridgeIeltsTest('cambridge-11-test-2-listening')!.sections[1]
    const multiQuestion = section.questions[0]
    const [first, second] = multiQuestion.correctAnswer as string[]
    const score = (value: string[]) => evaluateReadingAnswers([section], { [multiQuestion.id]: value }).summary.correctAnswers
    assert.equal(score([second, first]), 2, 'Grouped controls preserve unordered scoring')
    assert.equal(score([first]), 1, 'Grouped controls preserve partial credit')
    console.log('PASS: all 44 Cambridge 11–21 Listening papers, original catalog order, 172 MP3/M4A parts and retained continuous Test 6, automatic playlist progression and final-track-only 2-minute review')
  } finally {
    globalThis.fetch = fetchBefore
  }
}
