import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { extractListeningMp3 } from './listeningAudioExport.js'
import { extractListeningAac } from './listeningAacExport.js'

export const LISTENING_DOWNLOAD_EMAIL = 'elyornishonboyev000@gmail.com'
type Part = { sectionId: string; part: number; url: string; start?: number; end?: number }
type Paper = { id: string; parts: Part[] }
let catalog: Promise<Paper[]> | undefined
const cache = new Map<string, Buffer>()
const MAX_AUDIO_BYTES = 80 * 1024 * 1024

export function listeningDownloadCatalog(): Promise<Paper[]> {
  return catalog ??= readFile(new URL('../data/listening-downloads.json', import.meta.url), 'utf8')
    .catch(() => readFile(new URL('../../dist/data/listening-downloads.json', import.meta.url), 'utf8'))
    .then(raw => JSON.parse(raw) as Paper[])
    .catch(error => { catalog = undefined; throw error })
}

async function sourceAudio(url: string): Promise<Buffer> {
  const cached = cache.get(url)
  if (cached) return cached
  let bytes: Buffer | undefined
  const pathname = new URL(url, 'https://ivygoo.com').pathname
  if (url.startsWith('/') && /^\/audio\/(?:ielts-listening|cambridge-ielts)\/[a-zA-Z0-9_-]+\.(?:mp3|m4a)$/.test(pathname)) {
    // Combined web/API installations can read the original without a round trip.
    for (const base of [resolve('public'), resolve('../public')]) {
      try { bytes = await readFile(resolve(base, pathname.slice(1))); break } catch { /* API-only deploys fetch the web asset. */ }
    }
  }
  if (!bytes) {
    const target = url.startsWith('/') ? `https://ivygoo.com${url}` : url
    const parsed = new URL(target)
    if (parsed.protocol !== 'https:' || !['ivygoo.com', 'audio.jukehost.co.uk'].includes(parsed.hostname)) throw new Error('Unsupported source')
    const response = await fetch(target, { signal: AbortSignal.timeout(60000), redirect: 'error', headers: { 'User-Agent': 'Mozilla/5.0 IvygooListeningExport/1.0' } })
    if (!response.ok || !response.body || Number(response.headers.get('content-length')) > MAX_AUDIO_BYTES) throw new Error('Audio source unavailable')
    const chunks: Buffer[] = []
    let length = 0
    for await (const chunk of response.body) {
      length += chunk.length
      if (length > MAX_AUDIO_BYTES) throw new Error('Audio source too large')
      chunks.push(Buffer.from(chunk))
    }
    bytes = Buffer.concat(chunks)
  }
  if (!bytes.length || bytes.length > MAX_AUDIO_BYTES) throw new Error('Invalid audio source')
  if (cache.size >= 2) cache.delete(cache.keys().next().value!)
  cache.set(url, bytes)
  return bytes
}

export async function exportListeningPart(part: Part): Promise<{ bytes: Buffer; extension: 'mp3' | 'aac' | 'm4a'; mime: string }> {
  const bytes = await sourceAudio(part.url)
  // Parse even standalone files, so an upstream HTML/error page is never downloaded as audio.
  if (bytes.toString('ascii', 4, 8) === 'ftyp') {
    if (part.start === undefined && part.end === undefined) return { bytes, extension: 'm4a', mime: 'audio/mp4' }
    return { bytes: extractListeningAac(bytes, part.start ?? 0, part.end), extension: 'aac', mime: 'audio/aac' }
  }
  return { bytes: extractListeningMp3(bytes, part.start ?? 0, part.end), extension: 'mp3', mime: 'audio/mpeg' }
}
