import assert from 'node:assert/strict'
import { estimatedBand } from '@/pages/IeltsBandCalculator'

export function run() {
  // Number of raw scores in each band, from 2.0 to 9.0 inclusive.
  const counts = {
    academic: [3, 2, 3, 2, 3, 2, 4, 4, 4, 3, 3, 2, 2, 2, 2],
    general: [6, 3, 3, 3, 4, 4, 4, 3, 2, 2, 2, 1, 2, 1, 1],
  }
  for (const mode of ['academic', 'general'] as const) {
    const bands = counts[mode].flatMap((count, index) => Array(count).fill(2 + index / 2))
    assert.equal(bands.length, 41)
    bands.forEach((band, raw) => assert.equal(estimatedBand(raw, mode), band, mode + ' ' + raw + '/40'))
  }
}
