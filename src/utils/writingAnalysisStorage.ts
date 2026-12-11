import { accountStorageFor } from '@/utils/accountStorage'
import type { WritingEvaluation, WritingError } from '@/services/geminiAI'
import type { WritingTask } from '@/data/writingTestData'

const HISTORY_VERSION = 'v1'
const XP_KEY = 'smarttest-writing-xp'

export interface WritingAnalysisEntry {
  attemptKey: string
  savedAt: string
  testId: string
  testTitle: string
  taskType: 'task1' | 'task2'
  wordCount: number
  timeSpent: number
  timerEnabled: boolean
  studentResponse: string
  overallBand: number
  taskAchievement: number
  coherenceCohesion: number
  lexicalResource: number
  grammaticalRange: number
  criterionFeedback?: WritingEvaluation['criterionFeedback']
  criterionEvidence?: WritingEvaluation['criterionEvidence']
  summary: string
  strengths: string[]
  improvements: string[]
  errors: WritingError[]
  correctedVersion: string
  improvedVersion?: string
  correctedAssessment?: WritingEvaluation['correctedAssessment']
  assessment?: WritingEvaluation['assessment']
  xpAwarded: number
  fullTest?: { id: string; overallBand: number; attemptId?: string }
  taskSnapshot?: WritingTask
}

function getStorageKey(userId?: string): string {
  const owner = userId?.trim() || 'guest'
  return `smarttest-writing-analysis-${HISTORY_VERSION}:${owner}`
}

function getXPKey(userId?: string): string {
  const owner = userId?.trim() || 'guest'
  return `${XP_KEY}-${HISTORY_VERSION}:${owner}`
}

function safeParseHistory(value: string | null): WritingAnalysisEntry[] {
  if (!value) return []
  try {
    const parsed = JSON.parse(value)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((e) => typeof e?.attemptKey === 'string')
  } catch {
    return []
  }
}

export function getWritingAnalysisHistory(userId?: string): WritingAnalysisEntry[] {
  if (typeof window === 'undefined') return []
  try { return safeParseHistory(accountStorageFor(userId ?? 'guest').getItem(getStorageKey(userId))) }
  catch { return [] }
}

export function saveWritingAnalysis(
  userId: string | undefined,
  testId: string,
  testTitle: string,
  taskType: 'task1' | 'task2',
  wordCount: number,
  timeSpent: number,
  timerEnabled: boolean,
  studentResponse: string,
  evaluation: WritingEvaluation,
  fullTest?: WritingAnalysisEntry['fullTest'],
  taskSnapshot?: WritingTask,
): WritingAnalysisEntry {
  const entry: WritingAnalysisEntry = {
    attemptKey: `writing-${testId}-${Date.now()}`,
    savedAt: new Date().toISOString(),
    testId,
    testTitle,
    taskType,
    wordCount,
    timeSpent,
    timerEnabled,
    studentResponse,
    overallBand: evaluation.overallBand,
    taskAchievement: evaluation.taskAchievement,
    coherenceCohesion: evaluation.coherenceCohesion,
    lexicalResource: evaluation.lexicalResource,
    grammaticalRange: evaluation.grammaticalRange,
    criterionFeedback: evaluation.criterionFeedback,
    criterionEvidence: evaluation.criterionEvidence,
    summary: evaluation.summary,
    strengths: evaluation.strengths,
    improvements: evaluation.improvements,
    errors: evaluation.errors,
    correctedVersion: evaluation.correctedVersion,
    improvedVersion: evaluation.improvedVersion,
    correctedAssessment: evaluation.correctedAssessment,
    assessment: evaluation.assessment,
    xpAwarded: evaluation.xpAwarded,
    fullTest,
    taskSnapshot,
  }

  if (typeof window === 'undefined') return entry

  try {
    const storageKey = getStorageKey(userId)
    const current = safeParseHistory(accountStorageFor(userId ?? 'guest').getItem(storageKey))
    const merged = [entry, ...current]
    accountStorageFor(userId ?? 'guest').setItem(storageKey, JSON.stringify(merged))
    addWritingXP(userId, evaluation.xpAwarded)
  } catch { /* An unavailable or full local store must not hide the evaluation. */ }

  return entry
}

export function getWritingXP(userId?: string): number {
  if (typeof window === 'undefined') return 0
  try {
    const val = accountStorageFor(userId ?? 'guest').getItem(getXPKey(userId))
    return val ? parseInt(val, 10) || 0 : 0
  } catch { return 0 }
}

function addWritingXP(userId: string | undefined, xp: number): void {
  if (typeof window === 'undefined') return
  const current = getWritingXP(userId)
  accountStorageFor(userId ?? 'guest').setItem(getXPKey(userId), String(current + xp))
}

export function removeWritingAnalysisAttempt(attemptKey: string, userId?: string): WritingAnalysisEntry[] {
  if (typeof window === 'undefined') return []
  const storageKey = getStorageKey(userId)
  const current = safeParseHistory(accountStorageFor(userId ?? 'guest').getItem(storageKey))
  const next = current.filter((e) => e.attemptKey !== attemptKey)
  accountStorageFor(userId ?? 'guest').setItem(storageKey, JSON.stringify(next))
  return next
}

export function clearWritingAnalysisHistory(userId?: string): void {
  if (typeof window === 'undefined') return
  accountStorageFor(userId ?? 'guest').removeItem(getStorageKey(userId))
}
