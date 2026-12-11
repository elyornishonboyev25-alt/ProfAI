import type { WritingAnalysisEntry } from './writingAnalysisStorage'

export type WritingAttemptGroup = { id: string; entries: WritingAnalysisEntry[] }

export function writingAttemptTitle(title: string) {
  return title.replace(/\s*[\u00b7\u2022\u2013\u2014-]\s*Task [12]\s*$/i, '')
}

/** New attempts have a shared ID. Older paired reports were saved together. */
export function groupWritingAttempts(entries: WritingAnalysisEntry[]): WritingAttemptGroup[] {
  const groups: WritingAttemptGroup[] = []
  for (const entry of [...entries].sort((a, b) => Date.parse(a.savedAt) - Date.parse(b.savedAt) || a.attemptKey.localeCompare(b.attemptKey))) {
    const full = entry.fullTest
    const group = full ? groups.filter(candidate => {
      const first = candidate.entries[0]
      if (first.fullTest?.id !== full.id || candidate.entries.some(item => item.taskType === entry.taskType)) return false
      if (full.attemptId || first.fullTest.attemptId) return Boolean(full.attemptId && full.attemptId === first.fullTest.attemptId)
      return first.fullTest.overallBand === full.overallBand && Math.abs(Date.parse(first.savedAt) - Date.parse(entry.savedAt)) < 5000
    }).sort((a, b) => Math.abs(Date.parse(a.entries[0].savedAt) - Date.parse(entry.savedAt)) - Math.abs(Date.parse(b.entries[0].savedAt) - Date.parse(entry.savedAt)))[0] : undefined
    if (group) group.entries.push(entry)
    else groups.push({ id: full?.attemptId ?? entry.attemptKey, entries: [entry] })
  }
  groups.forEach(group => group.entries.sort((a, b) => a.taskType.localeCompare(b.taskType)))
  return groups
}
