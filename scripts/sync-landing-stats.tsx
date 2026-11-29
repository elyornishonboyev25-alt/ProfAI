// Refresh the small landing snapshot without shipping the exam banks to public visitors.
// Run: node scripts/test-listening-parts-ui.mjs scripts/sync-landing-stats.tsx
import { writeFileSync } from 'node:fs'
import { TOTAL_FULL_MOCKS } from '../src/utils/ieltsMockCatalog'
import { SAT_TEST_CATALOG, isSATTestComplete } from '../src/features/sat/catalog'
import { universities } from '../src/data/admission/universities'
import { lessons } from '../src/data/admission/lessons'
import { vocabularyCollections } from '../src/data/vocabularyCollections'
import { PODCAST_EPISODES } from '../src/data/podcasts'
import { getIeltsFullTestCatalog, getIeltsReadingUnifiedCatalog, isAvailableIeltsTrackTest } from '../src/utils/ieltsTrackCatalog'
import { getWritingFullTestCatalog } from '../src/data/writingTestData'
import { getIeltsSpeakingFullMockCatalog } from '../src/utils/ieltsSpeakingCatalog'

export function run() {
  const entries = [...vocabularyCollections.ielts.flatMap(book => book.tests.filter(test => test.available !== false).flatMap(test => test.sections.flatMap(section => section.entries))), ...vocabularyCollections.sat.flatMap(pack => pack.sections.flatMap(section => section.entries))]
  const counts = {
    ieltsFullMocks: TOTAL_FULL_MOCKS,
    satFullMocks: Object.values(SAT_TEST_CATALOG).filter(isSATTestComplete).length,
    vocabularyTerms: new Set(entries.map(entry => entry.term.trim().toLowerCase())).size,
    universities: universities.length,
    podcastEpisodes: PODCAST_EPISODES.length,
    admissionLessons: lessons.length,
  }
  console.log(JSON.stringify({ ...counts, vocabularyEntries: entries.length, tracks: {
    listening: getIeltsFullTestCatalog('listening').filter(e => isAvailableIeltsTrackTest('listening', e.testId)).length,
    reading: getIeltsReadingUnifiedCatalog().filter(e => isAvailableIeltsTrackTest('reading', e.testId)).length,
    writing: getWritingFullTestCatalog().filter(e => e.available).length,
    speaking: getIeltsSpeakingFullMockCatalog().filter(e => e.available).length,
  } }, null, 2))
  writeFileSync('src/components/landing/catalogStats.json', JSON.stringify(counts, null, 2) + '\n')
}
