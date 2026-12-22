import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/listening_download_test'
process.env.ACCESS_TOKEN_SECRET = 'listening-download-test-access-secret-at-least-24'
process.env.REFRESH_TOKEN_SECRET = 'listening-download-test-refresh-secret-at-least-24'
const { default: express } = await import('express')
const { default: routes } = await import('../dist/routes/listeningDownloads.routes.js')
const { prisma } = await import('../dist/lib/prisma.js')
const { extractListeningMp3 } = await import('../dist/services/listeningAudioExport.js')
const { listeningDownloadCatalog } = await import('../dist/services/listeningDownloads.service.js')
const { fixtureAccessToken, installSessionFixtures } = await import('./helpers/authSessions.mjs')

function mp3(count = 100) {
  return Buffer.concat(Array.from({ length: count }, (_, index) => {
    const frame = Buffer.alloc(417, index)
    frame.set([0xff, 0xfb, 0x90, 0x00]) // MPEG1 Layer III, 128 kb/s, 44.1 kHz.
    return frame
  }))
}

test('MP3 export copies only frames belonging to the selected interval', () => {
  const bytes = extractListeningMp3(mp3(), 0.6, 1.2)
  assert.ok(bytes.length >= 23 * 417 && bytes.length <= 24 * 417)
  assert.equal(bytes[4], 22)
  assert.equal(bytes[bytes.length - 1], 45)
  assert.ok(bytes.length < mp3().length)
  assert.throws(() => extractListeningMp3(mp3(), 100, 101))
  assert.throws(() => extractListeningMp3(mp3(), 0, 100))
  assert.throws(() => extractListeningMp3(mp3(), -1, 1))
  assert.throws(() => extractListeningMp3(mp3(), 1, 1))
  assert.throws(() => extractListeningMp3(Buffer.from('<html>Error</html>'), 0))
})

test('ID3 is excluded and VBR duration metadata is rebuilt for the standalone part', () => {
  const tag = Buffer.from([73, 68, 51, 4, 0, 0, 0, 0, 0, 5, 1, 2, 3, 4, 5])
  const frames = mp3()
  frames.write('Xing', 36, 'ascii')
  const bytes = extractListeningMp3(Buffer.concat([tag, frames]), 0)
  assert.equal(bytes.length, 100 * 417)
  assert.equal(bytes.readUInt32BE(40), 3)
  assert.equal(bytes.readUInt32BE(44), 99)
  assert.equal(bytes.readUInt32BE(48), bytes.length)
  assert.equal(bytes[417 + 4], 1)
})

let server, base, restoreSessions
const realFetch = globalThis.fetch
const findUnique = prisma.user.findUnique
const transaction = prisma.$transaction
const xpCreateMany = prisma.xpEvent.createMany
const requestedSources = []
const m4a = Buffer.from('00000018667479704d344120000002004d34412069736f6d', 'hex')
let sourceRequests = 0
const originalDirectory = process.cwd()
let fixtureDirectory
before(async () => {
  // Force the same API-only asset path regardless of a checkout's public files.
  fixtureDirectory = await mkdtemp(join(tmpdir(), 'ivygoo-listening-download-test-'))
  process.chdir(fixtureDirectory)
  prisma.user.findUnique = async ({ where }) => where.id === 'deleted' ? null : ({
    id: where.id, role: where.id === 'admin' ? 'ADMIN' : 'USER',
    email: where.id === 'owner' ? 'ElyorNishonboyev000@gmail.com' : 'elyornishonboyev000+other@gmail.com',
  })
  prisma.$transaction = async operation => operation(prisma)
  prisma.xpEvent.createMany = async () => ({ count: 0 })
  restoreSessions = installSessionFixtures(prisma)
  globalThis.fetch = (input, init) => {
    if (String(input).startsWith('https://ivygoo.com/')) {
      sourceRequests++
      requestedSources.push(String(input))
      const aacContainer = new URL(String(input)).pathname.endsWith('.m4a')
      return Promise.resolve(new Response(aacContainer ? m4a : mp3(), { headers: { 'Content-Type': aacContainer ? 'audio/mp4' : 'audio/mpeg' } }))
    }
    return realFetch(input, init)
  }
  const app = express()
  app.use(express.json())
  app.use('/downloads', routes)
  app.use((error, _req, res, _next) => res.status(500).json({ message: error.message }))
  server = await new Promise(resolve => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)) })
  base = `http://127.0.0.1:${server.address().port}/downloads`
})
after(async () => {
  globalThis.fetch = realFetch
  restoreSessions()
  prisma.user.findUnique = findUnique
  prisma.$transaction = transaction
  prisma.xpEvent.createMany = xpCreateMany
  await new Promise(resolve => server.close(resolve))
  process.chdir(originalDirectory)
  await rmdir(fixtureDirectory)
})
const body = { mode: 'practice', testId: 'ielts-listening-2', sectionId: 'lt2-part1' }
function request(user, payload = body) {
  return fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${fixtureAccessToken({ sub: user, role: user === 'admin' ? 'ADMIN' : 'USER' })}` } : {}) }, body: JSON.stringify(payload) })
}

test('only the exact authenticated owner can use the export endpoint', async () => {
  assert.equal((await request(null)).status, 401)
  assert.equal((await request('deleted')).status, 401)
  assert.equal((await request('other')).status, 403)
  assert.equal((await request('admin')).status, 403)
  assert.equal((await request('other', { ...body, email: 'elyornishonboyev000@gmail.com' })).status, 403)
  assert.equal(sourceRequests, 0)
})

test('export requires practice mode and a catalog-owned part; arbitrary URLs/ranges are rejected', async () => {
  for (const mode of ['simulation', 'full-test', 'review', undefined]) assert.equal((await request('owner', { ...body, mode })).status, 400)
  assert.equal((await request('owner', { ...body, url: 'https://example.com/audio.mp3', start: 1 })).status, 400)
  assert.equal((await request('owner', { ...body, sectionId: 'missing' })).status, 404)
  assert.equal((await request('owner', { ...body, testId: 'ielts-reading-2' })).status, 404)
  assert.equal(sourceRequests, 0)
})

test('the owner receives one named MP3 attachment with private caching', async () => {
  const parts = (await listeningDownloadCatalog()).find(test => test.id === body.testId).parts
  const response = await request('owner', { ...body, sectionId: parts[0].sectionId })
  assert.equal(response.status, 200, await response.clone().text())
  assert.match(response.headers.get('content-type'), /^audio\/mpeg/)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  assert.equal(response.headers.get('content-disposition'), 'attachment; filename="ielts-listening-2-part-1.mp3"')
  assert.equal((await response.arrayBuffer()).byteLength, mp3().length)
  for (const testId of ['listening-full-2', 'listening-day-2']) {
    const alias = await request('owner', { ...body, testId, sectionId: parts[0].sectionId })
    assert.equal(alias.status, 200)
    assert.equal(alias.headers.get('content-disposition'), `attachment; filename="${testId}-part-1.mp3"`)
  }
})

test('every live Listening test has four separate, ordered exports', async () => {
  const papers = await listeningDownloadCatalog()
  assert.equal(papers.filter(paper => paper.id.startsWith('cambridge-')).length, 44, 'Include the current Cambridge catalog, not just the legacy bank')
  assert.equal(new Set(papers.map(paper => paper.id)).size, papers.length)
  for (const paper of papers) {
    assert.equal(paper.parts.length, 4, paper.id)
    assert.equal(new Set(paper.parts.map(part => part.sectionId)).size, 4)
    assert.deepEqual(paper.parts.map(part => part.part), [1, 2, 3, 4])
    for (let i = 0; i < 3; i++) {
      if (paper.parts[i].start !== undefined) {
        assert.ok(paper.parts[i].end > paper.parts[i].start)
        assert.equal(paper.parts[i].end, paper.parts[i + 1].start)
      }
    }
  }
})

test('the reported Cambridge 11 Test 2 exports all four versioned part sources', async () => {
  const paper = (await listeningDownloadCatalog()).find(test => test.id === 'cambridge-11-test-2-listening')
  assert.ok(paper, 'The exact paper from the live 404 must be in the API catalog')
  for (const part of paper.parts) {
    const response = await request('owner', { ...body, testId: paper.id, sectionId: part.sectionId })
    assert.equal(response.status, 200, await response.clone().text())
    assert.equal(response.headers.get('content-disposition'), `attachment; filename="${paper.id}-part-${part.part}.mp3"`)
    assert.equal((await response.arrayBuffer()).byteLength, mp3().length)
    assert.ok(requestedSources.includes(`https://ivygoo.com${part.url}`), 'Retain each source cache version')
  }
})

test('standalone Cambridge M4A parts retain their original container and filename', async () => {
  for (const book of [14, 20]) {
    const paper = (await listeningDownloadCatalog()).find(test => test.id === `cambridge-${book}-test-1-listening`)
    const part = paper.parts[0]
    const response = await request('owner', { ...body, testId: paper.id, sectionId: part.sectionId })
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /^audio\/mp4/)
    assert.equal(response.headers.get('content-disposition'), `attachment; filename="${paper.id}-part-1.m4a"`)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), m4a)
  }
})

test('the continuous Cambridge 12 Test 2 has the boundaries of its identical legacy source', async () => {
  const catalog = await listeningDownloadCatalog()
  const cambridge = catalog.find(test => test.id === 'cambridge-12-test-2-listening')
  const legacy = catalog.find(test => test.id === 'ielts-listening-33')
  assert.deepEqual(cambridge.parts.map(({ start, end }) => [start, end]), legacy.parts.map(({ start, end }) => [start, end]))
})
