export type ListeningWaveform = { version: 1; source: string; sha256: string; duration: number; peaks: number[] }

export function listeningWaveformUrl(source: string): string | null {
  try {
    const url = new URL(source, 'https://ivygoo.com')
    if (/^\/audio\/(?:cambridge-ielts|ielts-listening|academic-practice)\/[\w-]+\.(mp3|m4a)$/.test(url.pathname)) {
      return url.pathname.replace('/audio/', '/waveforms/listening/').replace(/\.(mp3|m4a)$/, '.json') + url.search
    }
    if (url.hostname === 'audio.jukehost.co.uk' && /^\/[\w-]+$/.test(url.pathname)) return `/waveforms/listening/jukehost${url.pathname}.json`
  } catch { /* A legacy saved source can still use the ordinary seek timeline. */ }
  return null
}

const cache = new Map<string, Promise<ListeningWaveform | null>>()
export function loadListeningWaveform(source: string): Promise<ListeningWaveform | null> {
  const url = listeningWaveformUrl(source)
  if (!url) return Promise.resolve(null)
  let request = cache.get(url)
  if (!request) {
    if (cache.size >= 24) cache.delete(cache.keys().next().value!)
    request = fetch(url).then(async response => {
      if (!response.ok) throw new Error('Waveform unavailable')
      const value = await response.json() as ListeningWaveform
      if (value.version !== 1 || !Number.isFinite(value.duration) || value.duration <= 0 || !/^[a-f\d]{64}$/.test(value.sha256)
        || !Array.isArray(value.peaks) || value.peaks.length < 32 || value.peaks.length > 4096
        || value.peaks.some(peak => !Number.isInteger(peak) || peak < 0 || peak > 255)) throw new Error('Invalid waveform')
      return value
    }).catch(() => { cache.delete(url); return null })
    cache.set(url, request)
  }
  return request
}

export function listeningWaveformPath(peaks: number[], bars = 280): string {
  const count = Math.min(bars, peaks.length)
  return Array.from({ length: count }, (_, index) => {
    const start = Math.floor(index * peaks.length / count), end = Math.max(start + 1, Math.floor((index + 1) * peaks.length / count))
    const peak = Math.max(...peaks.slice(start, end)) / 255
    const height = Math.max(1, peak * 60)
    const x = (index + .5) * 1000 / count
    return `M${x.toFixed(2)} ${(40 - height / 2).toFixed(2)}v${height.toFixed(2)}`
  }).join('')
}
