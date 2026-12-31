import { z } from 'zod'
import { schedule, type Goals, type StudyTask } from '../utils/studySchedule.js'

export const dayIn = (tz: string, now = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
const between = (later: string, earlier: string) => (Date.parse(later) - Date.parse(earlier)) / 86400000
const band = z.number().min(0).max(9).multipleOf(0.5)
const score = z.number().int().min(400).max(1600).multipleOf(10)
const date = z.string().date().nullable()
export const planInput = z
  .object({
    exam: z.number().int().min(0).max(2),
    band: band.min(4),
    score,
    math: z.number().int().min(200).max(800).multipleOf(10),
    parts: z.array(band).length(4),
    history: z.array(z.number().int().min(0).max(2)).length(2),
    previous: z.tuple([band, score]),
    focus: z.tuple([
      z.array(z.number().int().min(0).max(5)).max(6),
      z.array(z.number().int().min(0).max(3)).max(4),
    ]),
    dates: z.tuple([date, date]),
    tz: z.string().min(1).max(80),
  })
  .refine((g) => {
    try {
      const today = dayIn(g.tz)
      return (
        g.dates.every((d, i) => (g.exam !== 2 && g.exam !== i ? d === null : !!d && d > today)) &&
        (g.exam === 1 || Math.round(g.parts.reduce((a, b) => a + b, 0) / 2) / 2 >= g.band) &&
        (g.exam === 0 || (g.score - g.math >= 200 && g.score - g.math <= 800))
      )
    } catch {
      return false
    }
  }, 'Check target scores and choose future exam dates.')
export const eventInput = z.object({
  resource: z.string().min(1).max(160),
  kind: z.enum(['test', 'pulse', 'words', 'ended']),
  parts: z.array(z.number().int()).max(4).optional(),
  minutes: z.number().int().optional(),
  correct: z.number().int().min(0).max(100).optional(),
  total: z.number().int().min(1).max(100).optional(),
  attempt: z.string().max(180).optional(),
  weak: z.enum(['math', 'reading-writing']).optional(),
  position: z.number().min(0).max(14400).optional(),
  reading: z.boolean().optional(),
})
type Goal = z.infer<typeof planInput>
type Progress = {
  done?: boolean
  ms?: number
  last?: number
  words?: boolean
  attempt?: string
  position?: number
  ranges?: [number, number][]
  read?: boolean
  ended?: boolean
  correct?: number
  total?: number
}
export type Plan = {
  goal: Goal
  start: string
  day: string
  stage: number
  stageStart: string
  wins: number
  promote: boolean
  items: Record<string, Progress>
  satWeak?: string
  nextWeak?: string
}
export function createPlan(goal: Goal, old?: Plan | null): Plan {
  const today = dayIn(goal.tz)
  if (old) {
    rollDay(old, today)
    return { ...old, goal }
  }
  return { goal, start: today, day: today, stage: 0, stageStart: today, wins: 0, promote: false, items: {} }
}
export function rollDay(p: Plan, day = dayIn(p.goal.tz)) {
  if (day <= p.day) return false
  if (p.promote) {
    p.stage++
    p.stageStart = day
    p.wins = 0
    p.promote = false
  }
  if (p.nextWeak) p.satWeak = p.nextWeak
  p.day = day
  p.items = {}
  return true
}
export function snapshot(p: Plan, offset = 0) {
  const g: Goals = {
    ...p.goal,
    stage: p.stage + (offset && p.promote ? 1 : 0),
    stageDays: offset && p.promote ? -1 : between(p.day, p.stageStart),
    dates: p.goal.dates.map((d) => (d ? between(d, p.day) : 0)),
    satWeak: offset ? (p.nextWeak ?? p.satWeak) : p.satWeak,
  }
  const serial = between(p.day, p.start)
  const tasks = schedule(g, offset, serial + offset).map((task) => {
    const progress = offset ? undefined : p.items[task.resource]
    const parent = task.requires && !offset ? p.items[task.requires] : null
    const url = parent?.attempt ? '/sat/results/' + encodeURIComponent(parent.attempt) : task.url
    return {
      ...task,
      url,
      done: !!progress?.done,
      blocked: !!task.requires && !parent?.done,
      correct: progress?.correct,
      total: progress?.total,
    }
  })
  return { g, tasks, serial, wins: p.wins, promote: p.promote }
}
function qualifies(p: Plan, task: StudyTask, correct: number, total: number) {
  if (p.stage >= 5 || task.parts?.length === 3) return false
  if (p.stage === 3) return task.parts?.length === 2 && total >= 24 && total - correct <= 5
  return total >= 12 && correct >= (p.stage < 2 ? 11 : 10)
}
export function record(p: Plan, e: z.infer<typeof eventInput>, now = Date.now()) {
  const task = snapshot(p).tasks.find((t) => t.resource === e.resource)
  if (!task || task.blocked || task.done) return false
  const r: Progress = p.items[e.resource] ?? {}
  if (e.kind === 'test') {
    if (!['reading', 'listening', 'sat', 'math', 'writing', 'speaking'].includes(task.k)) return false
    if (task.k === 'reading' || task.k === 'listening') {
      if (
        !e.total ||
        e.correct === undefined ||
        e.correct > e.total ||
        String(e.parts) !== String(task.parts)
      )
        return false
      if (task.k === 'reading' && task.minutes !== e.minutes) return false
      r.correct = e.correct
      r.total = e.total
      if (task.k === 'reading' && qualifies(p, task, e.correct, e.total) && !p.promote) {
        p.wins++
        p.promote = p.wins >= 3
      }
    }
    if (task.k === 'sat' || task.k === 'math') {
      if (!e.attempt) return false
      r.attempt = e.attempt
      if (e.weak) p.nextWeak = e.weak
    }
    r.done = true
  } else {
    if (task.k === 'vocab' && e.kind === 'words') {
      p.items[e.resource] = { done: true }
      return true
    }
    if (!['article', 'review', 'shadow', 'pod', 'dialog'].includes(task.k)) return false
    if (e.kind === 'words') {
      if (task.k !== 'article') return false
      r.words = true
    } else {
      const elapsed = r.last === undefined ? 0 : now - r.last
      // Interrupted foreground intervals earn no credit. Overlapping tabs share one clock.
      const delta = elapsed > 0 && elapsed <= 25000 ? elapsed : 0
      r.ms = (r.ms || 0) + delta
      r.last = now
      if (task.k === 'article' && e.reading) r.read = true
      if (task.seconds) {
        if (e.position === undefined) return false
        const movement = e.position - (r.position ?? e.position)
        if (delta && movement > 0 && movement <= (delta / 1000) * 2.1 + 1) {
          // Count unique playback intervals. Replaying a short loop must not complete an episode.
          const intervals: [number, number][] = [
            ...(r.ranges || []),
            [r.position!, Math.min(task.seconds, e.position)],
          ]
          r.ranges = []
          for (const interval of intervals.sort((a, b) => a[0] - b[0])) {
            const tail = r.ranges.at(-1)
            if (interval[1] <= interval[0]) continue
            if (tail && interval[0] <= tail[1] + 0.25) tail[1] = Math.max(tail[1], interval[1])
            else if (r.ranges.length < 250) r.ranges.push(interval)
          }
        }
        r.position = e.position
        r.ended = e.kind === 'ended' && e.position >= task.seconds - 4
      }
    }
    r.done = task.seconds
      ? !!r.ended && (r.ranges || []).reduce((sum, [a, b]) => sum + b - a, 0) >= task.seconds * 0.9
      : task.k === 'article'
        ? !!r.read && !!r.words && (r.ms || 0) >= 600000
        : (r.ms || 0) >= 300000
  }
  p.items[e.resource] = r
  return true
}
