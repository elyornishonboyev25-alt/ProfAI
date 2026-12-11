import { ieltsBandForCorrect } from './ieltsStanding.service.js'

const CAMBRIDGE_1_TOTALS: Record<string, number> = {
  'cambridge-1-reading-1': 40, 'cambridge-1-reading-2': 41, 'cambridge-1-reading-3': 38,
  'cambridge-1-reading-4': 39, 'cambridge-1-reading-5': 41,
}

export function ieltsPaperTotal(testId: string) {
  return CAMBRIDGE_1_TOTALS[testId] ?? 40
}

/** Matches the client practice estimate; raw answer totals remain unchanged. */
export function ieltsPaperBand(testId: string, correct: number, answered: number) {
  if (!answered) return 0
  const raw = CAMBRIDGE_1_TOTALS[testId] ? Math.round(Math.min(1, Math.max(0, correct / ieltsPaperTotal(testId))) * 40) : correct
  if (testId !== 'cambridge-1-reading-5') return raw === 0 ? 2 : ieltsBandForCorrect(raw)
  const bands = [[40, 9], [39, 8.5], [37, 8], [36, 7.5], [34, 7], [32, 6.5], [30, 6], [27, 5.5], [23, 5], [19, 4.5], [15, 4], [12, 3.5], [9, 3], [6, 2.5]]
  return bands.find(([minimum]) => raw >= minimum)?.[1] ?? 2
}
