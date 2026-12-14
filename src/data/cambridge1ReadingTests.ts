import type { IELTSTest } from '@/types/ieltsTypes'
import papers from './cambridge1ReadingTests.json'

/** Archived source papers for completed Reading attempts. */
export const cambridge1ReadingTests = papers as IELTSTest[]

export function isRetiredCambridge1ReadingTest(testId?: string): boolean {
  return /^cambridge-1-reading-[1-5]$/.test(testId ?? '')
}
