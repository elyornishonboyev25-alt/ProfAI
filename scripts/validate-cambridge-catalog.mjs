import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { build } from 'esbuild'

const bundle = await build({
  stdin: {
    contents: `export * from './src/utils/cambridgeIelts';
      export { cambridgeIeltsPairs } from './src/data/cambridgeIeltsTests';
      export { getIeltsReadingUnifiedCatalog, getIeltsFullTestCatalog, isAvailableIeltsTrackTest } from './src/utils/ieltsTrackCatalog';
      export { resolveIeltsTestById } from './src/utils/ieltsTestCatalog';`,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, platform: 'node', format: 'cjs',
  define: { 'import.meta.env': '{}' }, loader: { '.png': 'dataurl', '.jpg': 'dataurl' },
})
const module = { exports: {} }
new Function('module', 'exports', bundle.outputFiles[0].text)(module, module.exports)
const catalog = module.exports
catalog.validateCambridgePairs(catalog.cambridgeIeltsPairs)

for (const track of ['reading', 'listening']) {
  const legacy = track === 'reading' ? catalog.getIeltsReadingUnifiedCatalog() : catalog.getIeltsFullTestCatalog(track)
  const { entries, replacedIds } = catalog.buildCambridgeTrackCatalog(track, legacy, catalog.cambridgeIeltsPairs, catalog.resolveIeltsTestById)
  const legacyQuestionIds = new Set(legacy.flatMap(entry => catalog.resolveIeltsTestById(entry.testId)?.sections.flatMap(section => section.questions.map(question => question.id)) ?? []))
  const ids = new Set()
  const existingWholeDuplicates = []
  for (let left = 0; left < legacy.length; left++) for (let right = left + 1; right < legacy.length; right++) {
    const a = catalog.resolveIeltsTestById(legacy[left].testId), b = catalog.resolveIeltsTestById(legacy[right].testId)
    if (a && b && catalog.areWholeIeltsTestsEqual(a, b)) existingWholeDuplicates.push([a.id, b.id])
  }
  for (const entry of entries) {
    assert.ok(!ids.has(entry.testId), `Duplicate catalog ID ${entry.testId}`)
    ids.add(entry.testId)
    assert.ok(existsSync(`public/assets/test-library/${track}/${entry.coverNumber}.webp`), `${entry.testId}: missing cover`)
    if (!entry.cambridge) continue
    const paper = catalog.resolveIeltsTestById(entry.testId)
    assert.ok(paper && catalog.isAvailableIeltsTrackTest(track, entry.testId), `${entry.testId}: runner cannot open paper`)
    assert.equal(entry.index, catalog.getCambridgeTestNumber(entry.cambridge))
    for (const question of paper.sections.flatMap(section => section.questions)) {
      assert.ok(!legacyQuestionIds.has(question.id), `${entry.testId}: existing answer ID reused`)
    }
    const audio = paper.continuousAudioUrl ? [paper.continuousAudioUrl] : paper.sections.map(section => section.audioUrl)
    if (track === 'listening') for (const path of audio) {
      assert.ok(path?.startsWith('/') && existsSync(`public${path}`), `${entry.testId}: missing local audio ${path}`)
    }
  }
  // A replacement affects discovery only; submitted answers and archived reviews keep their IDs.
  for (const id of replacedIds) assert.ok(catalog.resolveIeltsTestById(id), `Lost archived paper ${id}`)
  console.log(`${track}: ${catalog.cambridgeIeltsPairs.length}/${catalog.CAMBRIDGE_TEST_COUNT} Cambridge tests ready; ${legacy.length} existing entries; ${replacedIds.length} complete duplicates replaced.`)
  console.log(`  Existing complete-paper duplicate matches: ${existingWholeDuplicates.length}`)
  for (const id of replacedIds) console.log(`  Complete duplicate: ${id}`)
}
if (!catalog.cambridgeIeltsPairs.length) console.log('Cambridge content is pending supplied PDFs, answer keys and matching audio. No existing tests have been removed.')
