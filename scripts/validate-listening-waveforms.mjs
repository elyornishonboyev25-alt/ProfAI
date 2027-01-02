import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { readFile, mkdtemp, unlink, rmdir } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'

const directory = await mkdtemp(join(tmpdir(), 'ivygoo-waveform-check-'))
const bundle = join(directory, 'waveform.cjs')
try {
  await build({ entryPoints: ['src/utils/listeningWaveform.ts'], outfile: bundle, bundle: true, platform: 'node', format: 'cjs' })
  const { listeningWaveformUrl } = createRequire(import.meta.url)(bundle)
  const tracked = execFileSync('git', ['ls-tree', '-r', '--name-only', 'HEAD', 'public/audio/cambridge-ielts', 'public/audio/ielts-listening', 'public/audio/academic-practice'], { encoding: 'utf8' }).trim().split('\n').filter(path => /\.(mp3|m4a)$/.test(path))
  const telegram = JSON.parse(await readFile('src/data/telegramIeltsPapers.json', 'utf8'))
  const sources = [...tracked.map(path => '/' + path.replace(/^public\//, '')), ...telegram.listening.map(test => test.continuousAudioUrl).filter(url => url?.startsWith('https://audio.jukehost.co.uk/'))]
  for (const source of sources) {
    const url = listeningWaveformUrl(source)
    assert.ok(url, source)
    const data = JSON.parse(await readFile(resolve('public', '.' + url), 'utf8'))
    assert.equal(data.version, 1)
    assert.equal(data.source, source)
    assert.match(data.sha256, /^[a-f\d]{64}$/)
    assert.ok(data.duration > 5 && data.duration < 7200, source)
    assert.equal(data.peaks.length, 1536, source)
    assert.ok(data.peaks.every(value => Number.isInteger(value) && value >= 0 && value <= 255), source)
    assert.ok(new Set(data.peaks).size > 12, `${source}: waveform must represent real audio dynamics`)
  }
  const cambridge = JSON.parse(await readFile('src/data/cambridgeIeltsPapers.json', 'utf8'))
  for (const pair of cambridge) for (const section of pair.listening.paper.sections) {
    const source = section.audioUrl
    const asset = new URL(listeningWaveformUrl(source), 'https://ivygoo.com')
    const data = JSON.parse(await readFile(resolve('public', '.' + asset.pathname), 'utf8'))
    const version = new URL(source, 'https://ivygoo.com').searchParams.get('v')
    if (version) assert.ok(data.sha256.startsWith(version), `${section.id}: source version must match the waveform`)
  }
  console.log(`PASS: ${sources.length} authentic waveforms, all Cambridge source versions, 1536 amplitude samples per recording`)
} finally {
  await unlink(bundle).catch(() => {})
  await rmdir(directory)
}
