import { prisma } from '../lib/prisma.js'

export type LearningEntry = {
  id: string; category: string; kind: string; title: string; at: string
  durationSec: number | null; score: number | null; maxScore: number | null
  details: Record<string, string | number | boolean | null>
}
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const number = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? value : null
const seconds = (value: unknown) => Math.max(0, number(value) ?? 0)
const text = (value: unknown, fallback = '') => typeof value === 'string' ? value.slice(0, 250) : fallback
const iso = (value: unknown) => {
  const date = value instanceof Date ? value : new Date(typeof value === 'string' || typeof value === 'number' ? value : NaN)
  return Number.isFinite(date.getTime()) ? date.toISOString() : null
}
function parse(value: string | null): unknown { try { return value ? JSON.parse(value) : null } catch { return null } }
const localDay = (at: string) => new Date(Date.parse(at) + 5 * 3600000).toISOString().slice(0, 10)

export async function loadOwnerLearning(userId: string) {
  const where = { userId }
  const [assessments, attempts, speaking, threads, voice, usage, saved, speakingEvents] = await Promise.all([
    prisma.assessmentResult.findMany({ where, select: { id: true, sourceKey: true, sourceType: true, title: true, skill: true, examType: true, score: true, maxScore: true, accuracy: true, durationSec: true, completedAt: true, breakdown: true } }),
    prisma.testAttempt.findMany({ where, select: { id: true, testId: true, percentage: true, totalQuestions: true, correctAnswers: true, timeSpentSec: true, completedAt: true, test: { select: { title: true, category: true, subjects: true } } } }),
    prisma.speakingSession.findMany({ where, select: { id: true, mode: true, modeLabel: true, overallBand: true, fluencyBand: true, lexicalBand: true, grammarBand: true, pronunciationBand: true, durationSec: true, wordCount: true, createdAt: true } }),
    prisma.aiConversationThread.findMany({ where, select: { id: true, title: true, contextMode: true, createdAt: true, updatedAt: true, _count: { select: { messages: true } } } }),
    prisma.voiceAllowanceSession.findMany({ where, select: { id: true, startedAt: true, endedAt: true, expiresAt: true, leaseExpiresAt: true, reservedSeconds: true, providerCallId: true } }),
    prisma.aiUsageEvent.groupBy({ by: ['purpose', 'status'], where, _count: { _all: true }, _max: { createdAt: true } }),
    prisma.accountLearningData.findMany({ where: { userId, OR: [
      { key: { startsWith: 'learning-activity:v1:' } }, { key: { startsWith: 'smarttest-activity-log-' } },
      { key: { startsWith: 'smarttest-reading-analysis-history-' } }, { key: { startsWith: 'smarttest-writing-analysis-' } }, { key: 'speaking-sessions' },
    ] }, select: { key: true, value: true } }),
    prisma.xpEvent.findMany({ where: { userId, source: 'SPEAKING' }, select: { earnedAt: true, eventKey: true } }),
  ])
  const entries: LearningEntry[] = []
  const keys = new Set<string>()
  const add = (entry: LearningEntry, sourceKey = entry.id) => {
    if (!keys.has(sourceKey)) { entries.push(entry); keys.add(sourceKey) }
  }
  for (const row of assessments) {
    const breakdown = record(row.breakdown)
    // Whole Reading/Listening tests already have a canonical TestAttempt.
    if (row.sourceType === 'IELTS_LOCAL_TEST' && !breakdown.partial && attempts.some(attempt => attempt.completedAt.getTime() === row.completedAt.getTime() && attempt.test.title === row.title)) continue
    const category = /speaking/i.test(row.skill) ? 'speaking' : 'tests'
    add({ id: `assessment:${row.id}`, category, kind: 'result', title: row.title, at: row.completedAt.toISOString(), durationSec: row.durationSec || null, score: row.score, maxScore: row.maxScore,
      details: { exam: row.examType, skill: row.skill, accuracy: row.accuracy, correct: number(breakdown.correct), total: number(breakdown.total), partial: breakdown.partial === true,
        fluency: number(breakdown.fluency), lexical: number(breakdown.lexical), grammar: number(breakdown.grammar), pronunciation: number(breakdown.pronunciation), words: number(breakdown.wordCount) } }, row.sourceKey)
  }
  for (const row of attempts) add({ id: `attempt:${row.id}`, category: 'tests', kind: 'result', title: row.test.title, at: row.completedAt.toISOString(), durationSec: row.timeSpentSec || null, score: row.percentage, maxScore: 100,
    details: { exam: row.test.category, skill: row.test.subjects.join(', '), correct: row.correctAnswers, total: row.totalQuestions } })
  const speakingSources = new Map<string, string[]>()
  for (const event of speakingEvents) {
    const at = event.earnedAt.toISOString()
    speakingSources.set(at, [...(speakingSources.get(at) ?? []), `speaking-${event.eventKey.replace(/^SPEAKING:/, '')}`])
  }
  for (const row of speaking) {
    // Assessed Speaking is also synced to AssessmentResult. Prefer that result
    // and attach the criterion scores instead of counting the session twice.
    const sources = speakingSources.get(row.createdAt.toISOString())
    const source = sources?.length === 1 ? sources[0] : undefined
    const assessment = source ? assessments.find(item => item.sourceKey === source) : undefined
    const existing = assessment ? entries.find(entry => entry.id === `assessment:${assessment.id}`) : undefined
    const details = { fluency: row.fluencyBand, lexical: row.lexicalBand, grammar: row.grammarBand, pronunciation: row.pronunciationBand, words: row.wordCount, mode: row.mode }
    if (existing) { Object.assign(existing.details, details); continue }
    add({ id: `speaking:${row.id}`, category: 'speaking', kind: 'result', title: row.modeLabel, at: row.createdAt.toISOString(), durationSec: row.durationSec || null, score: row.overallBand, maxScore: 9, details }, source)
  }
  for (const row of threads) add({ id: `chat:${row.id}`, category: 'ai', kind: 'chat', title: row.title, at: row.updatedAt.toISOString(), durationSec: null, score: null, maxScore: null,
    details: { messages: row._count.messages, mode: row.contextMode } })
  for (const row of voice) {
    // A reserved allowance alone does not prove that a call connected.
    if (!row.providerCallId) continue
    const end = Math.min(Date.now(), row.endedAt?.getTime() ?? Infinity, row.expiresAt.getTime(), row.leaseExpiresAt?.getTime() ?? Infinity)
    add({ id: `voice:${row.id}`, category: 'ai', kind: 'voice', title: 'Live AI', at: row.startedAt.toISOString(), durationSec: Math.min(row.reservedSeconds, Math.max(0, Math.round((end - row.startedAt.getTime()) / 1000))), score: null, maxScore: null,
      details: { estimated: true, ongoing: !row.endedAt && end >= Date.now() - 1000 } })
  }
  const historicalTime = new Map<string, { at: string; category: string; durationSec: number }>()
  const categories: Record<string, string> = { articles: 'articles', podcast: 'podcast', vocabulary: 'vocabulary', shadowing: 'shadowing', admission: 'other', 'ielts-speaking': 'speaking' }
  for (const row of saved) {
    const value = parse(row.value)
    if (row.key.startsWith('learning-activity:v1:')) {
      for (const raw of Object.values(record(value))) {
        const item = record(raw), at = iso(item.updatedAt)
        if (!at || !text(item.id) || !['tests', 'speaking', 'ai', 'articles', 'podcast', 'vocabulary', 'shadowing'].includes(text(item.category))) continue
        add({ id: `visit:${text(item.id)}`, category: text(item.category), kind: item.timing === 'playback' ? 'playback' : 'visit', title: text(item.title, text(item.path)), at,
          durationSec: Math.min(86400, seconds(item.durationSec)), score: null, maxScore: null, details: { timing: text(item.timing, 'page') } })
      }
    } else if (row.key.startsWith('smarttest-activity-log-')) {
      for (const [day, raw] of Object.entries(record(value))) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue
        const at = iso(`${day}T12:00:00+05:00`)
        if (!at) continue
        for (const [key, minutes] of Object.entries(record(raw))) {
          const category = categories[key] ?? 'tests'
          const id = `${day}:${category}`
          const previous = historicalTime.get(id)
          historicalTime.set(id, { at, category, durationSec: (previous?.durationSec ?? 0) + Math.min(86400, seconds(minutes) * 60) })
        }
      }
    } else if (Array.isArray(value)) {
      for (const raw of value) {
        const item = record(raw), at = iso(item.savedAt ?? item.date)
        if (!at) continue
        const speakingSave = row.key === 'speaking-sessions'
        const writing = row.key.startsWith('smarttest-writing-analysis-')
        const full = record(item.fullTest)
        if (writing && full.id && item.taskType !== 'task1') continue
        const sourceKey = speakingSave ? `speaking-${text(item.id)}` : writing && full.id ? `writing-full-${text(full.id)}-${text(item.attemptKey)}` : text(item.attemptKey)
        if (!sourceKey || keys.has(sourceKey)) continue
        const title = text(item.testTitle ?? item.modeLabel, 'IELTS')
        const existing = entries.find(entry => entry.kind === 'result' && entry.at === at && entry.title === title)
        if (existing) {
          if (!writing && !speakingSave && !item.isPartial && number(item.bandScore) !== null) {
            existing.score = number(item.bandScore); existing.maxScore = 9
          }
          continue
        }
        const score = speakingSave && item.kind === 'live' ? null : number(full.overallBand ?? item.overallBand ?? item.bandScore)
        add({ id: `saved:${sourceKey}`, category: speakingSave ? 'speaking' : 'tests', kind: 'result', title, at,
          durationSec: seconds(item.timeSpent ?? item.durationSec) || null, score: item.isPartial ? null : score, maxScore: score === null || item.isPartial ? null : 9,
          details: { exam: 'IELTS', skill: speakingSave ? 'Speaking' : writing ? 'Writing' : /listening/i.test(title + text(item.testId)) ? 'Listening' : 'Reading', partial: item.isPartial === true, correct: number(item.correctAnswers), total: number(item.totalQuestions), words: number(item.wordCount) } }, sourceKey)
      }
    }
  }
  // Legacy page timers and new detailed visits overlap. Show only the remaining
  // daily time so the same minutes are never added to the timeline twice.
  for (const [key, row] of historicalTime) {
    const detailed = entries.filter(entry => (entry.kind === 'visit' || entry.kind === 'playback') && `${localDay(entry.at)}:${entry.category}` === key).reduce((sum, entry) => sum + (entry.durationSec ?? 0), 0)
    const remaining = Math.max(0, row.durationSec - detailed)
    if (remaining) add({ id: `time:${key}`, category: row.category, kind: 'daily-time', title: row.category, at: row.at, durationSec: remaining, score: null, maxScore: null, details: { timing: 'page', daily: true } })
  }
  return { entries, aiUsage: usage.map(row => ({ purpose: row.purpose, status: row.status, count: row._count._all, lastAt: row._max.createdAt?.toISOString() ?? null })) }
}

export function summarizeLearning(entries: LearningEntry[]) {
  const timeByDayCategory = new Map<string, { page: number; activity: number }>()
  const categories: Record<string, { events: number; durationSec: number }> = {}
  for (const entry of entries) {
    const key = `${localDay(entry.at)}:${entry.category}`
    const time = timeByDayCategory.get(key) ?? { page: 0, activity: 0 }
    if (['visit', 'playback', 'daily-time'].includes(entry.kind)) time.page += entry.durationSec ?? 0
    else time.activity += entry.durationSec ?? 0
    timeByDayCategory.set(key, time)
    categories[entry.category] ??= { events: 0, durationSec: 0 }
    categories[entry.category].events++
  }
  for (const [key, time] of timeByDayCategory) categories[key.split(':')[1]].durationSec += Math.max(time.page, time.activity)
  return { tests: entries.filter(entry => entry.category === 'tests' && entry.kind === 'result').length,
    speaking: entries.filter(entry => entry.category === 'speaking' && entry.kind === 'result').length,
    aiChats: entries.filter(entry => entry.kind === 'chat').length, aiVoice: entries.filter(entry => entry.kind === 'voice').length,
    durationSec: Object.values(categories).reduce((sum, row) => sum + row.durationSec, 0), categories }
}
