import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import assert from 'node:assert/strict'
import i18n from '../../src/i18n/index'
import SharedShadowing from '../../src/pages/SharedShadowing'
import ShadowingPlayer from '../../src/components/shadowing/ShadowingPlayer'
import { guidedShadowing } from '../../src/data/educationalMedia'
import { loadYouTubeApi } from '../../src/lib/youtube'
import { prepareShadowingLesson } from '../../backend/src/services/shadowingLesson'
import ShadowingLab from '../../src/pages/ShadowingLab'
import Podcast from '../../src/pages/Podcast'
import { apiClient } from '../../src/lib/apiClient'
import { SHADOWING_CATALOG, PODCAST_CATALOG, matchesMediaDuration } from '../../src/data/educationalMedia'

const container = document.getElementById('root')!
let root: ReturnType<typeof createRoot> | undefined
let currentTime = 0
let seeks: number[] = []
let playerOptions: any
let playerHost: HTMLElement | undefined
let rates: number[] = []
let volumes: number[] = []
let captionCalls: string[] = []
let muted = false
let fullscreenRequests = 0
const fakePlayer = {
  getCurrentTime: () => currentTime, getDuration: () => 307, getVideoLoadedFraction: () => 1,
  getVolume: () => 100, getPlayerState: () => 2, setPlaybackRate(value: number) { rates.push(value) }, setVolume(value: number) { volumes.push(value) },
  loadModule(name: string) { captionCalls.push(`load:${name}`) }, unloadModule(name: string) { captionCalls.push(`unload:${name}`) }, setOption() {}, mute() { muted = true }, unMute() { muted = false }, destroy() { playerHost?.remove() },
  seekTo(value: number) { currentTime = value; seeks.push(value) },
  playVideo() { playerOptions.events.onStateChange({ data: 1, target: fakePlayer }) },
  pauseVideo() { playerOptions.events.onStateChange({ data: 2, target: fakePlayer }) },
}
async function render(node: React.ReactNode, path = '/') {
  if (root) await act(async () => root!.unmount())
  root = createRoot(container)
  await act(async () => root!.render(<MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{node}</MemoryRouter>))
}
function button(label: string) { return [...document.querySelectorAll<HTMLButtonElement>('button')].find(item => item.textContent?.trim() === label) }
async function click(element: HTMLElement | undefined | null) { assert.ok(element); await act(async () => element.click()) }
async function select(element: HTMLSelectElement, value: string) { await act(async () => { element.value = value; element.dispatchEvent(new Event('change', { bubbles: true })) }) }
async function wait(ms: number) { await act(async () => { await new Promise(resolve => setTimeout(resolve, ms)) }) }

export async function run() {
  await i18n.changeLanguage('en')
  window.YT = { PlayerState: { PLAYING: 1, PAUSED: 2, ENDED: 0, BUFFERING: 3, CUED: 5 }, Player: class {
    constructor(element: any, options: any) { assert.ok(element.isConnected, 'YouTube target must remain attached after switching episodes'); const iframe = document.createElement('iframe'); element.replaceWith(iframe); playerHost = iframe; playerOptions = options; queueMicrotask(() => options.events.onReady({ target: fakePlayer })); return fakePlayer }
  } as any }
  const originalGet = apiClient.get
  apiClient.get = (async () => { throw new Error('Caption provider offline') }) as typeof apiClient.get
  try {
    await render(<ShadowingLab />)
    assert.equal(container.querySelectorAll('.lab-start, .lab-home .pod-episode-row').length, 12)
    assert.match(container.textContent!, /40 \/ 40 lessons/)
    assert.match(container.querySelector('.pod-feature')!.textContent!, /Morgan Freeman/)
    assert.doesNotMatch(container.textContent!, /Elon Musk|WatchMojo|Steve Jobs/)
    assert.equal(container.querySelectorAll('form').length, 0, 'No unreviewed-link submission')
    await click(button('Next'))
    assert.match(container.querySelector('.learning-pagination')!.textContent!, /Page 2 \/ 4/)
    await click(button('Topics'))
    await click(button('Actors'))
    assert.match(container.querySelector('.learning-pagination')!.textContent!, /Page 1 \/ 2/)
    assert.equal(container.querySelectorAll('.lab-start, .lab-home .pod-episode-row').length, Math.min(12, SHADOWING_CATALOG.filter(item => item.category === 'Actors').length))
    await click(button('A2'))
    assert.match(container.textContent!, /No matching lessons/)
    await click(button('Reset filters'))
    await click(container.querySelector<HTMLButtonElement>('.lab-start, .lab-home .pod-episode-row'))
    assert.match(container.textContent!, /Audio sections need timed English captions/)
    assert.equal(container.querySelector('button[aria-label="Play audio 1"]'), null, 'Never invent speech boundaries when captions are offline')
    assert.equal(button('Show all subtitles')!.disabled, true, 'Missing captions never produce an invented transcript')
    assert.ok(button('Retry captions'))
    assert.equal(button('I am ready — start practice')!.disabled, false, 'Caption download failures do not block full-video recording practice')
    assert.ok(SHADOWING_CATALOG.every(item => item.durationSec <= 120))

    // Cached phrase boundaries need not admit a complete 12–18s partition.
    const irregularCaptions = [0, 10, 20, 30].map((startSec, index) => ({
      id: `irregular:${index}`, orderIndex: index, startSec, endSec: startSec + 10,
      text: `Whole cached phrase ${index + 1}.`,
    }))
    const irregular = prepareShadowingLesson(irregularCaptions, 40)
    assert.equal(irregular.segments.length, 4, 'Keep complete ten-second sentences instead of cutting words')
    assert.deepEqual(irregular.segments.map(section => section.startSec), [0, 10, 20, 30])
    assert.ok(irregular.segments.every(section => !section.textTimingEstimated))
    assert.equal(irregular.segments.map(section => section.text).join(' '), irregularCaptions.map(cue => cue.text).join(' '))
    const rolling = prepareShadowingLesson([
      { startSec: 0, endSec: 14, text: 'First overlapping caption.' },
      { startSec: 10, endSec: 24, text: 'Second overlapping caption.' },
      { startSec: 24, endSec: 39, text: 'Next complete phrase.' },
    ], 39)
    assert.equal(rolling.segments.length, 3, 'Overlapping display times do not combine the whole video')
    assert.ok(rolling.segments.every(section => [0, 10, 24].includes(section.startSec)))
    assert.equal(rolling.segments.map(section => section.text).join(' '), 'First overlapping caption. Second overlapping caption. Next complete phrase.')
    const overlappingText = prepareShadowingLesson([
      { startSec: 0, endSec: 8, text: 'We can improve our English' },
      { startSec: 4, endSec: 12, text: 'our English every single day.' },
      { startSec: 12, endSec: 20, text: 'Yes yes, practice helps.' },
    ], 20)
    assert.equal(overlappingText.segments.map(section => section.text).join(' '), 'We can improve our English every single day. Yes yes, practice helps.', 'Rolling words are deduplicated without removing genuine repetitions')
    const repeatedDisplay = prepareShadowingLesson([{startSec:0,endSec:5,text:'A complete thought.'}, {startSec:3,endSec:9,text:'A complete thought.'}], 9)
    assert.equal(repeatedDisplay.durationSec, 9, 'A repeated caption display cannot truncate the lesson ending')
    assert.equal(repeatedDisplay.segments[0].text, 'A complete thought.')
    const duplicateStart = prepareShadowingLesson([{startSec:0,endSec:10,text:'Hello'}, {startSec:0,endSec:10,text:'Hello everyone.'}], 10)
    assert.equal(duplicateStart.captions[0].text, 'Hello everyone.')
    const safeSentences = prepareShadowingLesson([
      {startSec:0,endSec:7,text:'This is the start of a sentence'},
      {startSec:7,endSec:19,text:'and this is its complete ending.'},
      {startSec:19,endSec:30,text:'Here is another complete sentence.'},
    ], 30)
    assert.deepEqual(safeSentences.segments.map(section => section.endSec), [19,30], 'Prefer a complete sentence over a fixed fifteen-second cutoff')
    assert.equal(prepareShadowingLesson([], 40).segments.length, 0, 'Missing captions still never invent speech boundaries')
    await render(<ShadowingPlayer video={{ ...guidedShadowing(SHADOWING_CATALOG[0]), durationSec: 40, captions: irregularCaptions, segments: [] }} onBack={() => {}} />)
    assert.equal(container.querySelectorAll('button[aria-label^="Play audio "]').length, 4)
    assert.doesNotMatch(container.textContent!, /no safe 12–18 second boundaries|Choose another lesson/)
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Play audio 1"]'))
    assert.equal(currentTime, 0, 'Fallback sections use the original caption start')
    assert.ok(container.querySelector('button[aria-label="Pause audio 1"]'), 'Fallback section can play')

    assert.equal(container.querySelectorAll('[data-testid="shadowing-section"] img').length, 4, 'Every section has its own video preview')
    const sectionFrame = container.querySelector('[data-testid="shadowing-section-video"] iframe')
    assert.ok(sectionFrame, 'Section video is ready')
    assert.equal(container.querySelector('[data-testid="shadowing-section-video"]')!.getAttribute('data-section-index'), '0')
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Play video 2"]'))
    assert.equal(container.querySelector('[data-testid="shadowing-section-video"]')!.getAttribute('data-section-index'), '1', 'Video appears at the next selected card')
    assert.equal(container.querySelector('[data-testid="shadowing-section-video"] iframe'), sectionFrame, 'Keep iframe mounted when switching sections, including Safari')
    assert.equal(currentTime, irregular.segments[1].startSec, 'Section video seeks to its own start')
    const wholeTranscript = Array.from({ length: 180 }, (_, index) => `word${index}`).join(' ')
    for (let duration = 15; duration <= 120; duration++) {
      const lesson = prepareShadowingLesson([{ startSec: 0, endSec: duration, text: wholeTranscript }], duration)
      assert.equal(lesson.segments.length, 1, `Never split a coarse ${duration}s caption using invented word timing`)
      assert.equal(lesson.segments[0].startSec, 0)
      assert.equal(lesson.segments.at(-1)!.endSec, duration)
      assert.equal(lesson.segments.map(section => section.text).join(' '), wholeTranscript, 'No lost or duplicated subtitle words')
      lesson.segments.forEach((section, index) => { if (index) assert.equal(section.startSec, lesson.segments[index - 1].endSec) })
    }
    const rolling84 = Array.from({ length: 28 }, (_, index) => ({ startSec: index * 3, endSec: Math.min(84, index * 3 + 12), text: `Caption ${index}.` }))
    const lesson84 = prepareShadowingLesson(rolling84, 84)
    assert.equal(lesson84.segments.length, 6, 'Reported 84-second transcript becomes six bounded clips')
    assert.ok(lesson84.segments.every(section => section.endSec - section.startSec <= 24 && section.startSec % 3 === 0), 'All cuts stay on caption boundaries')
    assert.equal(lesson84.segments.map(section => section.text).join(' '), rolling84.map(cue => cue.text).join(' '))

    // Independent players let full video continue across every audio boundary.
    const originalPlayer = window.YT.Player
    const players: any[] = []
    window.YT.Player = class {
      constructor(element: HTMLElement, options: any) {
        const iframe = document.createElement('iframe')
        element.replaceWith(iframe)
        const state = { time: 0, seeks: [] as number[], pauses: 0, rate: 0 }
        const player = { ...fakePlayer,
          state, options,
          getCurrentTime: () => state.time,
          setPlaybackRate: (rate: number) => { state.rate = rate },
          seekTo: (time: number) => { state.time = time; state.seeks.push(time) },
          playVideo: () => options.events.onStateChange({ data: 1 }),
          pauseVideo: () => { state.pauses++; options.events.onStateChange({ data: 2 }) },
          destroy: () => iframe.remove(),
        }
        players.push(player)
        queueMicrotask(() => options.events.onReady({ target: player }))
        return player
      }
    } as any
    const captions = Array.from({ length: 45 }, (_, index) => ({ id: `cue:${index}`, orderIndex: index, startSec: index * 3, endSec: (index + 1) * 3, text: `Complete sentence ${index + 1}.` }))
    const prepared = prepareShadowingLesson(captions, 135)
    assert.equal(prepared.durationSec, 120)
    const legacyWithEmptyCaptions = { ...guidedShadowing(SHADOWING_CATALOG[0]), durationSec: 135, captions: [], segments: captions }
    await render(<ShadowingPlayer video={legacyWithEmptyCaptions} onBack={() => {}} />)
    assert.equal(container.querySelectorAll('[data-testid="shadowing-section"]').length, 8, 'An empty captions array does not hide usable saved segments')
    players.length = 0
    assert.equal(prepared.captions.length, 40)
    assert.equal(prepared.segments.length, 8)
    assert.ok(prepared.segments.every(section => section.endSec - section.startSec >= 12 && section.endSec - section.startSec <= 18))
    assert.equal(prepared.segments.map(section => section.text).join(' '), captions.slice(0, 40).map(cue => cue.text).join(' '), 'No words lost or duplicated at joins')
    const longCue = { startSec: 0, endSec: 22, text: 'One long cue without safe word boundaries.' }
    assert.deepEqual(prepareShadowingLesson([longCue], 22).segments.map(({ startSec, endSec }) => [startSec, endSec]), [[0, 22]], 'Keep a coarse cue intact when it has no word timestamps')
    await render(<ShadowingPlayer video={{ ...guidedShadowing(SHADOWING_CATALOG[0]), durationSec: 135, segments: captions }} onBack={() => {}} />)
    const [full, sectionPlayer] = players
    assert.equal(full.state.rate, 1)
    assert.equal(sectionPlayer.state.rate, 1)
    assert.equal(container.querySelector('#shadowing-full-transcript'), null, 'Full subtitles start collapsed')
    await click(button('Show all subtitles'))
    assert.equal(button('Hide all subtitles')!.getAttribute('aria-expanded'), 'true')
    const transcript = container.querySelector('#shadowing-full-transcript')!
    assert.equal(transcript.querySelectorAll('p').length, prepared.captions.length, 'Show every caption in the playable lesson')
    assert.deepEqual([...transcript.querySelectorAll('p > span:last-child')].map(node => node.textContent), prepared.captions.map(cue => cue.text))
    assert.equal(full.state.seeks.length, 0, 'Opening all subtitles does not restart playback')
    await click(button('Hide all subtitles'))
    assert.equal(container.querySelector('#shadowing-full-transcript'), null)

    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Play video"]'))
    const fullPauses = full.state.pauses
    full.state.time = 16
    await wait(180)
    assert.equal(full.state.pauses, fullPauses, 'Full video never stops at audio-section boundaries')
    assert.match(container.textContent!, /Complete sentence 6/)
    await wait(1550)
    assert.equal(container.querySelector('button[aria-label="Pause video"]')!.getAttribute('data-controls-visible'), 'false', 'Center pause control auto-hides during playback')
    await click(container.querySelector<HTMLElement>('[data-testid="shadowing-stage"]'))
    assert.equal(container.querySelector('button[aria-label="Pause video"]')!.getAttribute('data-controls-visible'), 'true', 'Tap reveals controls without pausing')
    await click(container.querySelector<HTMLElement>('[data-testid="shadowing-stage"]'))
    assert.equal(container.querySelector('button[aria-label="Pause video"]')!.getAttribute('data-controls-visible'), 'false', 'Another tap dismisses the pause icon')
    await click(container.querySelector<HTMLElement>('[data-testid="shadowing-stage"]'))
    assert.equal(full.state.pauses, fullPauses, 'Clicking video outside central control does not pause')
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Pause video"]'))
    assert.equal(full.state.pauses, fullPauses + 1)
    assert.ok(container.querySelector('[data-testid="shadowing-stage"] iframe'), 'Paused frame stays visible without an opaque cover')
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Play video"]'))
    assert.equal(full.state.time, 16, 'Pause/resume preserves full-video position')
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Play audio 1"]'))
    await wait(100)
    sectionPlayer.state.time = 5
    await wait(100)
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Pause audio 1"]'))
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Play audio 1"]'))
    assert.equal(sectionPlayer.state.time, 5, 'Resume preserves the paused phrase position')
    assert.deepEqual(sectionPlayer.state.seeks, [0], 'Pause/resume does not seek back to the start')
    sectionPlayer.state.time = 15.01
    await wait(180)
    assert.deepEqual(sectionPlayer.state.seeks, [0], 'Section plays once without automatic repeats or auto-next')
    assert.ok(container.querySelector('[aria-label="Completed"]'))
    assert.equal(full.state.time, 16, 'Audio player never seeks the full video')
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Play audio 2"]'))
    sectionPlayer.state.time = 70
    const audioPauses = sectionPlayer.state.pauses
    await wait(2200)
    assert.equal(sectionPlayer.state.pauses, audioPauses, 'Stale buffered time does not finish a newly selected section')
    sectionPlayer.state.time = 15.2
    await wait(100)
    sectionPlayer.state.time = 30.01
    await wait(180)
    assert.equal(sectionPlayer.state.pauses, audioPauses + 1)
    await click(button('Replay section'))
    assert.equal(sectionPlayer.state.seeks.at(-1), 15, 'Replay starts from the selected phrase boundary')
    await click(button('Next section'))
    assert.equal(sectionPlayer.state.seeks.at(-1), 30, 'Next phrase is an explicit learner action')
    assert.ok(JSON.parse(localStorage.getItem(`profai-shadowing:${SHADOWING_CATALOG[0].youtubeId}`)!).completed.includes(0), 'Completed phrases persist locally')
    await click(button('I am ready — start practice'))
    assert.ok(container.querySelector('.lab-count'))
    await click(button('Cancel'))
    assert.equal(container.querySelector('.lab-count'), null)
    await click(button('I am ready — start practice'))
    await wait(3200)
    assert.match(container.textContent!, /Full video practice/)
    assert.equal(full.state.seeks.at(-1), 0)
    full.state.time = 0.2
    await wait(100)
    // Upload happens only after an explicit share click; local playback remains local.
    const originalPost = apiClient.post
    const previousRecorder = (globalThis as any).MediaRecorder
    const previousDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices')
    const previousClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    const uploads: any[] = []
    let copied = ''
    let stoppedTracks = 0
    let failUpload = false
    const recordedBytes = new Uint8Array([0x1a,0x45,0xdf,0xa3, ...Array(40).fill(1)])
    class FakeRecorder {
      static isTypeSupported(type: string) { return type.startsWith('audio/webm') }
      state = 'inactive'; mimeType = 'audio/webm'; ondataavailable: any; onstop: any
      start() { this.state = 'recording' }
      stop() { this.state = 'inactive'; this.ondataavailable?.({data:new Blob([recordedBytes], {type:this.mimeType})}); this.onstop?.() }
    }
    Object.defineProperty(globalThis, 'MediaRecorder', {value:FakeRecorder, configurable:true, writable:true})
    Object.defineProperty(navigator, 'mediaDevices', {value:{getUserMedia:async()=>({getTracks:()=>[{stop:()=>{stoppedTracks++}}]})}, configurable:true})
    Object.defineProperty(navigator, 'clipboard', {value:{writeText:async(value:string)=>{copied=value}}, configurable:true})
    apiClient.post = (async (path: string, body: any) => {
      assert.equal(path, '/shadowing-recordings')
      uploads.push(body)
      if (failUpload) throw new Error('Network offline')
      return {path:'/shared/shadowing/c000000000000000000000000'}
    }) as typeof apiClient.post
    try {
      await click(button('Record yourself'))
      assert.ok(container.querySelector('.lab-count'))
      await wait(3200)
      await click(button('Stop recording'))
      assert.ok(stoppedTracks > 0, 'Microphone closes after stopping')
      assert.equal(uploads.length, 0)
      assert.ok(button('Share recording'))
      await click(button('Share recording'))
      assert.equal(uploads.length, 1)
      assert.equal(uploads[0].mimeType, 'audio/webm')
      assert.equal(uploads[0].audioBase64, btoa(String.fromCharCode(...recordedBytes)))
      assert.ok(uploads[0].durationSec > 0 && uploads[0].durationSec <= 120)
      assert.match(copied, /localhost:5199\/shared\/shadowing\/c/)
      assert.match(container.textContent!, /Link copied/)
      await click(button('Share recording'))
      assert.equal(uploads.length, 1, 'Re-sharing an unchanged recording reuses its link')
      const firstKey = uploads[0].recordingKey
      await click(button('Record yourself'))
      assert.ok(container.querySelector('.lab-count'))
      await wait(3200)
      await click(button('Stop recording'))
      failUpload = true
      await click(button('Share recording'))
      assert.match(container.textContent!, /Could not share the recording/)
      assert.notEqual(uploads[1].recordingKey, firstKey, 'A new take never shares the old audio')
      failUpload = false
      await click(button('Share recording'))
      assert.equal(uploads[2].recordingKey, uploads[1].recordingKey, 'Retry preserves upload idempotency')
    } finally {
      apiClient.post = originalPost
      if (previousRecorder === undefined) delete (globalThis as any).MediaRecorder
      else (globalThis as any).MediaRecorder = previousRecorder
      if (previousDevices) Object.defineProperty(navigator,'mediaDevices',previousDevices)
      else delete (navigator as any).mediaDevices
      if (previousClipboard) Object.defineProperty(navigator,'clipboard',previousClipboard)
      else delete (navigator as any).clipboard
    }
    full.state.time = 0.2
    await wait(100)
    full.state.time = 120.1
    const endPauses = full.state.pauses
    await wait(180)
    assert.equal(full.state.pauses, endPauses + 1, 'Full practice stops at the two-minute clip boundary')
    await act(async () => full.options.events.onError({ data: 150 }))
    assert.match(container.querySelector('[role="alert"]')!.textContent!, /Playback could not load/)
    assert.ok(button('Retry player'))
    await render(<ShadowingPlayer video={{ ...guidedShadowing(SHADOWING_CATALOG[0]), durationSec: 135, segments: captions }} onBack={() => {}} />)
    assert.ok(container.querySelector('[aria-label="Completed"]'), 'Completed practice survives a lesson reload')
    window.YT.Player = originalPlayer
    const savedYouTube = window.YT
    window.YT = undefined
    const failedLoad = loadYouTubeApi()
    const rejection = assert.rejects(failedLoad, /could not load/)
    document.getElementById('youtube-iframe-api')!.dispatchEvent(new Event('error'))
    await rejection
    assert.equal(document.getElementById('youtube-iframe-api'), null)
    const retryLoad = loadYouTubeApi()
    assert.ok(document.getElementById('youtube-iframe-api'), 'Failed API script can be retried')
    window.YT = savedYouTube
    window.onYouTubeIframeAPIReady!()
    await retryLoad

    let publicRequest = false
    apiClient.get = (async (path: string, options: any) => {
      assert.equal(path, '/shadowing-recordings/c000000000000000000000000')
      publicRequest = options.auth === false
      return {recording:{id:'c000000000000000000000000',title:'Morgan Freeman — shadowing',youtubeId:SHADOWING_CATALOG[0].youtubeId,durationSec:30,createdAt:new Date().toISOString()}}
    }) as typeof apiClient.get
    await render(<Routes><Route path="/shared/shadowing/:shareId" element={<SharedShadowing />} /></Routes>, '/shared/shadowing/c000000000000000000000000')
    assert.equal(publicRequest, true)
    assert.ok(container.querySelector('audio[controls]'))
    assert.match(container.querySelector('audio')!.getAttribute('src')!, /shadowing-recordings\/c.*\/audio/)
    assert.doesNotMatch(container.textContent!, /Dashboard|Login|IELTS|SAT/)
    let recordingPauses = 0
    container.querySelector('audio')!.pause = () => { recordingPauses++ }
    await click(button('Watch original video'))
    assert.equal(recordingPauses, 1, 'Original video pauses the shared voice recording')
    assert.match(container.querySelector('iframe')!.getAttribute('src')!, /end=120/)
    await act(async () => container.querySelector('audio')!.dispatchEvent(new Event('play')))
    assert.equal(container.querySelector('iframe'), null, 'Listening to the voice recording stops the original video')
    await click(button('Watch original video'))
    await click(button('Hide original video'))
    assert.equal(container.querySelector('iframe'), null)
    apiClient.get = (async () => { throw new Error('No recording') }) as typeof apiClient.get
    await render(<Routes><Route path="/shared/shadowing/:shareId" element={<SharedShadowing />} /></Routes>, '/shared/shadowing/missing')
    assert.match(container.querySelector('[role="alert"]')!.textContent!, /recording is unavailable/)

    localStorage.setItem(`smarttest-podcast:curated-${PODCAST_CATALOG[0].youtubeId}`, JSON.stringify({ position: 42, bookmarks: [12] }))
    await render(<Podcast />)
    assert.equal(seeks.at(-1), 42, 'Saved progress survives initial mount')
    assert.deepEqual(JSON.parse(localStorage.getItem(`smarttest-podcast:curated-${PODCAST_CATALOG[0].youtubeId}`)!).bookmarks, [12])
    await render(<ShadowingLab />)
    localStorage.removeItem(`smarttest-podcast:curated-${PODCAST_CATALOG[0].youtubeId}`)
    await render(<Podcast />)
    assert.equal(container.querySelectorAll('.pod-episode-row').length, 12)
    assert.match(container.textContent!, /900 episodes/)
    for (const [label, count] of [['Speaking · Conversations',351],['Listening',549],['15–40 min',388]] as const) {
      await click(button(label))
      assert.match(container.querySelector('.podcast-library-heading')!.textContent!, new RegExp(count + ' episodes'))
    }
    await click(button('All episodes'))
    assert.match(container.textContent!, /900 episodes/)
    await click(button('Admissions'))
    assert.equal(container.querySelectorAll('.pod-episode-row').length, 12)
    assert.match(container.querySelector('.learning-pagination')!.textContent!, /Page 1 \/ 2/)
    await click(button('Next'))
    assert.equal(container.querySelectorAll('.pod-episode-row').length, 3)
    await select(container.querySelector('select[aria-label="Level"]')!, 'A2')
    assert.match(container.textContent!, /No matching episodes/)
    await click(button('All topics'))
    assert.equal(container.querySelectorAll('.pod-episode-row').length, 12, 'Changing filters resets pagination')
    assert.match(container.textContent!, /Talking about school/)
    // Duration boundaries, combined filters, pagination reset and empty states.
    assert.equal(matchesMediaDuration(59, '1-10'), false)
    assert.equal(matchesMediaDuration(60, '1-10'), true)
    assert.equal(matchesMediaDuration(600, '1-10'), true)
    assert.equal(matchesMediaDuration(600, '10-30'), false)
    assert.equal(matchesMediaDuration(601, '10-30'), true)
    assert.equal(matchesMediaDuration(1800, '10-30'), true)
    assert.equal(matchesMediaDuration(1801, '30-60'), true)
    assert.equal(matchesMediaDuration(3600, '60+'), false)
    assert.equal(matchesMediaDuration(3601, '60+'), true)
    await click(button('Reset filters'))
    await click(button('Next'))
    await click(button('Previous'))
    assert.match(container.querySelector('.learning-pagination')!.textContent!, /Page 1/)
    await click(button('Next'))
    await select(container.querySelector<HTMLSelectElement>('select[aria-label="Duration"]')!, '10-30')
    assert.match(container.querySelector('.learning-pagination')!.textContent!, /Page 1/)
    let matching = PODCAST_CATALOG.filter(item => matchesMediaDuration(item.durationSec, '10-30'))
    assert.ok(matching.length >= 73)
    assert.match(container.querySelector('.podcast-library-heading')!.textContent!, new RegExp(`${matching.length} episodes`))
    assert.deepEqual([...container.querySelectorAll('.podcast-episode-title')].map(item => item.textContent), matching.slice(0, 12).map(item => item.title.replace(/ Real Easy English$/, '')))
    await select(container.querySelector('select[aria-label="Level"]')!, 'A2')
    assert.match(container.textContent!, /No matching episodes/)
    await click(button('Reset filters'))
    assert.equal(container.querySelector<HTMLSelectElement>('select[aria-label="Duration"]')!.value, 'All')
    await click(button('Podcast sources'))
    assert.equal(container.querySelectorAll('.podcast-sources a').length, new Set(PODCAST_CATALOG.map(item => item.source)).size)
    await click(button('Podcast sources'))
    assert.equal(container.querySelector('.podcast-sources'), null)

    // Every player tool and the saved state that survives episode changes.
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Play"]'))
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Pause"]'))
    currentTime = 30
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Back 10 seconds"]'))
    assert.equal(seeks.at(-1), 20)
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Forward 10 seconds"]'))
    assert.equal(seeks.at(-1), 30)
    currentTime = 304
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Forward 10 seconds"]'))
    assert.equal(seeks.at(-1), 307, 'Forward seek is clamped to episode duration')
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Mute"]'))
    assert.equal(muted, true)
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Unmute"]'))
    assert.equal(muted, false)
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Playback speed"]'))
    await click(button('1.5×'))
    assert.equal(rates.at(-1), 1.5)
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Captions"]'))
    assert.ok(captionCalls.includes('unload:captions'))
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Captions"]'))
    assert.ok(captionCalls.includes('load:captions'))
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Settings"]'))
    await click(button('Large'))
    assert.equal(JSON.parse(localStorage.getItem('smarttest-podcast-prefs')!).captionSize, 2)
    await click(button('Loop whole video'))
    await act(async () => playerOptions.events.onStateChange({ data: 0, target: fakePlayer }))
    assert.equal(seeks.at(-1), 0, 'Whole-video looping restarts playback')
    await click(button('Loop whole video'))
    await act(async () => window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'a', bubbles: true })))
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Forward 10 seconds"]'))
    await act(async () => window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'b', bubbles: true })))
    assert.match(document.body.textContent!, /A 0:00/)
    assert.match(document.body.textContent!, /B 0:10/)
    currentTime = 11
    await wait(510)
    assert.equal(seeks.at(-1), 0, 'A–B looping seeks to its start')
    await click(button('Clear'))
    await click(button('5m'))
    assert.match(container.textContent!, /Sleep in 5 min/)
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Settings"]'))
    await click(button('Off'))
    assert.match(container.textContent!, /Sleep timer off/)
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Settings"]'))
    await click(button('Keyboard shortcuts'))
    assert.match(container.textContent!, /Space \/ K/)
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Close"]'))
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Mini player"]'))
    assert.ok(container.querySelector('.podcast-shell.is-mini'))
    await click(button('Return player here'))
    assert.equal(container.querySelector('.podcast-shell.is-mini'), null)
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Theater mode"]'))
    assert.equal(JSON.parse(localStorage.getItem('smarttest-podcast-prefs')!).theater, true)
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Theater mode"]'))
    container.querySelector<HTMLElement>('.podcast-shell')!.requestFullscreen = async () => { fullscreenRequests++ }
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Fullscreen"]'))
    assert.equal(fullscreenRequests, 1)
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Forward 10 seconds"]'))
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Add bookmark"]'))
    const firstId = PODCAST_CATALOG[0].youtubeId
    const firstKey = `smarttest-podcast:curated-${firstId}`
    const savedFirst = JSON.parse(localStorage.getItem(firstKey)!)
    assert.equal(savedFirst.bookmarks.length, 1)
    const nextKey = `smarttest-podcast:curated-${PODCAST_CATALOG[1].youtubeId}`
    localStorage.setItem(nextKey, JSON.stringify({ position: 55, bookmarks: [15, 55] }))
    await click(container.querySelectorAll<HTMLButtonElement>('.pod-episode-row')[0])
    assert.equal(playerOptions.videoId, PODCAST_CATALOG[1].youtubeId)
    assert.equal(rates.at(-1), 1.5, 'Current speed survives episode changes')
    assert.equal(seeks.at(-1), 55, 'Switching resumes the second episode')
    assert.deepEqual(JSON.parse(localStorage.getItem(firstKey)!).bookmarks, savedFirst.bookmarks)
    assert.deepEqual(JSON.parse(localStorage.getItem(nextKey)!).bookmarks, [15, 55], 'Previous bookmarks never overwrite new episode progress')
    await click(button('Transcript, bookmarks & practice tools'))
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Remove bookmark"]'))
    assert.deepEqual(JSON.parse(localStorage.getItem(nextKey)!).bookmarks, [55])
    await act(async () => playerOptions.events.onError({ data: 150, target: fakePlayer }))
    assert.ok(container.querySelector('[role="alert"] a'))
    assert.doesNotMatch(container.textContent!, /Loading player/)
    const intended = PODCAST_CATALOG.find(item => item.category === 'Admissions')!
    await render(<Podcast />, `/?video=${intended.youtubeId}`)
    assert.equal(playerOptions.videoId, intended.youtubeId, 'Study-plan links open the intended approved episode')
    await act(async () => playerOptions.events.onStateChange({ data: 0, target: fakePlayer }))
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Replay"]'))
    assert.equal(seeks.at(-1), 0)
    assert.ok(container.querySelector('button[aria-label="Pause"]'))
    const keyboardSelect = container.querySelector<HTMLSelectElement>('select[aria-label="Duration"]')!
    const seekCount = seeks.length
    await act(async () => keyboardSelect.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })))
    assert.equal(seeks.length, seekCount, 'Selecting filters does not trigger playback shortcuts')
    await act(async () => { await i18n.changeLanguage('uz') })
    await render(<Podcast />)
    assert.ok(container.querySelector('select[aria-label="Davomiylik"]'))
    assert.match(container.textContent!, /1–10 daqiqa/)
    await render(<ShadowingLab />)
    assert.match(container.textContent!, /talaffuz va nutq ritmini/)
    console.log('PASS: 40/900-item libraries, duration boundaries and combinations, player controls, episode replacement, preference/bookmark isolation, pagination/filter reset, legacy exclusion, independent shadowing playback, one-pass audio, caption boundaries, two-minute clips, playback errors, public recording sharing, disappearing controls, planned links and Uzbek UI')
  } finally {
    apiClient.get = originalGet
    if (root) await act(async () => root!.unmount())
    await i18n.changeLanguage('en')
  }
}
