import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { build } from 'esbuild'

const bundle = await build({
  stdin: {
    contents: `export * from './src/utils/cambridgeIelts';
      export { cambridgeIeltsPairs, cambridgeReplacedTestIds, findCambridgeIeltsSource } from './src/data/cambridgeIeltsTests';
      export { getIeltsReadingUnifiedCatalog, getIeltsFullTestCatalog, isAvailableIeltsTrackTest } from './src/utils/ieltsTrackCatalog';
      export { resolveIeltsTestById } from './src/utils/ieltsTestCatalog';
      export { evaluateReadingAnswers, checkAnswer } from './src/utils/ieltsUtils';`,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, platform: 'node', format: 'cjs',
  define: { 'import.meta.env': '{}' }, loader: { '.png': 'dataurl', '.jpg': 'dataurl' },
})
const module = { exports: {} }
new Function('module', 'exports', bundle.outputFiles[0].text)(module, module.exports)
const catalog = module.exports
catalog.validateCambridgePairs(catalog.cambridgeIeltsPairs)
const sourcePairs = JSON.parse(readFileSync('src/data/cambridgeIeltsPapers.json', 'utf8'))
const printedKeys = JSON.parse(readFileSync('src/data/cambridgeIeltsAnswerKeys.json', 'utf8'))
const readingPresentation = JSON.parse(readFileSync('src/data/cambridgeReadingPresentation.json', 'utf8')).sections
assert.equal(Object.keys(readingPresentation).length, 132, 'Every Cambridge Reading passage needs native question copy')
const panelKeys = new Set()
// Older app builds and paper snapshots can still reference the immutable source assets.
for (const pair of sourcePairs) for (const skill of ['reading', 'listening']) for (const section of pair[skill].paper.sections) {
  for (const match of (section.sourceQuestionsHtml ?? '').matchAll(/data-cambridge-panel="([^"]+)"/g)) panelKeys.add(match[1])
}
const romans = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x']
function sourceVariants(value) {
  const alternatives = text => {
    const parts = []; let depth = 0, start = 0
    for (let i = 0; i < text.length; i++) {
      if (text[i] === '(') depth++
      else if (text[i] === ')') depth--
      else if ('/|;'.includes(text[i]) && depth === 0) { parts.push(text.slice(start, i)); start = i + 1 }
    }
    return [...parts, text.slice(start)]
  }
  const expand = text => alternatives(text).flatMap(part => {
    const match = /\(([^()]*)\)/.exec(part)
    return match ? ['', ...alternatives(match[1])].flatMap(replacement => expand(part.slice(0, match.index) + replacement + part.slice(match.index + match[0].length))) : [part]
  })
  return [...new Set(expand(value).map(text => text.replace(/\s+/g, ' ').trim()).filter(Boolean))]
}
for (const pair of catalog.cambridgeIeltsPairs) for (const skill of ['reading', 'listening']) {
  const source = pair[skill], paper = source.paper
  const printed = printedKeys[`${source.book}-${source.test}-${skill}`]
  assert.equal(printed.answers.length, 40, `${paper.id}: missing printed answer key`)
  const answers = {}
  for (const section of paper.sections) {
    if (skill === 'reading') {
      const presentation = readingPresentation[section.id]
      assert.ok(presentation?.title?.trim(), `${section.id}: passage title missing`)
      assert.match(presentation.html, /class="cambridge-native-reading"/)
      assert.doesNotMatch(presentation.html, /data-cambridge-panel|<\s*(?:img|image|canvas)\b/i, `${section.id}: question text must use native controls and typography`)
      const boundIds = new Set([...presentation.html.matchAll(/data-source-question="([^"]+)"/g)].map(match => match[1]))
      assert.deepEqual([...boundIds].sort(), section.questions.map(q => q.id).sort(), `${section.id}: native question bindings are incomplete`)
      assert.deepEqual(Object.keys(presentation.questions).sort(), [...boundIds].sort(), `${section.id}: display metadata disagrees with controls`)
      for (const question of section.questions) assert.doesNotMatch(question.text, /^Questions.*answer\s*\d+$/, `${question.id}: placeholder copy remains`)
    } else {
      assert.equal(section.sourceQuestionsHtml, undefined, `${section.id}: Listening must use native question groups`)
      assert.ok(section.groups?.length, `${section.id}: missing native Listening groups`)
      const boundSlots = []
      for (const group of section.groups) {
        assert.ok(group.range.trim() && group.instruction.trim() && group.blocks.length, `${section.id}: incomplete Listening group`)
        const addSegments = segments => boundSlots.push(...segments.filter(segment => typeof segment === 'object').map(segment => segment.blank))
        for (const block of group.blocks) {
          if (block.kind === 'note') addSegments(block.segments)
          if (block.kind === 'flow') for (const box of block.boxes) addSegments(box.segments)
          if (block.kind === 'table') for (const row of block.rows) {
            assert.equal(row.length, block.columns.length, `${section.id}: malformed Listening table`)
            for (const cell of row) addSegments(cell.segments)
          }
          if (block.kind === 'grid') boundSlots.push(...block.rows.map(row => row.blank))
          if (block.kind === 'mcq' || block.kind === 'multi-mcq') {
            assert.ok(block.options.length >= 3 && block.options.every(option => option.trim()), `${section.id}: missing choice text`)
            boundSlots.push(...(block.kind === 'mcq' ? [block.blank] : block.blanks))
          }
          if (block.kind === 'drawing') {
            assert.ok(block.label && block.width > 0 && block.height > 0 && /^[M0-9, z-]+$/.test(block.path), `${section.id}: invalid inline map or plan`)
          }
        }
      }
      const expectedSlots = Array.from({ length: 10 }, (_, index) => section.questions[0].number + index)
      assert.deepEqual(boundSlots.sort((a, b) => a - b), expectedSlots, `${section.id}: native controls must cover each answer slot once`)
      for (const question of section.questions) assert.doesNotMatch(question.text, /^Questions.*answer\s*\d+$/, `${question.id}: placeholder copy remains`)
    }
    const prose = [section.content ?? '', ...(section.paragraphs ?? []).map(item => item.content)].join(' ')
    assert.ok(!/1718867188|LouisQuang|LoulsQuang|irLanguage|AFARINESH|zandienglish|@realexamielts/i.test(prose), `${section.id}: source advertising remains in prose`)
    assert.ok(!/untorgeable|searrien|moressive|wisits|errdangered|conte tale like prac/i.test(prose), `${section.id}: reviewed OCR corruption returned`)
    if (section.showParagraphLabels && section.paragraphs) {
      const labels = section.paragraphs.map(item => item.label).filter(Boolean)
      assert.deepEqual(labels, Array.from({ length: labels.length }, (_, i) => String.fromCharCode(65 + i)), `${section.id}: source paragraph letters are incomplete`)
      assert.ok(section.paragraphs.filter(item => item.label).every(item => item.content.length >= 80), `${section.id}: a source paragraph was reduced to a detached fragment`)
    }
    for (const question of section.questions) {
      const multiple = (question.scoring === 'unordered-slots' || ['five-true-statements', 'drag-drop-summary'].includes(question.type)) && Array.isArray(question.correctAnswer)
      const count = multiple ? question.correctAnswer.length : 1
      const values = Array.from({ length: count }, (_, offset) => {
        const candidates = sourceVariants(printed.answers[question.number + offset - 1]).map(answer => {
          if (question.type === 'matching-headings' && romans.includes(answer) && /^[A-J]$/.test(String(question.correctAnswer))) return String.fromCharCode(65 + romans.indexOf(answer))
          if (question.type === 'drag-drop-summary' && /^[A-K]$/.test(answer)) return (printed.optionLists?.[question.number] ?? question.options)[answer.charCodeAt(0) - 65]
          return answer
        }).filter(Boolean)
        const expected = multiple ? question.correctAnswer[offset] : Array.isArray(question.correctAnswer) ? question.correctAnswer.join(' / ') : question.correctAnswer
        const valid = candidates.filter(candidate => catalog.checkAnswer(candidate, expected, question.options, true) === true)
        assert.ok(valid.length, `${paper.id} Q${question.number + offset}: widget key disagrees with printed source (${printed.answers[question.number + offset - 1]} / ${expected})`)
        return valid.sort((a, b) => a.split(/\s+/).length - b.split(/\s+/).length || a.length - b.length)[0]
      })
      answers[question.id] = multiple ? values : values[0]
    }
  }
  const graded = catalog.evaluateReadingAnswers(paper.sections, answers)
  assert.equal(graded.summary.correctAnswers, 40, `${paper.id}: printed keys must grade 40/40; failed: ${graded.questionResults.filter(q => q.score !== q.maxScore).map(q => q.displayNumber).join(', ')}`)
}
for (const key of panelKeys) {
  const file = `public/assets/cambridge-ielts/panels/${key}.json`
  const bytes = readFileSync(file)
  assert.ok(key.endsWith(createHash('sha256').update(bytes).digest('hex').slice(0, 12)), `${key}: source geometry changed under a saved-attempt key`)
  const panel = JSON.parse(bytes)
  assert.ok(panel.pages.length && panel.pages.every(page => page.width > 0 && page.height > 0 && /^[M0-9, z-]+$/.test(page.path)), `${key}: invalid SVG geometry`)
  assert.ok(!/WRITING\s+TASK\s*[12]\b|SPEAKING\s+PART\s*[123]\b|Listening and Reading Answer Keys|Sample answers for Writing/i.test(panel.transcript), `${key}: unrelated book content leaked into a test`)
  assert.ok(!/1718867188|LouisQuang|LoulsQuang|irLanguage|AFARINESH|zandienglish|@realexamielts/i.test(panel.transcript), `${key}: source advertising remains`)
}
assert.equal(readdirSync('public/assets/cambridge-ielts/panels').filter(name => name.endsWith('.json')).length, panelKeys.size, 'Unused source panels must not ship')
console.log(`Printed keys: ${catalog.cambridgeIeltsPairs.length * 2} papers grade 40/40; ${panelKeys.size} immutable native SVG question panels.`)
console.log('Presentation: 132 native Reading passages and 176 native Listening parts with complete answer bindings.')

for (const track of ['reading', 'listening']) {
  const legacy = track === 'reading' ? catalog.getIeltsReadingUnifiedCatalog() : catalog.getIeltsFullTestCatalog(track)
  const { entries, replacedIds } = catalog.buildCambridgeTrackCatalog(track, legacy, sourcePairs, catalog.resolveIeltsTestById)
  if (track === 'reading') {
    assert.ok(entries.every(entry => !entry.testId.startsWith('cambridge-1-reading-')), 'Retired Cambridge 1 papers must stay out of the active catalog')
    const firstLegacy = entries[catalog.CAMBRIDGE_TEST_COUNT]
    assert.equal(firstLegacy?.testId, 'reading-roadmap-full-1', 'Cambridge IELTS 9 Test 4 must be the first existing paper')
    assert.equal(firstLegacy?.index, 45)
  }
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
    assert.ok(paper, `${entry.testId}: resolver cannot find paper`)
    const pending = catalog.findCambridgeIeltsSource(entry.testId).status === 'needs-audio'
    assert.equal(catalog.isAvailableIeltsTrackTest(track, entry.testId), !pending, `${entry.testId}: availability disagrees with source media`)
    assert.equal(entry.index, catalog.getCambridgeTestNumber(entry.cambridge))
    for (const question of paper.sections.flatMap(section => section.questions)) {
      assert.ok(!legacyQuestionIds.has(question.id), `${entry.testId}: existing answer ID reused`)
    }
    const audio = paper.continuousAudioUrl ? [paper.continuousAudioUrl] : paper.sections.map(section => section.audioUrl)
    if (track === 'listening' && !pending) for (const path of audio) {
      assert.ok(path?.startsWith('/') && existsSync(`public${new URL(path, 'https://ivygoo.com').pathname}`), `${entry.testId}: missing local audio ${path}`)
    }
  }
  // A replacement affects discovery only; submitted answers and archived reviews keep their IDs.
  for (const id of replacedIds) assert.ok(catalog.resolveIeltsTestById(id), `Lost archived paper ${id}`)
  assert.deepEqual([...replacedIds].sort(), [...catalog.cambridgeReplacedTestIds[track]].sort(), 'Replacement manifest must match whole-paper comparison')
  assert.deepEqual(catalog.cambridgeIeltsPairs.map(pair => pair[track].replaces).filter(Boolean).sort(), [...replacedIds].sort(), 'Source aliases must refer only to verified whole-paper replacements')
  const ready = catalog.cambridgeIeltsPairs.filter(pair => pair[track].status !== 'needs-audio').length
  console.log(`${track}: ${ready}/${catalog.CAMBRIDGE_TEST_COUNT} Cambridge tests ready; ${legacy.length} existing entries; ${replacedIds.length} complete duplicates replaced.`)
  console.log(`  Existing complete-paper duplicate matches: ${existingWholeDuplicates.length}`)
  for (const id of replacedIds) console.log(`  Complete duplicate: ${id}`)
}
const sources = JSON.parse(readFileSync('src/data/cambridgeIeltsSources.json', 'utf8'))
const mediaByPaper = new Map()
const mediaPaths = new Set()
for (const media of sources.media) {
  assert.ok(!mediaPaths.has(media.path), `${media.path}: duplicate hosted recording`)
  mediaPaths.add(media.path)
  assert.equal(createHash('sha256').update(readFileSync(`public${media.path}`)).digest('hex'), media.sha256, `${media.paperId}: recording changed`)
  const source = catalog.findCambridgeIeltsSource(media.paperId)
  assert.ok(source && source.status !== 'needs-audio', `${media.paperId}: recording has no available source paper`)
  if (media.part) {
    assert.equal(source.paper.sections[media.part - 1]?.audioUrl, media.playbackUrl, `${media.paperId}: incorrect part audio`)
    const playback = new URL(media.playbackUrl, 'https://ivygoo.com')
    assert.equal(playback.pathname, media.path)
    assert.equal(playback.searchParams.get('v'), media.sha256.slice(0, 12), `${media.path}: playback must use the recording version`)
    assert.ok(media.durationSeconds > 60 && media.durationSeconds < 20 * 60, `${media.path}: invalid part duration`)
    if (media.sourceKind === 'supplied-files') {
      assert.equal(media.sourceBook, source.book, `${media.path}: supplied file belongs to another book`)
      assert.equal(media.sourceArchive, undefined, `${media.path}: loose files must not claim archive provenance`)
      assert.equal(media.sourceFiles?.length, 1, `${media.path}: expected one supplied recording`)
    } else {
      const archive = sources.audioArchives?.find(archive => archive.book === media.sourceArchive)
      assert.ok(archive && archive.book === source.book && /^[a-f0-9]{64}$/.test(archive.sha256), `${media.path}: missing supplied archive provenance`)
    }
    assert.ok(media.sourceFiles?.length && media.sourceFiles.every(file => /^[a-f0-9]{64}$/.test(file.sha256) && file.durationSeconds > 0), `${media.path}: incomplete original track provenance`)
    assert.ok(media.contentVerification?.topic && media.contentVerification.sourceSegmentsChecked === media.sourceFiles.length, `${media.path}: source content comparison missing`)
    const originalDuration = media.sourceFiles.reduce((sum, file) => sum + file.durationSeconds, 0)
    let expectedDuration = originalDuration
    if (media.sourceRange) {
      const { startSeconds, endSeconds, reason } = media.sourceRange
      assert.ok(Number.isFinite(startSeconds) && Number.isFinite(endSeconds) && startSeconds >= 0 && endSeconds > startSeconds && endSeconds <= originalDuration && reason?.trim(), `${media.path}: invalid reviewed source range`)
      expectedDuration = endSeconds - startSeconds
    }
    assert.ok(Math.abs(expectedDuration - media.durationSeconds) < 0.15, `${media.path}: source duration mismatch`)
    if (source.book === 20 || media.contentVerification.verifiedQuestionNumbers) {
      const numbers = Array.from({ length: 10 }, (_, i) => (media.part - 1) * 10 + i + 1)
      assert.deepEqual(media.contentVerification.verifiedQuestionNumbers, numbers, `${media.path}: complete content verification requires every question`)
      assert.deepEqual(media.contentVerification.questionChecks?.map(check => check.number), numbers)
      const printed = printedKeys[`${source.book}-${source.test}-listening`].answers
      for (const check of media.contentVerification.questionChecks) {
        assert.equal(check.printedAnswer, printed[check.number - 1], `${media.path}: verification refers to another answer key`)
        assert.ok(check.evidence?.trim(), `${media.path} Q${check.number}: missing spoken-content evidence`)
      }
    }
  } else assert.equal(source.paper.continuousAudioUrl, media.path)
  const records = mediaByPaper.get(media.paperId) ?? []
  records.push(media)
  mediaByPaper.set(media.paperId, records)
  if (media.existingSourceTestId === 'ielts-listening-33') {
    assert.equal(media.sha256, JSON.parse(readFileSync('public/transcripts/listening/tg-l33-part1.json', 'utf8')).audioSha256, 'Existing verified recording must retain its original audio')
  }
}
for (const { listening } of catalog.cambridgeIeltsPairs) {
  const records = mediaByPaper.get(listening.paper.id) ?? []
  if (listening.status === 'needs-audio') { assert.equal(records.length, 0); continue }
  assert.equal(records.length, listening.paper.continuousAudioUrl ? 1 : 4, `${listening.paper.id}: incomplete audio playlist`)
  const duration = records.reduce((sum, record) => sum + record.durationSeconds, 0)
  assert.ok(duration > 25 * 60 && duration < 50 * 60, `${listening.paper.id}: incomplete total audio duration`)
}
assert.equal(sources.readyListening, mediaByPaper.size, 'Listening readiness must match complete verified recordings')
if (!catalog.cambridgeIeltsPairs.length) console.log('Cambridge content is pending supplied PDFs, answer keys and matching audio. No existing tests have been removed.')
