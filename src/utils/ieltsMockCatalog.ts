import type { WritingEvaluation } from '@/services/geminiAI'
import type { WritingTask } from '@/data/writingTestData'
import { accountStorage, accountStorageFor } from '@/utils/accountStorage'
import { useAuthStore } from '@/store/authStore'
import { cambridge1ReadingTests } from '@/data/cambridge1ReadingTests'
import { compactIeltsResult } from './ieltsPaperSnapshots'
import { buildFullMockPaperPlans } from './fullMockPaperPlan'
import type { CambridgeCoordinate } from './cambridgeIelts'
// Legacy Full Mock catalog. Each Full Mock N bundles the four IELTS sections —
// Listening N, Reading N, Writing N, Speaking N — into one exam package, in the
// official exam order (Listening → Reading → Writing → Speaking).
//
// Content is NOT duplicated here: every section reuses the existing per-track
// catalogs and runners, so a section is only "available" when real content for
// it already exists. Missing slots surface as "coming soon" instead of fake
// questions. Launch paths mirror exactly what the section pages already navigate
// to, so the existing runners resolve each test id without changes.

import { getIeltsFullTestCatalog, getIeltsReadingUnifiedCatalog, isAvailableIeltsTrackTest } from './ieltsTrackCatalog'
import { getIeltsSpeakingFullMockCatalog } from './ieltsSpeakingCatalog'
import { getWritingFullTestCatalog } from '@/data/writingTestData'
import type { TestResult } from '@/types/ieltsTypes'
import type { ExaminerTurn, SpeakingEvaluation } from '@/services/speakingAI'
import { readingEvidenceKeyConflicts } from '@/data/readingAnswerEvidence'
import { resolveIeltsTestById } from './ieltsTestCatalog'
import { calculateBandScore, evaluateReadingAnswers } from './ieltsUtils'
import { reportCompletedExam } from '@/features/billing/ExperienceFeedback'

export type MockSectionKey = 'listening' | 'reading' | 'writing' | 'speaking'

export type MockSection = {
  key: MockSectionKey
  /** 1-based position in the official exam order. */
  order: number
  title: string
  durationMinutes: number
  meta: string
  available: boolean
  /** Route to launch this section; null while the section is coming soon. */
  launchPath: string | null
  /** Completed attempts of a withdrawn paper still open in review mode. */
  reviewPath?: string
}

export type FullMockEntry = {
  id: string
  index: number
  title: string
  totalMinutes: number
  sections: MockSection[]
  /** How many of the four sections have live content right now. */
  readyCount: number
  fullyReady: boolean
  cambridge?: CambridgeCoordinate
}

// Retired Cambridge 1 papers occupied the first five Reading slots in Full Mocks.
// Keep the other mocks linked to their original papers after the catalog closes that gap.
const readingCatalog = getIeltsReadingUnifiedCatalog()
const retiredReadingSlots = cambridge1ReadingTests.length
const LEGACY_FULL_MOCK_INDICES = getIeltsFullTestCatalog('listening')
  .filter(entry => entry.index <= retiredReadingSlots + readingCatalog.length
    && getWritingFullTestCatalog()[entry.index - 1]?.available
    && getIeltsSpeakingFullMockCatalog()[entry.index - 1]?.available)
  .map(entry => entry.index)
const paperPlans = buildFullMockPaperPlans()
export const TOTAL_FULL_MOCKS = paperPlans.length
export const MOCK_SECTION_COUNT = 4

function buildLegacySections(index: number): MockSection[] {
  const retiredReading = cambridge1ReadingTests[index - 1]
  const readingEntry = readingCatalog[index - 1 - retiredReadingSlots]
  const reading = retiredReading ?? readingEntry
  const listeningEntry = getIeltsFullTestCatalog('listening').find(entry => entry.index === index)
  const speakingEntry = getIeltsSpeakingFullMockCatalog()[index - 1]
  const writingEntry = getWritingFullTestCatalog()[index - 1]

  const listeningAvailable = listeningEntry
    ? isAvailableIeltsTrackTest('listening', listeningEntry.testId)
    : false
  const readingAvailable = readingEntry
    ? isAvailableIeltsTrackTest('reading', readingEntry.testId)
    : false
  const speakingAvailable = Boolean(speakingEntry?.available)
  const writingAvailable = Boolean(writingEntry?.available)

  return [
    {
      key: 'listening',
      order: 1,
      title: 'Listening',
      durationMinutes: 30,
      meta: '4 parts · 40 questions',
      available: listeningAvailable,
      launchPath: listeningAvailable && listeningEntry ? `/test/listening/${listeningEntry.testId}` : null,
    },
    {
      key: 'reading',
      order: 2,
      title: 'Reading',
      durationMinutes: 60,
      meta: `${(retiredReading?.type ?? readingEntry?.testType) === 'General Training' ? '3 parts' : '3 passages'} · ${reading?.totalQuestions ?? 40} questions`,
      available: readingAvailable,
      launchPath: readingAvailable && readingEntry ? `/test/reading/${readingEntry.testId}` : null,
      reviewPath: retiredReading ? `/test/reading/${retiredReading.id}` : undefined,
    },
    {
      key: 'writing',
      order: 3,
      title: 'Writing',
      durationMinutes: 60,
      meta: 'Task 1 + Task 2',
      available: writingAvailable,
      launchPath: writingAvailable ? `/ielts/writing/test/writing-full-${index}` : null,
    },
    {
      key: 'speaking',
      order: 4,
      title: 'Speaking',
      durationMinutes: 14,
      meta: 'Parts 1–3 · AI examiner',
      available: speakingAvailable,
      launchPath: speakingAvailable ? `/ielts/speaking/test/speaking-full-${index}` : null,
    },
  ]
}

function buildLegacyFullMock(index: number): FullMockEntry {
  const sections = buildLegacySections(index)
  const readyCount = sections.filter((section) => section.available).length
  const totalMinutes = sections.reduce((sum, section) => sum + section.durationMinutes, 0)

  return {
    id: `full-mock-${index}`,
    index,
    title: `Full Mock ${index}`,
    totalMinutes,
    sections,
    readyCount,
    fullyReady: readyCount === sections.length,
  }
}

const publishedMocks: FullMockEntry[] = paperPlans.map(plan => ({
  id: plan.id, index: plan.index, title: `Full Mock ${plan.index}`,
  totalMinutes: 164, readyCount: 4, fullyReady: true, cambridge: plan.cambridge,
  sections: [
    { key: 'listening', order: 1, title: 'Listening', durationMinutes: 30,
      meta: '4 parts · 40 questions', available: true, launchPath: `/test/listening/${plan.listening}` },
    { key: 'reading', order: 2, title: 'Reading', durationMinutes: 60,
      meta: '3 passages · 40 questions', available: true, launchPath: `/test/reading/${plan.reading}` },
    { key: 'writing', order: 3, title: 'Writing', durationMinutes: 60,
      meta: 'Task 1 + Task 2', available: true, launchPath: `/ielts/writing/test/${plan.writing}` },
    { key: 'speaking', order: 4, title: 'Speaking', durationMinutes: 14,
      meta: 'Parts 1–3 · AI examiner', available: true, launchPath: `/ielts/speaking/test/${plan.speaking}` },
  ],
}))

/** Published, complete Academic mocks. Historical IDs resolve separately so
 * saved attempts retain their original papers and can still be reviewed.
 */
export function getFullMockCatalog(): FullMockEntry[] {
  return publishedMocks
}

export function getFullMockHistoryCatalog(): FullMockEntry[] {
  return [...LEGACY_FULL_MOCK_INDICES.map(buildLegacyFullMock), ...publishedMocks]
}

export function getFullMockById(id: string): FullMockEntry | null {
  const published = publishedMocks.find(mock => mock.id === id)
  if (published) return published
  const match = id.match(/^full-mock-([1-9]\d*)$/)
  const index = match ? Number(match[1]) : 0
  return LEGACY_FULL_MOCK_INDICES.includes(index) ? buildLegacyFullMock(index) : null
}

/** The argument is the stable storage number, independent of display order. */
export function buildFullMock(index: number): FullMockEntry {
  return getFullMockById(`full-mock-${index}`) ?? buildLegacyFullMock(index)
}

export function formatMockDuration(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) return `${minutes}m`
  if (minutes === 0) return `${hours}h`
  return `${hours}h ${minutes}m`
}

// The legacy progress key is still written for dashboard metrics. The result
// store below is authoritative for exam progress, bands, and review.

export const FULL_MOCK_PROGRESS_STORAGE_KEY = 'smarttest:full-mock-progress:v1'
export const FULL_MOCK_PROGRESS_EVENT = 'smarttest:full-mock-progress'

type FullMockProgressStore = Record<string, string[]>

function isMockSectionKey(value: unknown): value is MockSectionKey {
  return value === 'listening' || value === 'reading' || value === 'writing' || value === 'speaking'
}

function readProgressStore(): FullMockProgressStore {
  if (typeof window === 'undefined') return {}
  try {
    const cached = accountStorage.getItem(FULL_MOCK_PROGRESS_STORAGE_KEY)
    const parsed = cached ? (JSON.parse(cached) as unknown) : null
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as FullMockProgressStore
  } catch {
    return {}
  }
}

function writeProgressStore(store: FullMockProgressStore): void {
  if (typeof window === 'undefined') return
  accountStorage.setItem(FULL_MOCK_PROGRESS_STORAGE_KEY, JSON.stringify(store))
  window.dispatchEvent(new CustomEvent(FULL_MOCK_PROGRESS_EVENT))
}

export function getFullMockCompletedSections(mockId: string): MockSectionKey[] {
  return Object.keys(getFullMockResults(mockId)).filter(isMockSectionKey)
}

/** Mark a section finished. Idempotent; only the runners should call this. */
export function markFullMockSectionComplete(mockId: string, section: MockSectionKey): void {
  if (!getFullMockById(mockId)) return
  const store = readProgressStore()
  const current = new Set((store[mockId] ?? []).filter(isMockSectionKey))
  if (current.has(section)) return
  current.add(section)
  writeProgressStore({ ...store, [mockId]: Array.from(current) })
}

export type FullMockSectionResult = {
  band: number
  assessmentStatus?: 'pending' | 'graded'
  speaking?: { evaluation: SpeakingEvaluation; transcript: ExaminerTurn[]; sessionKey?: string }
  completedAt: string
  testId: string
  result?: TestResult
  summary?: string
  review?: { label: string; response: string; feedback?: string; improvedVersion?: string; writing?: Pick<WritingEvaluation, 'overallBand' | 'errors'> & Partial<Pick<WritingEvaluation, 'taskAchievement' | 'coherenceCohesion' | 'lexicalResource' | 'grammaticalRange'>>; writingTask?: WritingTask }[]
}

const RESULT_STORAGE_KEY = 'smarttest:full-mock-results:v1'
type FullMockResults = Record<string, Partial<Record<MockSectionKey, FullMockSectionResult>>>
const SECTION_KEYS = ['listening', 'reading', 'writing', 'speaking'] as const

export function calculateFullMockOverallBand(results: Partial<Record<MockSectionKey, FullMockSectionResult>>): number | null {
  const bands: number[] = []
  for (const key of SECTION_KEYS) {
    const result = results[key]
    if (!result || result.assessmentStatus === 'pending' || !Number.isFinite(result.band) || result.band < 0 || result.band > 9) return null
    bands.push(result.band)
  }
  // IELTS: .25 rounds up to .5 and .75 rounds up to the next whole band.
  return Math.round(bands.reduce((sum, band) => sum + band, 0) / MOCK_SECTION_COUNT * 2) / 2
}
export type FullMockAttempt = {
  mockId: string
  completedAt: string
  overallBand: number | null
  sections: Partial<Record<MockSectionKey, FullMockSectionResult>>
  archived: boolean
}

export function getFullMockAttempts(owner?: string): FullMockAttempt[] {
  const storage = accountStorageFor(owner)
  return getFullMockHistoryCatalog().flatMap(mock => {
    let history: FullMockAttempt[] = []
    try {
      const parsed = JSON.parse(storage.getItem(`smarttest:full-mock-history:v1:${mock.id}`) ?? '[]')
      if (Array.isArray(parsed)) history = parsed.filter(entry => entry && typeof entry.completedAt === 'string'
        && mock.sections.every(section => Number.isFinite(entry.sections?.[section.key]?.band)
          && entry.sections[section.key].band >= 0 && entry.sections[section.key].band <= 9))
        .map(entry => ({ ...entry, overallBand: calculateFullMockOverallBand(entry.sections), mockId: mock.id, archived: true }))
    } catch { /* One damaged archive must not hide other mocks. */ }
    const sections = getFullMockResults(mock.id, owner)
    if (mock.sections.every(section => sections[section.key])) {
      const values = Object.values(sections)
      const overallBand = calculateFullMockOverallBand(sections)
      const dates = values.map(result => result.completedAt).sort()
      history.push({ mockId: mock.id, completedAt: dates[dates.length - 1], overallBand, sections, archived: false })
    }
    return history
  }).sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))
}

let resultsCache: { raw: string; value: FullMockResults } | undefined

function readResults(userId?: string): FullMockResults {
  if (typeof window === 'undefined') return {}
  try {
    const storage = userId === undefined ? accountStorage : accountStorageFor(userId)
    const raw = storage.getItem(RESULT_STORAGE_KEY) ?? '{}'
    if (resultsCache?.raw !== raw) {
      const parsed = JSON.parse(raw)
      resultsCache = { raw, value: parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as FullMockResults : {} }
    }
    return { ...resultsCache.value }
  } catch { return {} }
}

export function getFullMockResults(mockId: string, userId?: string): Partial<Record<MockSectionKey, FullMockSectionResult>> {
  const results = { ...readResults(userId)[mockId] }
  for (const key of Object.keys(results)) {
    const result = results[key as MockSectionKey]
    if (!isMockSectionKey(key) || !result || !Number.isFinite(result.band) || result.band < 0 || result.band > 9) delete results[key as MockSectionKey]
  }
  const reading = results.reading
  if (reading?.result && Object.keys(reading.result.answers ?? {}).some(id => readingEvidenceKeyConflicts[id])) {
    const test = resolveIeltsTestById(reading.testId)
    if (test?.module === 'Reading') {
      const activeIds = reading.result.detailedBreakdown?.activeSectionIds
      const sections = test.sections.filter(section => !activeIds?.length || activeIds.includes(section.id))
      const analysis = evaluateReadingAnswers(sections, reading.result.answers)
      const band = analysis.summary.correctAnswers === reading.result.correctAnswers ? reading.band
        : calculateBandScore(analysis.summary.correctAnswers, analysis.summary.totalQuestions - analysis.summary.skippedAnswers)
      results.reading = { ...reading, band, result: {
        ...reading.result, score: band, correctAnswers: analysis.summary.correctAnswers, totalQuestions: analysis.summary.totalQuestions,
        detailedBreakdown: { ...reading.result.detailedBreakdown, activeSectionIds: sections.map(section => section.id), readingAnalysis: analysis },
      } }
    }
  }
  // Repair previously saved, entirely unanswered objective papers as well as
  // new submissions. A blank paper must not inflate the overall mock band.
  for (const key of ['listening', 'reading'] as const) {
    const saved = results[key]
    if (!saved?.result || saved.result.correctAnswers !== 0) continue
    const answered = Object.values(saved.result.answers ?? {}).some((value) =>
      (Array.isArray(value) ? value : [value]).some((entry) => String(entry ?? '').trim().length > 0),
    )
    if (!answered) results[key] = { ...saved, band: 0, result: { ...saved.result, score: 0 } }
  }
  return results
}

export function saveFullMockSectionResult(mockId: string, section: MockSectionKey, result: FullMockSectionResult): void {
  if (!getFullMockById(mockId) || !Number.isFinite(result.band) || result.band < 0 || result.band > 9) return
  const store = readResults()
  if (result.result) result = { ...result, result: compactIeltsResult(result.result) }
  try {
    accountStorage.setItem(RESULT_STORAGE_KEY, JSON.stringify({
      ...store,
      [mockId]: { ...store[mockId], [section]: result },
    }))
    markFullMockSectionComplete(mockId, section)
    if (getFullMockCompletedSections(mockId).length === MOCK_SECTION_COUNT) reportCompletedExam(`mock:ielts:${mockId}`, 'IELTS Full Mock')
    window.dispatchEvent(new CustomEvent(FULL_MOCK_PROGRESS_EVENT))
  } catch { /* Keep the exam flow usable if browser storage is full. */ }
}

export function getFullMockOverallBand(mockId: string): number | null {
  return calculateFullMockOverallBand(getFullMockResults(mockId))
}

/** Keep the completed attempt before opening a fresh, isolated mock session. */
export function retakeFullMock(mockId: string): boolean {
  const mock = getFullMockById(mockId)
  if (!mock?.fullyReady || getFullMockCompletedSections(mockId).length !== MOCK_SECTION_COUNT) return false
  const owner = useAuthStore.getState().user?.id ?? 'guest'
  const store = readResults()
  const historyKey = `smarttest:full-mock-history:v1:${mockId}`
  try {
    const history = JSON.parse(accountStorage.getItem(historyKey) ?? '[]')
    accountStorage.setItem(historyKey, JSON.stringify([
      ...(Array.isArray(history) ? history : []),
      { completedAt: new Date().toISOString(), overallBand: getFullMockOverallBand(mockId), sections: getFullMockResults(mockId), mode: getFullMockMode(mockId) },
    ]))
    setFullMockMode(mockId, null)
    for (const section of mock.sections) {
      const testId = section.launchPath?.split('/').pop()
      accountStorage.removeItem(`profai:full-mock:intro:v1:${mockId}:${section.key}`)
      const sessionKey = store[mockId]?.[section.key]?.speaking?.sessionKey
      if (sessionKey) accountStorage.removeItem(sessionKey)
      if (section.key === 'listening' || section.key === 'reading') {
        const key = `ielts_test_session_${testId}:mock:${mockId}`
        accountStorage.removeItem(key)
        accountStorage.removeItem(`${key}:paper`)
      }
      if (section.key === 'writing') {
        const key = `profai:writing:draft:${owner}:${testId}:mock:${mockId}`
        for (const suffix of ['', ':session', ':session:paper']) accountStorage.removeItem(key + suffix)
      }
    }
    delete store[mockId]
    accountStorage.setItem(RESULT_STORAGE_KEY, JSON.stringify(store))
    const progress = readProgressStore()
    delete progress[mockId]
    writeProgressStore(progress)
    return true
  } catch { return false }
}

// Exam mode runs the four sections back to back and reveals scores after the
// last one. Practice mode lets the candidate take sections in any order and
// shows each section's band as soon as it is finished.
export type FullMockMode = 'exam' | 'practice'
const MODE_STORAGE_KEY = 'smarttest:full-mock-mode:v1'

function readModes(userId?: string): Record<string, FullMockMode> {
  if (typeof window === 'undefined') return {}
  try {
    const storage = userId === undefined ? accountStorage : accountStorageFor(userId)
    const parsed = JSON.parse(storage.getItem(MODE_STORAGE_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch { return {} }
}

/** The chosen mode, or null before the candidate has chosen one. */
export function getFullMockChosenMode(mockId: string, userId?: string): FullMockMode | null {
  const mode = readModes(userId)[mockId]
  return mode === 'exam' || mode === 'practice' ? mode : null
}

/** Older attempts were started before modes existed and followed exam rules. */
export function getFullMockMode(mockId: string, userId?: string): FullMockMode {
  return getFullMockChosenMode(mockId, userId) ?? 'exam'
}

export function setFullMockMode(mockId: string, mode: FullMockMode | null): void {
  if (typeof window === 'undefined' || !getFullMockById(mockId)) return
  const modes = readModes()
  if (mode) modes[mockId] = mode
  else delete modes[mockId]
  try {
    accountStorage.setItem(MODE_STORAGE_KEY, JSON.stringify(modes))
    window.dispatchEvent(new CustomEvent(FULL_MOCK_PROGRESS_EVENT))
  } catch { /* The mock still runs with exam rules if storage is full. */ }
}

/** Where a runner goes after a section is submitted: the mock page asks before the next one. */
export function fullMockAfterSection(mockId: string, section: MockSectionKey, from?: string) {
  return { path: `/mock/ielts/${mockId}`, state: { from: from ?? 'mock', completedSection: section } }
}

export type FullMockResultGroup = {
  mockId: string
  index: number
  mode: FullMockMode
  completedAt: string
  overallBand: number | null
  sections: Partial<Record<MockSectionKey, FullMockSectionResult>>
  complete: boolean
  archived: boolean
}

/** Every finished or started mock attempt, for the My Results page. */
export function getFullMockResultGroups(owner?: string): FullMockResultGroup[] {
  const storage = accountStorageFor(owner)
  return getFullMockHistoryCatalog().flatMap(mock => {
    const groups: FullMockResultGroup[] = []
    try {
      const parsed = JSON.parse(storage.getItem(`smarttest:full-mock-history:v1:${mock.id}`) ?? '[]')
      if (Array.isArray(parsed)) for (const entry of parsed) {
        if (!entry || typeof entry.completedAt !== 'string' || !entry.sections || typeof entry.sections !== 'object') continue
        groups.push({ mockId: mock.id, index: mock.index, mode: entry.mode === 'practice' ? 'practice' : 'exam', completedAt: entry.completedAt,
          overallBand: calculateFullMockOverallBand(entry.sections), sections: entry.sections, complete: true, archived: true })
      }
    } catch { /* One damaged archive must not hide other mocks. */ }
    const sections = getFullMockResults(mock.id, owner)
    const dates = Object.values(sections).map(result => result.completedAt).filter(Boolean).sort()
    if (dates.length) {
      const complete = mock.sections.every(section => sections[section.key])
      groups.push({ mockId: mock.id, index: mock.index, mode: getFullMockMode(mock.id, owner), completedAt: dates[dates.length - 1],
        overallBand: complete ? calculateFullMockOverallBand(sections) : null, sections, complete, archived: false })
    }
    return groups
  })
}

export function getNextFullMockSection(mockId: string, section: MockSectionKey): MockSection | null {
  const mock = getFullMockById(mockId)
  const index = mock?.sections.findIndex((entry) => entry.key === section) ?? -1
  return index >= 0 ? mock?.sections[index + 1] ?? null : null
}

/** Always resume the first unfinished section, including gaps in older progress. */
export function getFullMockPendingSection(mockId: string): MockSection | null {
  const completed = new Set(getFullMockCompletedSections(mockId))
  return getFullMockById(mockId)?.sections.find((section) => section.available && !completed.has(section.key)) ?? null
}

export function fullMockLaunchState(mockId: string, section: MockSectionKey, from?: string) {
  return {
    entry: 'mock-ielts', from: from ?? 'mock',
    mock: { id: mockId, section },
    autoStart: true, timerEnabled: true,
  }
}

/** Prevent a stale history entry from starting or completing the wrong section. */
export function getFullMockSectionRedirect(mockId: string, section: MockSectionKey, pathname: string): string | null {
  const mock = getFullMockById(mockId)
  if (!mock) return '/mock/ielts'
  if (getFullMockMode(mockId) === 'practice') {
    const target = mock.sections.find(entry => entry.key === section)
    const done = getFullMockCompletedSections(mockId).includes(section)
    return target?.available && !done && target.launchPath === pathname ? null : `/mock/ielts/${mockId}`
  }
  const completed = new Set(getFullMockCompletedSections(mockId))
  // A full exam cannot skip a withdrawn/missing paper. Existing completed
  // papers still count so older attempts can finish their remaining sections.
  if (mock.sections.some(entry => !entry.available && !completed.has(entry.key))) return `/mock/ielts/${mockId}`
  const pending = getFullMockPendingSection(mockId)
  if (pending?.key === section && pending.launchPath === pathname) return null
  return pending?.launchPath ?? `/mock/ielts/${mockId}`
}
