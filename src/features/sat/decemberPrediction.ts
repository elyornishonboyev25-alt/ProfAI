import type { SATTestDefinition } from './catalog'

export const DECEMBER_PREDICTION_START = Date.parse('2026-12-01T00:00:00+05:00')
// Inclusive of December 5 in the audience's timezone, Asia/Tashkent.
export const DECEMBER_PREDICTION_END = Date.parse('2026-12-06T00:00:00+05:00')
export const DECEMBER_PREDICTION_CAMPAIGN = 'sat-december-prediction-2026-v1'

export function decemberPredictionInvitationActive(now = Date.now()) {
  return now >= DECEMBER_PREDICTION_START && now < DECEMBER_PREDICTION_END
}

export function isDecemberPrediction(test: Pick<SATTestDefinition, 'collection'>) {
  return test.collection === 'december-prediction'
}

/** Named collections keep their title in full, subject practice and saved results. */
export function satCatalogTitle(test: SATTestDefinition, section?: string | null) {
  if (test.collection) {
    const title = test.title.replace(/ · (?:Math|Reading & Writing)$/, '')
    return section ? `${title} · ${section === 'math' ? 'Math' : 'Reading & Writing'}` : title
  }
  return `${section === 'math' ? 'Math' : section ? 'Reading & Writing' : 'Full Mock'} ${test.mockId}`
}
