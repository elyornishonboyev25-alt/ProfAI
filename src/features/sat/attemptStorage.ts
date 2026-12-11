import { accountStorage, accountStorageFor } from '@/utils/accountStorage'
import type { SATAttempt } from './practiceTest4'

const LEGACY_PRACTICE_4_KEY = 'profai:sat:practice-test-4:attempt:v1'
const HISTORY_KEY = 'profai:sat:attempt-history:v1'

export type SATAttemptSaveReason = 'exit' | 'submitted'

export type SATAttemptHistoryEntry = {
  id: string
  attempt: SATAttempt
  savedAt: number
  saveReason: SATAttemptSaveReason
}

function storageKey(testId: string) {
  return `profai:sat:${testId}:attempt:v1`
}

function withAttemptId(attempt: SATAttempt): SATAttempt {
  if (attempt.attemptId) return attempt
  return {
    ...attempt,
    attemptId: `${attempt.testId}-${attempt.startedAt}`,
  }
}

function readHistory(owner?: string): SATAttemptHistoryEntry[] {
  try {
    const parsed = JSON.parse(accountStorageFor(owner).getItem(HISTORY_KEY) ?? '[]') as SATAttemptHistoryEntry[]
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((entry) => entry?.attempt?.testId && Number.isFinite(entry.savedAt))
      .map((entry) => {
        const attempt = withAttemptId(entry.attempt)
        return {
          ...entry,
          id: entry.id || attempt.attemptId,
          attempt,
        }
      })
  } catch {
    return []
  }
}

function writeHistory(entries: SATAttemptHistoryEntry[], owner?: string) {
  accountStorageFor(owner).setItem(HISTORY_KEY, JSON.stringify(entries))
}

export function saveSATAttemptToHistory(
  attempt: SATAttempt,
  saveReason: SATAttemptSaveReason,
  owner?: string,
) {
  const normalizedAttempt = withAttemptId(attempt)
  const savedAt = normalizedAttempt.submittedAt ?? normalizedAttempt.updatedAt ?? Date.now()
  // Keep compact text highlights for review; omit legacy freehand point arrays.
  const historyAttempt: SATAttempt = { ...normalizedAttempt, highlights: Object.fromEntries(
    Object.entries(normalizedAttempt.highlights).map(([id, strokes]) => [id, strokes.filter(stroke => stroke.textRange)]),
  ) }
  const entry: SATAttemptHistoryEntry = {
    id: normalizedAttempt.attemptId,
    attempt: historyAttempt,
    savedAt,
    saveReason,
  }
  const history = readHistory(owner)
  const existingIndex = history.findIndex((item) => item.id === entry.id)
  if (existingIndex >= 0) history[existingIndex] = entry
  else history.push(entry)
  writeHistory(history, owner)
}

export function loadSATAttemptHistory(): SATAttemptHistoryEntry[] {
  return readHistory().sort((a, b) => b.savedAt - a.savedAt)
}

export function deleteSATAttemptHistoryEntry(id: string) {
  writeHistory(readHistory().filter((entry) => entry.id !== id))
}

export function loadSATAttempt(testId: string): SATAttempt | null {
  try {
    const key = storageKey(testId)
    const raw = accountStorage.getItem(key)
      ?? (testId === 'practice-test-4' ? accountStorage.getItem(LEGACY_PRACTICE_4_KEY) : null)
    if (!raw) return null
    const parsed = withAttemptId(JSON.parse(raw) as SATAttempt)
    if (parsed.version !== 1 || parsed.testId !== testId) return null
    if (!accountStorage.getItem(key) || !JSON.parse(raw).attemptId) {
      accountStorage.setItem(key, JSON.stringify(parsed))
    }
    if (parsed.status === 'submitted') saveSATAttemptToHistory(parsed, 'submitted')
    return parsed
  } catch {
    return null
  }
}

export function saveSATAttempt(attempt: SATAttempt, owner?: string) {
  const normalizedAttempt = withAttemptId(attempt)
  const storedAttempt = { ...normalizedAttempt, updatedAt: Date.now() }
  accountStorageFor(owner).setItem(
    storageKey(normalizedAttempt.testId),
    JSON.stringify(storedAttempt),
  )
  if (storedAttempt.status === 'submitted') {
    saveSATAttemptToHistory(storedAttempt, 'submitted', owner)
  }
}

export function clearSATAttempt(testId: string) {
  accountStorage.removeItem(storageKey(testId))
  if (testId === 'practice-test-4') accountStorage.removeItem(LEGACY_PRACTICE_4_KEY)
}
