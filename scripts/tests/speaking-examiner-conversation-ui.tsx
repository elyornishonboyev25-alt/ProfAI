import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import ExaminerSession from '@/components/speaking/ExaminerSession'
import { ExaminerPlayback } from '@/lib/examinerPlayback'
import { appropriateExaminerTurn, examinerFallbackQuestion, examinerQuestionDelivery, examinerQuestionWasAsked } from '@/lib/examinerConversation'
import { getExaminerReply, type ExaminerTurn } from '@/services/speakingAI'
import { apiClient } from '@/lib/apiClient'
import i18n from '@/i18n'

export async function run() {
  await i18n.changeLanguage('en')
  localStorage.clear()
  for (const printed of ['Do you like reading? [Why/Why not?]', 'Do you like reading? (Why or why not?)', 'Do you like reading? Why and why not?']) assert.equal(examinerQuestionDelivery(printed), 'Do you like reading?')
  assert.equal(examinerQuestionDelivery('Why do people read books?'), 'Why do people read books?', 'A meaningful reason question is preserved')
  assert.equal(examinerQuestionDelivery('Where do you work? [Why?]'), 'Where do you work?')
  const history: ExaminerTurn[] = [{ role: 'examiner', text: 'Do you enjoy your work?' }, { role: 'candidate', text: 'I enjoy my work because I can help people.' }]
  assert.ok(examinerQuestionWasAsked('Do you like your work?', history))
  assert.equal(appropriateExaminerTurn('What do you do? Why do you like it?', history, 'follow_up'), false)
  assert.equal(appropriateExaminerTurn('Excellent answer! What do you do next?', history, 'follow_up'), false)
  const oldPost = apiClient.post
  let reply = 'Which part of your work is most satisfying? Why or why not?'
  let providerFails = false
  let prompt = ''
  apiClient.post = (async (_path: string, body: { systemPrompt?: string }) => {
    prompt = body.systemPrompt ?? ''
    if (providerFails) throw new Error('Provider unavailable')
    return { text: JSON.stringify({ reply }) }
  }) as typeof apiClient.post
  const oldDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices')
  const oldRecorder = globalThis.MediaRecorder
  const oldAsk = ExaminerPlayback.prototype.ask
  let root: ReturnType<typeof createRoot> | undefined
  try {
    assert.equal(await getExaminerReply({ part: 1, history, directive: 'follow_up' }), 'Which part of your work is most satisfying?')
    assert.match(prompt, /ONE clear question/)
    assert.match(prompt, /candidate has not already explained/)
    reply = 'Do you enjoy your work?'
    assert.notEqual(await getExaminerReply({ part: 1, history, directive: 'follow_up' }), reply, 'Repeated questions are rejected')
    providerFails = true
    const followup = await getExaminerReply({ part: 1, history, directive: 'follow_up' })
    assert.match(followup, /work/i, 'Fallback stays on the candidate’s actual topic')
    const turns = [...history]
    const unique = new Set<string>()
    for (let n = 0; n < 20; n++) {
      const question = examinerFallbackQuestion(1, turns)
      if (!question) break
      assert.equal(unique.has(question), false)
      assert.equal(appropriateExaminerTurn(question, turns, 'follow_up'), true)
      unique.add(question)
      turns.push({ role: 'examiner', text: question }, history[1])
    }
    assert.ok(unique.size >= 6)
    assert.equal(examinerFallbackQuestion(1, turns), '', 'Exhausted follow-ups advance instead of repeating a question')
    const discussion = examinerFallbackQuestion(3, history)
    assert.match(discussion, /people|work|employers/i)
    assert.doesNotMatch(discussion, /your working day/i, 'Part 3 stays a broader discussion')

    let recordings = 0
    class Recorder {
      static isTypeSupported() { return false }
      state = 'inactive'; mimeType = 'audio/webm'; ondataavailable: unknown; onerror: unknown; onstop?: () => void
      start() { this.state = 'recording'; recordings++ }
      stop() { this.state = 'inactive'; this.onstop?.() }
      requestData() {}
    }
    globalThis.MediaRecorder = Recorder as unknown as typeof MediaRecorder
    const track = { readyState: 'live', onended: null, stop() { this.readyState = 'ended' } }
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => ({ active: true, getTracks: () => [track], getAudioTracks: () => [track] }) } })
    let automatic = false
    const spoken: string[] = []
    const ends: Array<() => void> = []
    ExaminerPlayback.prototype.ask = ((_text: string, _voice: unknown, _gender: unknown, callbacks: { loading: (value: boolean) => void; started: (source: 'neural') => void; ended: () => void }) => {
      spoken.push(_text); callbacks.loading(false); callbacks.started('neural')
      if (automatic) queueMicrotask(callbacks.ended)
      else ends.push(callbacks.ended)
    }) as typeof oldAsk
    const element = document.getElementById('root')!
    const mount = async () => {
      root = createRoot(element)
      await act(async () => root!.render(<MemoryRouter><ExaminerSession config={{ mode: 'full_mock', mockSeed: { sourceQuestionsOnly: true, part1: ['Do you like reading? [Why/Why not?]'], part2: { title: 'Describe a book', bullets: [], followUp: '' }, part3: ['How can libraries help communities?'] } }} modeLabel="Examiner delivery QA" sessionId="delivery-qa" autoStart onSaved={() => {}} onExit={() => {}} /></MemoryRouter>))
      await act(async () => element.querySelector<HTMLButtonElement>('.ielts-ready__start')!.click())
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)) })
    }
    await mount()
    await act(async () => ends.shift()!())
    await act(async () => ends.shift()!())
    assert.equal(spoken.at(-1), 'Do you like reading?')
    await act(async () => root!.unmount())
    automatic = true
    track.readyState = 'live'
    await mount()
    assert.equal(recordings, 1, 'Reload of a cleaned source question starts the answer instead of looping the examiner prompt')
    assert.equal(spoken.filter(text => text === 'Do you like reading?').length, 2, 'Only the initial delivery and one restored delivery are played')
    assert.doesNotMatch(element.textContent ?? '', /Why\/Why not/)
    console.log('PASS: natural one-question turns, source prompt delivery, provider validation, relevant non-repeating fallback, Part 3 discussion and examiner-playback reload recovery')
  } finally {
    if (root) await act(async () => root!.unmount())
    apiClient.post = oldPost
    globalThis.MediaRecorder = oldRecorder
    ExaminerPlayback.prototype.ask = oldAsk
    if (oldDevices) Object.defineProperty(navigator, 'mediaDevices', oldDevices)
    else Reflect.deleteProperty(navigator, 'mediaDevices')
    localStorage.clear()
  }
}
