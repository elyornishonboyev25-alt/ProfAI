import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import { build } from 'esbuild'

const bundle = await build({
  stdin: { contents: 'export {mockListeningTests} from "./src/data/listeningPassages"; export {cambridgeIeltsPairs} from "./src/data/cambridgeIeltsTests"; export {validListeningTranscript} from "./src/utils/listeningTranscript"; export {hasIncompleteListeningRecording} from "./src/data/listeningContentIntegrity";', resolveDir: process.cwd() },
  bundle: true, write: false, platform: 'node', format: 'cjs', loader: { '.png': 'dataurl', '.jpg': 'dataurl' },
})
const module = { exports: {} }
new Function('module', 'exports', bundle.outputFiles[0].text)(module, module.exports)
const { mockListeningTests, cambridgeIeltsPairs, validListeningTranscript, hasIncompleteListeningRecording } = module.exports
const directory = 'public/transcripts/listening'
const listeningTests = [...cambridgeIeltsPairs.map(pair => pair.listening.paper), ...mockListeningTests]
const expected = new Map(listeningTests.flatMap(test => test.sections.map(section => [section.id,
  test.continuousAudioUrl ? { ...section, audioUrl: test.continuousAudioUrl } : section])))
const remoteAudio = new Map(JSON.parse(fs.readFileSync('scripts/fixtures/telegram-ielts-integrity.json', 'utf8'))
  .map(item => [item.audio.url, item.audio.sha256]))
const missing = []
let complete = 0
let timed = 0
let excerpts = 0
const localAudio = new Map()
const held = new Set(listeningTests.filter(test => hasIncompleteListeningRecording(test.id)).flatMap(test => test.sections.map(section => section.id)))
let verifiedHeld = 0
for (const [id, section] of expected) {
  const path = `${directory}/${id}.json`
  if (!fs.existsSync(path)) { if (!held.has(id)) missing.push(id); continue }
  const transcript = JSON.parse(fs.readFileSync(path, 'utf8'))
  assert.ok(validListeningTranscript(transcript, section), `${id}: invalid transcript, audio identity, speaker turn or answer quote`)
  const covered = new Set(transcript.turns.flatMap(turn => turn.evidence.flatMap(item => item.questionIds)))
  if (transcript.status === 'verified') for (const question of section.questions) {
    assert.ok(covered.has(question.id), `${id}: Q${question.number} has no checked answer evidence`)
  }
  if (transcript.status === 'audio-derived') {
    const wordCount = transcript.turns.map(turn => turn.text).join(' ').split(/\s+/).length
    if (transcript.coverage === 'excerpt') {
      assert.equal(id, 'lt22-part1', 'Only the documented truncated recording may publish an excerpt')
      assert.ok(wordCount > 40, `${id}: excerpt is unexpectedly short`)
      excerpts++
    } else {
      assert.ok(wordCount > 100, `${id}: expected a complete spoken passage`)
    }
    timed++
  }
  if (section.audioUrl?.startsWith('/')) {
    const audioPath = new URL(section.audioUrl, 'https://ivygoo.com').pathname
    if (!localAudio.has(audioPath)) {
      const bytes = fs.readFileSync(`public${audioPath}`)
      localAudio.set(audioPath, crypto.createHash('sha256').update(bytes).digest('hex'))
    }
    assert.equal(transcript.audioSha256, localAudio.get(audioPath), `${id}: transcript was checked against a different audio file`)
  } else {
    assert.equal(transcript.audioSha256, remoteAudio.get(section.audioUrl), `${id}: remote recording checksum does not match the source inventory`)
  }
  complete++
  if (held.has(id)) verifiedHeld++
}
for (const file of fs.existsSync(directory) ? fs.readdirSync(directory) : []) {
  assert.ok(file.endsWith('.json') && expected.has(file.slice(0, -5)), `Unexpected or retired transcript: ${file}`)
}
console.log(`Listening transcripts: ${complete - verifiedHeld}/${expected.size - held.size} active parts covered, ${timed} audio-derived with timestamps; ${excerpts} source excerpts, ${missing.length} pending. ${verifiedHeld}/${held.size} held parts have checked transcripts.`)
if (process.argv.includes('--require-all')) assert.equal(missing.length, 0, `Missing transcripts: ${missing.join(', ')}`)
