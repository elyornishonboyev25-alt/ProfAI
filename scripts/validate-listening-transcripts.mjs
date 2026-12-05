import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import { build } from 'esbuild'

const bundle = await build({
  stdin: { contents: 'export {mockListeningTests} from "./src/data/listeningPassages"; export {validListeningTranscript} from "./src/utils/listeningTranscript"; export {hasIncompleteListeningRecording} from "./src/data/listeningContentIntegrity";', resolveDir: process.cwd() },
  bundle: true, write: false, platform: 'node', format: 'cjs', loader: { '.png': 'dataurl', '.jpg': 'dataurl' },
})
const module = { exports: {} }
new Function('module', 'exports', bundle.outputFiles[0].text)(module, module.exports)
const { mockListeningTests, validListeningTranscript, hasIncompleteListeningRecording } = module.exports
const directory = 'public/transcripts/listening'
const expected = new Map(mockListeningTests.flatMap(test => test.sections.map(section => [section.id,
  test.continuousAudioUrl ? { ...section, audioUrl: test.continuousAudioUrl } : section])))
const remoteAudio = new Map(JSON.parse(fs.readFileSync('scripts/fixtures/telegram-ielts-integrity.json', 'utf8'))
  .map(item => [item.audio.url, item.audio.sha256]))
const missing = []
let verified = 0
const held = new Set(mockListeningTests.filter(test => hasIncompleteListeningRecording(test.id)).flatMap(test => test.sections.map(section => section.id)))
let verifiedHeld = 0
for (const [id, section] of expected) {
  const path = `${directory}/${id}.json`
  if (!fs.existsSync(path)) { if (!held.has(id)) missing.push(id); continue }
  const transcript = JSON.parse(fs.readFileSync(path, 'utf8'))
  assert.ok(validListeningTranscript(transcript, section), `${id}: invalid transcript, audio identity, speaker turn or answer quote`)
  const covered = new Set(transcript.turns.flatMap(turn => turn.evidence.flatMap(item => item.questionIds)))
  for (const question of section.questions) assert.ok(covered.has(question.id), `${id}: Q${question.number} has no checked answer evidence`)
  if (section.audioUrl?.startsWith('/')) {
    const bytes = fs.readFileSync(`public${section.audioUrl}`)
    assert.equal(transcript.audioSha256, crypto.createHash('sha256').update(bytes).digest('hex'), `${id}: transcript was checked against a different audio file`)
  } else {
    assert.equal(transcript.audioSha256, remoteAudio.get(section.audioUrl), `${id}: remote recording checksum does not match the source inventory`)
  }
  verified++
  if (held.has(id)) verifiedHeld++
}
for (const file of fs.existsSync(directory) ? fs.readdirSync(directory) : []) {
  assert.ok(file.endsWith('.json') && expected.has(file.slice(0, -5)), `Unexpected or retired transcript: ${file}`)
}
console.log(`Listening transcripts: ${verified - verifiedHeld}/${expected.size - held.size} active parts complete; ${missing.length} active parts pending. ${verifiedHeld}/${held.size} held parts have checked transcripts.`)
if (process.argv.includes('--require-all')) assert.equal(missing.length, 0, `Missing transcripts: ${missing.join(', ')}`)
