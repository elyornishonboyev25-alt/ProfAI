import type { IELTSTest, Section } from '@/types/ieltsTypes'
import type { IeltsFullTestEntry, IeltsTrackType } from './ieltsTrackCatalog'
import { getQuestionSlotCount } from './ieltsQuestionSlots'

export const CAMBRIDGE_FIRST_BOOK = 11
export const CAMBRIDGE_LAST_BOOK = 21
export const CAMBRIDGE_BOOK_COUNT = CAMBRIDGE_LAST_BOOK - CAMBRIDGE_FIRST_BOOK + 1
export const CAMBRIDGE_TESTS_PER_BOOK = 4
export const CAMBRIDGE_TEST_COUNT = CAMBRIDGE_BOOK_COUNT * CAMBRIDGE_TESTS_PER_BOOK

export type CambridgeCoordinate = { book: number; test: number }
export type CambridgePaper = CambridgeCoordinate & { source: string; paper: IELTSTest; status?: 'needs-audio'; replaces?: string }
export type CambridgeIeltsPair = { reading: CambridgePaper; listening: CambridgePaper }
export type CambridgeCatalogEntry = IeltsFullTestEntry & {
  cambridge?: CambridgeCoordinate
  coverNumber: number
  source?: 'roadmap' | 'library' | 'cambridge'
  totalQuestions?: number
  testType?: 'Academic' | 'General Training'
}

export function getCambridgeTestNumber({ book, test }: CambridgeCoordinate): number {
  if (!Number.isInteger(book) || book < CAMBRIDGE_FIRST_BOOK || book > CAMBRIDGE_LAST_BOOK
    || !Number.isInteger(test) || test < 1 || test > CAMBRIDGE_TESTS_PER_BOOK) {
    throw new Error(`Invalid Cambridge IELTS coordinate: ${book}/${test}`)
  }
  return (book - CAMBRIDGE_FIRST_BOOK) * CAMBRIDGE_TESTS_PER_BOOK + test
}

export const CAMBRIDGE_BOOKS = Array.from({ length: CAMBRIDGE_BOOK_COUNT }, (_, index) => ({
  book: CAMBRIDGE_FIRST_BOOK + index,
  tests: Array.from({ length: CAMBRIDGE_TESTS_PER_BOOK }, (_, test) => ({ book: CAMBRIDGE_FIRST_BOOK + index, test: test + 1 })),
}))

function hasCompleteAnswerSheet(paper: IELTSTest): boolean {
  const partCount = paper.module === 'Reading' ? 3 : paper.module === 'Listening' ? 4 : 0
  if (!partCount || paper.sections.length !== partCount || paper.totalQuestions !== 40) return false
  const slots = paper.sections.flatMap(section => section.questions.flatMap(question =>
    Array.from({ length: getQuestionSlotCount(question) }, (_, offset) => question.number + offset)))
  return slots.length === 40 && slots.every((number, index) => number === index + 1)
    && paper.sections.every(section => section.questions.length > 0 && section.questions.every(question =>
      question.text.trim() && (Array.isArray(question.correctAnswer)
        ? question.correctAnswer.length > 0 && question.correctAnswer.every(answer => answer.trim())
        : question.correctAnswer.trim())))
    && (paper.module !== 'Listening' || paper.sections.every(section =>
      section.questions.reduce((sum, question) => sum + getQuestionSlotCount(question), 0) === 10))
}

/** A pair is published together, under one source book/test coordinate. */
export function validateCambridgePairs(pairs: readonly CambridgeIeltsPair[]): void {
  const numbers = new Set<number>()
  const ids = new Set<string>()
  const questionIds = new Set<string>()
  const published: IELTSTest[] = []
  for (const pair of pairs) {
    const number = getCambridgeTestNumber(pair.reading)
    if (number !== getCambridgeTestNumber(pair.listening)) throw new Error(`Cambridge Test ${number}: Reading/Listening sources differ`)
    if (numbers.has(number)) throw new Error(`Duplicate Cambridge Test ${number}`)
    numbers.add(number)
    for (const track of ['reading', 'listening'] as const) {
      const { paper, source } = pair[track]
      const expectedId = `cambridge-${pair[track].book}-test-${pair[track].test}-${track}`
      if (paper.id !== expectedId || ids.has(paper.id)) throw new Error(`Cambridge Test ${number}: invalid or duplicate ID ${paper.id}`)
      ids.add(paper.id)
      if (!source.trim() || paper.type !== 'Academic' || paper.module.toLowerCase() !== track || !hasCompleteAnswerSheet(paper)) {
        throw new Error(`Cambridge Test ${number}: ${track} needs a source and a complete Academic paper with 40 answer slots`)
      }
      if (track === 'reading' && !paper.sections.every(section => section.content?.trim() || section.paragraphs?.some(paragraph => paragraph.content.trim()) || section.sourcePassageHtml?.trim())) {
        throw new Error(`Cambridge Test ${number}: missing Reading passage`)
      }
      if (track === 'reading' && pair[track].status) throw new Error(`Cambridge Test ${number}: invalid Reading availability`)
      if (track === 'listening' && pair[track].status !== 'needs-audio' && !paper.continuousAudioUrl?.trim() && !paper.sections.every(section => section.audioUrl?.trim())) {
        throw new Error(`Cambridge Test ${number}: missing Listening audio`)
      }
      if (published.some(previous => areWholeIeltsTestsEqual(previous, paper))) throw new Error(`Cambridge Test ${number}: duplicate complete ${track} paper`)
      published.push(paper)
      const sectionIds = new Set(paper.sections.map(section => section.id))
      if (sectionIds.size !== paper.sections.length || sectionIds.has('')) throw new Error(`Cambridge Test ${number}: invalid section IDs`)
      for (const question of paper.sections.flatMap(section => section.questions)) {
        if (!question.id.trim() || questionIds.has(question.id)) throw new Error(`Duplicate or empty Cambridge question ID: ${question.id}`)
        questionIds.add(question.id)
      }
    }
  }
}

const normalize = (value: string | undefined) => (value ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim()

function normalizeQuestionHtml(html: string | undefined, section: Section): string {
  return normalize(html?.replace(/(\s(?:id|for|name|data-source-question|data-source-feedback)=)(["'])(.*?)\2/g,
    (attribute, prefix: string, quote: string, value: string) => {
      const question = section.questions.find(item => value === item.id || value === `question-card-${item.id}` || value.startsWith(`${item.id}-control-`))
      return question ? `${prefix}${quote}${value.replace(question.id, `question-${question.number}`)}${quote}` : attribute
    }))
}

function sectionContent(section: Section) {
  return {
    content: normalize(section.content),
    paragraphs: section.paragraphs?.map(paragraph => ({ label: normalize(paragraph.label), content: normalize(paragraph.content) })) ?? [],
    sourcePassageHtml: normalize(section.sourcePassageHtml),
    sourceQuestionsHtml: normalizeQuestionHtml(section.sourceQuestionsHtml, section),
    visualAidUrl: section.visualAidUrl ?? '',
    groups: section.groups ?? [],
    questions: section.questions.map(question => ({
      number: question.number, type: question.type, text: normalize(question.text),
      options: question.options?.map(normalize) ?? [],
      correctAnswer: Array.isArray(question.correctAnswer) ? question.correctAnswer.map(normalize) : normalize(question.correctAnswer),
      strictAnswerMatch: Boolean(question.strictAnswerMatch),
      scoring: question.scoring,
      instruction: normalize(question.instruction), groupTitle: normalize(question.groupTitle),
    })),
  }
}

/** Conservative comparison: every part, passage, prompt, option and key must agree.
 * IDs and explanatory review notes are deliberately excluded. Uncertain matches stay.
 */
export function areWholeIeltsTestsEqual(left: IELTSTest, right: IELTSTest): boolean {
  return left.module === right.module && left.type === right.type
    && hasCompleteAnswerSheet(left) && hasCompleteAnswerSheet(right)
    && left.sections.every((section, index) =>
      JSON.stringify(sectionContent(section)) === JSON.stringify(sectionContent(right.sections[index]))
      && (!section.audioTranscript || !right.sections[index].audioTranscript
        || normalize(section.audioTranscript) === normalize(right.sections[index].audioTranscript)))
}

export function buildCambridgeTrackCatalog(
  track: IeltsTrackType,
  legacy: readonly IeltsFullTestEntry[],
  pairs: readonly CambridgeIeltsPair[],
  resolve: (id: string) => IELTSTest | null,
): { entries: CambridgeCatalogEntry[]; replacedIds: string[] } {
  validateCambridgePairs(pairs)
  const ordered = [...pairs].sort((a, b) => getCambridgeTestNumber(a.reading) - getCambridgeTestNumber(b.reading))
  const papers = ordered.filter(pair => pair[track].status !== 'needs-audio').map(pair => pair[track].paper)
  const replacedIds: string[] = []
  const remaining = papers.length ? legacy.filter(entry => {
    const paper = resolve(entry.testId)
    if (!paper || !papers.some(candidate => areWholeIeltsTestsEqual(paper, candidate))) return true
    replacedIds.push(entry.testId)
    return false
  }) : [...legacy]
  return { entries: createCambridgeCatalogEntries(track, legacy, pairs, replacedIds, remaining), replacedIds }
}

/** Build-time validation verifies these replacements against the live source
 * objects. Runtime discovery only maps the immutable, verified catalogue.
 */
export function createCambridgeCatalogEntries(
  track: IeltsTrackType,
  legacy: readonly IeltsFullTestEntry[],
  pairs: readonly CambridgeIeltsPair[],
  replacedIds: readonly string[],
  remaining = legacy.filter(entry => !replacedIds.includes(entry.testId)),
): CambridgeCatalogEntry[] {
  const ordered = [...pairs].sort((a, b) => getCambridgeTestNumber(a.reading) - getCambridgeTestNumber(b.reading))
  const label = track === 'reading' ? 'Reading' : 'Listening'
  const earlyCambridgeCovers = track === 'reading' ? legacy.filter(entry => entry.testId.startsWith('cambridge-1-reading-')).length : 0
  const entries: CambridgeCatalogEntry[] = ordered.map(pair => {
    const source = pair[track]
    const index = getCambridgeTestNumber(source)
    return {
      id: source.paper.id, testId: source.paper.id, index, title: `${label} Full Test ${index}`,
      premiumOnly: false, cambridge: { book: source.book, test: source.test }, coverNumber: (index - 1) % 30 + 1,
    }
  })
  entries.push(...remaining.map((entry, offset) => ({
    ...entry,
    index: pairs.length ? CAMBRIDGE_TEST_COUNT + offset + 1 : entry.index,
    title: pairs.length ? `${label} Full Test ${CAMBRIDGE_TEST_COUNT + offset + 1}` : entry.title,
    coverNumber: entry.index - (entry.testId.startsWith('cambridge-1-reading-') ? 0 : earlyCambridgeCovers),
  })))
  return entries
}
