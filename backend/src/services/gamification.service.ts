import { performanceShare, LINEAR_SHARE } from './testReward.js'
import { Difficulty } from '@prisma/client'
import { resolveLevelFromXp } from '../config/levelConfig.js'
import { isSameUtcDay, startOfUtcDay } from '../utils/date.js'

type StreakInput = {
  lastActiveDate: Date | null
  currentStreak: number
  longestStreak: number
  now: Date
}

type StreakOutput = {
  currentStreak: number
  longestStreak: number
  lastActiveDate: Date
}

// Base rewards before the streak and perfect-score bonuses.
export const MAX_XP_BY_DIFFICULTY: Record<Difficulty, number> = {
  EASY: 40,
  MEDIUM: 70,
  HARD: 100,
}

/** Small streak kicker capped at +20% — keeps daily players ahead, never dominates. */
const STREAK_BONUS_PER_DAY = 0.025 // +2.5% per streak day
const STREAK_BONUS_MAX = 0.2 // hard cap +20%

/** Tiny perfect-run kicker: rewards exact 100% with a +10% flourish. */
const PERFECT_BONUS = 0.1

export const TEST_XP_POLICY = {
  difficultyCaps: MAX_XP_BY_DIFFICULTY,
  accuracyExponent: 2,
  linearShare: LINEAR_SHARE,
  streakBonusPerDay: STREAK_BONUS_PER_DAY,
  maximumStreakBonus: STREAK_BONUS_MAX,
  perfectScoreBonus: PERFECT_BONUS,
  formula: 'round(cap × (0.4 × (accuracy / 100) + 0.6 × (accuracy / 100)^2) × (1 + streakBonus + perfectBonus))',
} as const

export function computeStreak(input: StreakInput): StreakOutput {
  const today = startOfUtcDay(input.now)

  if (!input.lastActiveDate) {
    return {
      currentStreak: 1,
      longestStreak: Math.max(1, input.longestStreak),
      lastActiveDate: today,
    }
  }

  const lastDate = startOfUtcDay(input.lastActiveDate)

  if (isSameUtcDay(lastDate, today)) {
    return {
      currentStreak: input.currentStreak,
      longestStreak: input.longestStreak,
      lastActiveDate: lastDate,
    }
  }

  const dayDiff = Math.round((today.getTime() - lastDate.getTime()) / (24 * 60 * 60 * 1000))
  const currentStreak = dayDiff === 1 ? input.currentStreak + 1 : 1
  const longestStreak = Math.max(input.longestStreak, currentStreak)

  return {
    currentStreak,
    longestStreak,
    lastActiveDate: today,
  }
}

export function calculateXp(input: {
  baseXp?: number
  baseXpOverride?: number | null
  difficulty: Difficulty
  performancePercent: number
  streak: number
  // Legacy positional params kept for back-compat — ignored by the new formula.
  timeBonus?: number
}): number {
  void input.timeBonus

  const cap = Math.max(
    1,
    input.baseXpOverride ?? input.baseXp ?? MAX_XP_BY_DIFFICULTY[input.difficulty],
  )

  const scoreRatio = Math.max(0, Math.min(100, input.performancePercent)) / 100
  const performanceFactor = performanceShare(scoreRatio)

  const streakDays = Math.max(0, Math.floor(input.streak ?? 0))
  const streakBonus = Math.min(STREAK_BONUS_MAX, streakDays * STREAK_BONUS_PER_DAY)
  const perfectBonus = scoreRatio === 1 ? PERFECT_BONUS : 0

  const xp = cap * performanceFactor * (1 + streakBonus + perfectBonus)
  return Math.max(0, Math.round(xp))
}

export function resolveLevelTransition(currentXp: number, gainedXp: number) {
  const levelBefore = resolveLevelFromXp(currentXp)
  const nextXp = currentXp + gainedXp
  const levelAfter = resolveLevelFromXp(nextXp)

  return {
    nextXp,
    levelBefore,
    levelAfter,
    leveledUp: levelAfter > levelBefore,
  }
}
