export const LEARNER_ACTIVITY_OWNER = 'elyornishonboyev000@gmail.com'
export const LEARNER_ACTIVITY_PREFIX = 'learning-activity:v1:'

export function hasLearnerActivityAccess(email?: string | null) {
  return email?.trim().toLowerCase() === LEARNER_ACTIVITY_OWNER
}

export type LearningVisit = {
  id: string
  category: string
  title: string
  path: string
  startedAt: string
  updatedAt: string
  durationSec: number
  timing: 'page' | 'playback'
}

export function learningCategory(path: string): string | null {
  if (path.startsWith('/articles/')) return 'articles'
  if (path === '/podcast') return 'podcast'
  if (path.startsWith('/ai-tutor')) return 'ai'
  if (/speaking|community/.test(path)) return 'speaking'
  if (/^\/(ielts|sat|test|tests|mock|writing-lab)/.test(path)) return 'tests'
  if (path.startsWith('/vocabulary')) return 'vocabulary'
  if (path.startsWith('/shadowing')) return 'shadowing'
  return null
}
