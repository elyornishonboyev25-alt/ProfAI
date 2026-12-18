import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import '../../src/i18n'
import IELTSReadingInterface from '../../src/components/IELTSReadingInterface'
import ListeningTranscriptPane from '../../src/components/ielts/ListeningTranscriptPane'
import { telegramListeningTests } from '../../src/data/telegramIeltsPapers'
import { loadListeningTranscript, validListeningTranscript, transcriptHighlights } from '../../src/utils/listeningTranscript'
import type { ListeningTranscript } from '../../src/types/listeningTranscript'

export async function run() {
  const test = telegramListeningTests[0]
  const section = test.sections[0]
  const text = 'According to our records, you live at 102 Market Street in Northbridge.'
  const start = text.indexOf('Market')
  const transcript: ListeningTranscript = {
    sectionId: section.id, title: section.title, audioUrl: section.audioUrl!, audioSha256: 'a'.repeat(64),
    status: 'verified', source: { label: 'Review test fixture' },
    turns: [{ speaker: 'Insurance official', text, evidence: [{ start, end: start + 6, quote: 'Market', questionIds: ['tg-l31-q2'] }] }],
  }
  assert.equal(validListeningTranscript(transcript, section), true)
  assert.equal(validListeningTranscript({ ...transcript, status: 'unverified-draft' }, section), false)
  assert.equal(validListeningTranscript({ ...transcript, audioUrl: '/another-recording.mp3' }, section), false)
  assert.equal(validListeningTranscript({ ...transcript, audioUrl: undefined }, { ...section, audioUrl: undefined }), false, 'A transcript needs an explicit recording identity')
  assert.equal(validListeningTranscript({ ...transcript, turns: [null] }, section), false)
  const corrupt = JSON.parse(JSON.stringify(transcript))
  corrupt.turns[0].evidence[0].quote = 'An invented answer'
  assert.equal(validListeningTranscript(corrupt, section), false)
  const segments = transcriptHighlights(text, transcript.turns[0].evidence)
  assert.equal(segments.map(segment => segment.text).join(''), text)
  assert.equal(segments.filter(segment => segment.questionIds.length).map(segment => segment.text).join(''), 'Market')

  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const originalFetch = globalThis.fetch
  const requested: string[] = []
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    requested.push(url)
    return { ok: true, json: async () => url.includes(section.id) ? transcript : null } as Response
  }) as typeof fetch
  const result = { testId: test.id, date: '2026-12-04', score: 1, correctAnswers: 1, totalQuestions: 40,
    timeSpent: 1200, answers: { 'tg-l31-q2': 'Market' }, detailedBreakdown: { activeSectionIds: [section.id] } }
  const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 20)) })
  try {
    await act(async () => root.render(<MemoryRouter><IELTSReadingInterface test={test} reviewPayload={{ result, showCorrectAnswers: true }} onExit={() => {}} onComplete={() => {}} /></MemoryRouter>))
    await settle()
    assert.equal(host.querySelector('.listening-transcript mark')?.textContent, 'Market')
    assert.ok(host.querySelector('.listening-transcript')?.textContent?.includes('Insurance official'))
    const hide = host.querySelector<HTMLButtonElement>('button[aria-pressed="true"][aria-label]')
    const toggle = [...host.querySelectorAll<HTMLButtonElement>('button')].find(button => /Hide Correct Answers|Hide correct answers|javoblarni yashirish/i.test(button.getAttribute('aria-label') ?? '')) ?? hide
    assert.ok(toggle, 'The existing answer-visibility control is present')
    await act(async () => toggle.click())
    assert.equal(host.querySelector('.listening-transcript'), null, 'Hide answers removes the entire transcript and its highlights')
    assert.equal(host.textContent?.includes('Insurance official'), false)
    const show = [...host.querySelectorAll<HTMLButtonElement>('button')].find(button => button.getAttribute('aria-pressed') === 'false' && /Answers|javob/i.test(button.getAttribute('aria-label') ?? ''))!
    await act(async () => show.click())
    await settle()
    assert.equal(host.querySelector('.listening-transcript mark')?.textContent, 'Market')
    assert.equal(requested.filter(url => url.includes('/transcripts/listening/')).length, 1, 'Reopening the same transcript uses the checked cache')
    assert.equal(await loadListeningTranscript({ ...section, audioUrl: '/different-recording.mp3' }), null, 'A cached section cannot leak the transcript for a different recording')
    await act(async () => root.render(<MemoryRouter key="practice"><IELTSReadingInterface test={test} onExit={() => {}} onComplete={() => {}} /></MemoryRouter>))
    assert.equal(host.querySelector('.listening-transcript'), null, 'A running or unopened test never reveals a transcript')

    const continuousSection = { ...section, id: 'continuous-transcript-part', audioUrl: undefined }
    const continuousTest = { ...test, id: 'continuous-transcript-test', sections: [continuousSection], continuousAudioUrl: section.audioUrl }
    globalThis.fetch = (async () => ({ ok: true, json: async () => ({ ...transcript, sectionId: continuousSection.id }) })) as typeof fetch
    await act(async () => root.render(<MemoryRouter key="continuous"><IELTSReadingInterface test={continuousTest} reviewPayload={{ result: { ...result, testId: continuousTest.id, detailedBreakdown: { activeSectionIds: [continuousSection.id] } }, showCorrectAnswers: true }} onExit={() => {}} onComplete={() => {}} /></MemoryRouter>))
    await settle()
    assert.equal(host.querySelector('.listening-transcript mark')?.textContent, 'Market', 'A full recording supplies audio identity to sections without individual audio URLs')

    const paired = test.sections[1]
    const pairedId = paired.questions[0].id
    globalThis.fetch = (async () => ({ ok: true, json: async () => ({ ...transcript,
      sectionId: paired.id, audioUrl: paired.audioUrl,
      turns: [{ speaker: 'Programme coordinator', text: 'Develop supportive relationships.', evidence: [{ start: 0, end: 33, quote: 'Develop supportive relationships.', questionIds: [pairedId] }] }],
    }) })) as typeof fetch
    await act(async () => root.render(<ListeningTranscriptPane section={paired} />))
    await settle()
    assert.match(host.querySelector('.listening-transcript-evidence strong')?.textContent ?? '', /11.12/)

    const timedSection = { ...section, id: 'timed-transcript-part' }
    const timed = { ...transcript, sectionId: timedSection.id, status: 'audio-derived' as const,
      turns: [{ ...transcript.turns[0], startSeconds: 74, endSeconds: 86 }] }
    assert.equal(validListeningTranscript(timed, timedSection), true)
    assert.equal(validListeningTranscript({ ...timed, turns: [{ ...timed.turns[0], endSeconds: 70 }] }, timedSection), false)
    globalThis.fetch = (async () => ({ ok: true, json: async () => timed })) as typeof fetch
    let seek = -1
    await act(async () => root.render(<ListeningTranscriptPane section={timedSection} playbackSeconds={78} onSeek={time => { seek = time }} />))
    await settle()
    const cue = host.querySelector<HTMLButtonElement>('.listening-transcript-time')!
    assert.equal(cue.textContent, '01:14')
    assert.equal(cue.closest('section')?.getAttribute('data-playing'), 'true')
    await act(async () => cue.click())
    assert.equal(seek, 74)
  } finally {
    await act(async () => root.unmount())
    globalThis.fetch = originalFetch
    host.remove()
  }
  console.log('PASS: exact transcript quotes, speaker labels, audio identity, paired answer numbers and Hide answers removes the transcript')
}
