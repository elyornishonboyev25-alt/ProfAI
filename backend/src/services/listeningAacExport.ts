type Box = { type: string; start: number; end: number }

/** Extract unencrypted AAC samples from the source M4A as a standalone ADTS file. */
export function extractListeningAac(source: Buffer, start: number, end?: number): Buffer {
  const boxes = (start: number, end: number): Box[] => {
    const result: Box[] = []
    for (let at = start; at + 8 <= end;) {
      let size = source.readUInt32BE(at)
      let header = 8
      if (size === 1) { size = Number(source.readBigUInt64BE(at + 8)); header = 16 }
      if (size === 0) size = end - at
      if (size < header || at + size > end) throw new Error('Invalid audio container')
      result.push({ type: source.toString('ascii', at + 4, at + 8), start: at + header, end: at + size })
      at += size
    }
    return result
  }
  const child = (parent: Box, type: string) => {
    const box = boxes(parent.start, parent.end).find(box => box.type === type)
    if (!box) throw new Error(`Missing audio table ${type}`)
    return box
  }
  const moov = boxes(0, source.length).find(box => box.type === 'moov')
  if (!moov) throw new Error('Invalid M4A recording')
  const tracks = boxes(moov.start, moov.end).filter(box => box.type === 'trak')
  const mdia = tracks.map(track => child(track, 'mdia')).find(box => {
    const handler = child(box, 'hdlr')
    return source.toString('ascii', handler.start + 8, handler.start + 12) === 'soun'
  })
  if (!mdia) throw new Error('Missing audio track')
  const mdhd = child(mdia, 'mdhd')
  const timescale = source.readUInt32BE(mdhd.start + (source[mdhd.start] === 1 ? 20 : 12))
  const stbl = child(child(mdia, 'minf'), 'stbl')
  const stsd = child(stbl, 'stsd')
  const entry = boxes(stsd.start + 8, stsd.end)[0]
  if (entry?.type !== 'mp4a' || source.readUInt16BE(entry.start + 8) !== 0) throw new Error('Unsupported AAC source')
  const esds = boxes(entry.start + 28, entry.end).find(box => box.type === 'esds')
  if (!esds) throw new Error('Missing AAC configuration')
  const rates = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350]
  const sampleRate = source.readUInt32BE(entry.start + 24) >>> 16
  const channels = source.readUInt16BE(entry.start + 16)
  const frequency = rates.indexOf(sampleRate)
  let configured = false
  for (let at = esds.start + 4; at < esds.end - 2; at++) {
    if (source[at] !== 5) continue
    let pos = at + 1, length = 0, more = true
    for (let n = 0; n < 4 && more; n++) { const byte = source[pos++]; length = (length << 7) | (byte & 127); more = Boolean(byte & 128) }
    if (more || length < 2 || pos + length > esds.end) continue
    const config = source.readUInt16BE(pos)
    if ((config >>> 11) === 2 && ((config >>> 7) & 15) === frequency && ((config >>> 3) & 15) === channels) configured = true
  }
  if (!configured || frequency < 0 || channels < 1 || channels > 7 || !timescale) throw new Error('Unsupported AAC configuration')
  const sizes = child(stbl, 'stsz')
  const fixedSize = source.readUInt32BE(sizes.start + 4)
  const count = source.readUInt32BE(sizes.start + 8)
  const chunks = boxes(stbl.start, stbl.end).find(box => box.type === 'stco' || box.type === 'co64')
  if (!chunks) throw new Error('Missing AAC chunks')
  const chunkCount = source.readUInt32BE(chunks.start + 4)
  const stsc = child(stbl, 'stsc')
  const mappings = Array.from({ length: source.readUInt32BE(stsc.start + 4) }, (_, i) => ({
    first: source.readUInt32BE(stsc.start + 8 + i * 12), samples: source.readUInt32BE(stsc.start + 12 + i * 12),
  }))
  const stts = child(stbl, 'stts')
  const timing = Array.from({ length: source.readUInt32BE(stts.start + 4) }, (_, i) => ({
    count: source.readUInt32BE(stts.start + 8 + i * 8), delta: source.readUInt32BE(stts.start + 12 + i * 8),
  }))
  const frames: Buffer[] = []
  let sample = 0, elapsed = 0, mapping = 0, timeIndex = 0, timeSample = 0
  for (let chunk = 1; chunk <= chunkCount; chunk++) {
    while (mapping + 1 < mappings.length && mappings[mapping + 1].first <= chunk) mapping++
    let offset = chunks.type === 'stco'
      ? source.readUInt32BE(chunks.start + 8 + (chunk - 1) * 4)
      : Number(source.readBigUInt64BE(chunks.start + 8 + (chunk - 1) * 8))
    for (let n = 0; n < mappings[mapping].samples && sample < count; n++, sample++) {
      const size = fixedSize || source.readUInt32BE(sizes.start + 12 + sample * 4)
      if (offset + size > source.length) throw new Error('Truncated AAC source')
      const duration = timing[timeIndex].delta / timescale
      if (elapsed + duration > start && (end === undefined || elapsed < end)) {
        const length = size + 7
        if (length >= 8192) throw new Error('AAC packet too large')
        const header = Buffer.from([255, 241, (1 << 6) | (frequency << 2) | (channels >>> 2), ((channels & 3) << 6) | (length >>> 11), (length >>> 3) & 255, ((length & 7) << 5) | 31, 252])
        frames.push(header, source.subarray(offset, offset + size))
      }
      elapsed += duration
      offset += size
      if (++timeSample >= timing[timeIndex].count) { timeIndex++; timeSample = 0 }
    }
  }
  if (!frames.length || start >= elapsed || (end !== undefined && end > elapsed + .1)) throw new Error('Invalid AAC range')
  return Buffer.concat(frames)
}
