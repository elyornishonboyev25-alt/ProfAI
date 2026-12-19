import type { DashboardOverview } from '@/types/platform'
import type { DashboardAchievement } from './dashboardMetrics'

function progress(value: number, total: number) {
  const percent = (value / Math.max(1, total)) * 100
  return Math.max(0, Math.min(100, Math.round(Number.isFinite(percent) ? percent : 0)))
}

export function getNextDashboardAchievement(overview: DashboardOverview): DashboardAchievement {
  const attempts = overview.metrics.totalTests
  const streak = overview.metrics.currentStreak
  const weeklyMinutes = Math.round(overview.metrics.weeklyStudySeconds / 60)
  const averageScore = Math.round(overview.metrics.averageScore)
  const milestones: Array<Omit<DashboardAchievement, 'progress'>> = [
    { description: 'Complete your first scored practice', current: attempts, target: 1, unit: 'count' },
    { description: 'Complete 3 scored practice sessions', current: attempts, target: 3, unit: 'count' },
    { description: 'Build a 3-day learning streak', current: streak, target: 3, unit: 'days' },
    { description: 'Study for 5 hours this week', current: weeklyMinutes, target: 300, unit: 'minutes' },
    { description: 'Complete 10 scored practice sessions', current: attempts, target: 10, unit: 'count' },
    { description: 'Build a 7-day learning streak', current: streak, target: 7, unit: 'days' },
    { description: 'Reach a 70% practice average', current: averageScore, target: 70, unit: 'percent' },
    { description: 'Complete 25 scored practice sessions', current: attempts, target: 25, unit: 'count' },
  ]
  const next = milestones.find((milestone) => milestone.current < milestone.target) ?? {
    description: 'Complete 50 scored practice sessions',
    current: attempts,
    target: 50,
    unit: 'count' as const,
  }

  return {
    ...next,
    current: Math.min(next.current, next.target),
    progress: progress(next.current, next.target),
  }
}
