/** Copy complete MPEG Layer III frames, preserving the original audio quality. */
export function extractListeningMp3(source: Buffer, start: number, end?: number): Buffer {
  if (!Number.isFinite(start) || start < 0 || (end !== undefined && (!Number.isFinite(end) || end <= start))) {
    throw new Error('Invalid audio range')
  }
  let offset = 0
  if (source.toString('ascii', 0, 3) === 'ID3') {
    if (source.length < 10) throw new Error('Invalid MP3 tag')
    const size = ((source[6] & 127) << 21) | ((source[7] & 127) << 14) | ((source[8] & 127) << 7) | (source[9] & 127)
    offset = 10 + size + (source[5] & 16 ? 10 : 0)
  }
  const frames: Buffer[] = []
  let seekHeader: { bytes: Buffer; marker: number } | undefined
  // Some source tags under-report their zero padding (notably Full Test 9).
  while (offset < source.length && source[offset] === 0 && offset < 65536) offset++
  let elapsed = 0
  let count = 0
  while (offset + 4 <= source.length) {
    const header = source.readUInt32BE(offset)
    if ((header >>> 21) !== 0x7ff) break
    const version = (header >>> 19) & 3
    const layer = (header >>> 17) & 3
    const rateIndex = (header >>> 10) & 3
    const bitrateIndex = (header >>> 12) & 15
    if (version === 1 || layer !== 1 || rateIndex === 3 || bitrateIndex === 0 || bitrateIndex === 15) break
    const rate = [44100, 48000, 32000][rateIndex] / (version === 3 ? 1 : version === 2 ? 2 : 4)
    const kbps = (version === 3
      ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
      : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])[bitrateIndex]
    const length = Math.floor((version === 3 ? 144000 : 72000) * kbps / rate) + ((header >>> 9) & 1)
    if (offset + length > source.length) break
    const duration = (version === 3 ? 1152 : 576) / rate
    const frame = source.subarray(offset, offset + length)
    // A retained Xing/Info header would describe the full original recording.
    const metadata = count === 0 && /Xing|Info|VBRI/.test(frame.toString('ascii', 4, Math.min(64, length)))
    if (metadata) {
      const marker = Math.max(frame.indexOf('Xing'), frame.indexOf('Info'))
      if (marker >= 0 && marker + 16 <= frame.length) seekHeader = { bytes: Buffer.from(frame), marker }
    }
    if (!metadata) {
      if (elapsed + duration > start && (end === undefined || elapsed < end)) frames.push(frame)
      elapsed += duration
    }
    count++
    offset += length
  }
  if (!count || !frames.length || start >= elapsed || (end !== undefined && end > elapsed + 0.1)) {
    throw new Error('The recording does not contain the requested part')
  }
  if (seekHeader) {
    const { bytes, marker } = seekHeader
    bytes.writeUInt32BE(3, marker + 4) // Frame count and byte count; discard the original seek table.
    bytes.writeUInt32BE(frames.length, marker + 8)
    bytes.writeUInt32BE(bytes.length + frames.reduce((sum, frame) => sum + frame.length, 0), marker + 12)
    frames.unshift(bytes)
  }
  return Buffer.concat(frames)
}
