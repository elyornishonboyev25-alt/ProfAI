/** Free catalog entries by stable ID. These are not attempt quotas. */
export const FREE_CATALOG_SIZE = 1
export const FREE_SAT_CATALOG_SIZE = 1
// Stable internal IDs of December Prediction 1–3, separate from Full Mock numbers.
export const FREE_SAT_PREDICTION_IDS: readonly string[] = []
export type StudySkill = 'reading' | 'listening' | 'writing' | 'speaking'
export const FREE_STUDY_IDS: Record<StudySkill, readonly string[]> = {
  reading: ['reading-roadmap-full-1'],
  listening: ['ielts-listening-1'],
  writing: ['writing-full-1'],
  speaking: ['speaking-full-1'],
}

function isFreeSatId(id: string): boolean {
  return /^[1-9]\d*$/.test(id) && (Number(id) <= FREE_SAT_CATALOG_SIZE || FREE_SAT_PREDICTION_IDS.includes(id))
}

export function isFreeStudyResource(resource: string): boolean {
  const mock = resource.match(/^mock:(ielts|sat):(.+)$/)
  if (mock) return false
  const test = resource.match(/^test:(reading|listening|writing|speaking|sat):([^:]+)(?::(?:math|reading-writing))?$/)
  if (!test) return false
  if (test[1] === 'sat') return /:(?:math|reading-writing)$/.test(resource) && isFreeSatId(test[2])
  const skill = test[1] as StudySkill
  if (FREE_STUDY_IDS[skill].includes(test[2])) return true
  return false
}

export function remainingPercent(used: number, limit: number | null): number {
  if (limit === null) return 100
  if (limit <= 0) return 0
  return Math.max(0, Math.min(100, Math.round((1 - used / limit) * 100)))
}

// MAX remains the storage/payment identifier so existing purchases stay valid.
export const PLAN_NAMES = { FREE: 'Free', PRO: 'IvyGoo Premium', MAX: 'IvyGoo Premium' } as const
export const VOICE_DAILY_SECONDS = { FREE: 0, PRO: 2 * 60 * 60, MAX: 2 * 60 * 60 } as const
