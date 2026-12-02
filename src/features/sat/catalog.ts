import {
  SAT_PRACTICE_TEST_4,
  SAT_PRACTICE_TEST_4_MODULES,
  type SATModule,
  type SATModuleId,
  type SATSection,
  type SATAttempt,
  resolveSATModules,
} from './practiceTest4'
import { ADAPTIVE_SAT_TESTS } from './adaptiveCatalog'
import { DECEMBER_SAT_TESTS, refreshDecemberSATPresentation } from './december2026'
import { SAT_PAPER_17, SAT_PAPER_17_MODULES } from './paper17'
import {
  SAT_DECEMBER_2025_INTL,
  SAT_DECEMBER_2025_INTL_MODULES,
} from './december2025Intl'
import { SAT_MAY_2026_INTL, SAT_MAY_2026_INTL_MODULES } from './may2026Intl'
import { SAT_JUNE_2026_INTL, SAT_JUNE_2026_INTL_MODULES } from './june2026Intl'
import { SAT_JUNE_2026_US } from './june2026Us'
import { SAT_MAY_2026_US, SAT_MAY_2026_US_LEGACY } from './may2026Us'
import { SAT_QUESTION_BANK_LEGACY_TESTS, SAT_QUESTION_BANK_TESTS } from './questionBank'
import {
  SAT_NOVEMBER_2025_INTL,
  SAT_NOVEMBER_2025_INTL_MODULES,
} from './november2025Intl'
import {
  SAT_OCTOBER_2025_INTL,
  SAT_OCTOBER_2025_INTL_MODULES,
} from './october2025Intl'

export type SATTestDefinition = {
  mockId: number
  id: string
  title: string
  subtitle: string
  questionCount: number
  totalDurationSeconds: number
  modules: SATModule[]
  badge: string
  difficulty: 'Easy' | 'Medium' | 'Hard'
  collection?: 'december-prediction' | 'dsatuz-challenge'
  missingModuleIds?: readonly SATModuleId[]
}

export const LEGACY_SAT_TEST_CATALOG: Record<number, SATTestDefinition> = {
  1: {
    mockId: 1,
    ...SAT_PRACTICE_TEST_4,
    modules: SAT_PRACTICE_TEST_4_MODULES,
    badge: 'College Board Practice Test 1',
    difficulty: 'Hard',
  },
  2: {
    mockId: 2,
    ...SAT_PAPER_17,
    modules: SAT_PAPER_17_MODULES,
    badge: 'Free Test · Practice Test 2',
    difficulty: 'Medium',
  },
  3: {
    mockId: 3,
    ...SAT_DECEMBER_2025_INTL,
    modules: SAT_DECEMBER_2025_INTL_MODULES,
    badge: 'December 2025 International · Version 1',
    difficulty: 'Easy',
  },
  4: {
    mockId: 4,
    ...SAT_MAY_2026_INTL,
    modules: SAT_MAY_2026_INTL_MODULES,
    badge: 'May 2026 International · Version 1',
    difficulty: 'Medium',
  },
  5: {
    mockId: 5,
    ...SAT_NOVEMBER_2025_INTL,
    modules: SAT_NOVEMBER_2025_INTL_MODULES,
    badge: 'November 2025 International · Version 1',
    difficulty: 'Medium',
  },
  6: {
    mockId: 6,
    ...SAT_OCTOBER_2025_INTL,
    modules: SAT_OCTOBER_2025_INTL_MODULES,
    badge: 'October 2025 International · Version 1',
    difficulty: 'Medium',
  },
  7: {
    mockId: 7,
    ...SAT_JUNE_2026_INTL,
    modules: SAT_JUNE_2026_INTL_MODULES,
    badge: 'June 2026 International · Version 1',
    difficulty: 'Hard',
  },
  8: {
    mockId: 8,
    ...SAT_JUNE_2026_US,
    badge: 'June 2026 US · Version 1',
    difficulty: 'Medium',
  },
  9: {
    mockId: 9,
    ...SAT_MAY_2026_US,
    badge: 'May 2026 US · Question Bank Math Module 2',
    difficulty: 'Easy',
  },
  ...SAT_QUESTION_BANK_TESTS,
}

export const SAT_TEST_CATALOG: Record<number, SATTestDefinition> = { ...ADAPTIVE_SAT_TESTS, ...DECEMBER_SAT_TESTS }

export function resolveSATTest(test: SATTestDefinition, attempt: SATAttempt): SATTestDefinition {
  const current = refreshDecemberSATPresentation(test)
  return { ...current, modules: resolveSATModules(current.modules, attempt.answers, attempt.adaptiveRoutes) }
}

/** All source questions, including undelivered branches, for the question bank. */
export function satSourceModules(test: SATTestDefinition): SATModule[] {
  return test.modules.flatMap(module => module.adaptive
    ? [module, { ...module, questions: module.adaptive.lower }]
    : [module])
}

export function isSATTestComplete(test: SATTestDefinition): boolean {
  if (test.missingModuleIds?.length) return false
  const readingWriting = test.modules.filter((module) => module.section === 'reading-writing').length
  const math = test.modules.filter((module) => module.section === 'math').length
  return (readingWriting === 2 && math === 2) || (readingWriting === 2 && math === 0) || (math === 2 && readingWriting === 0)
}

export function satAvailabilityNote(test: SATTestDefinition): string | null {
  return isSATTestComplete(test) ? null : 'Math Module 2 is unavailable. Practice the available modules; a full SAT or Math score is not provided.'
}

export function getSATTest(mockId?: string | number): SATTestDefinition {
  const parsed = Number(mockId)
  return SAT_TEST_CATALOG[parsed] ?? SAT_TEST_CATALOG[1]
}

export function hasSATTest(mockId?: string | number): boolean {
  return Boolean(SAT_TEST_CATALOG[Number(mockId)])
}

export function isSATSection(value: string | null | undefined): value is SATSection {
  return value === 'math' || value === 'reading-writing'
}

export function getSATSectionTest(
  mockId?: string | number,
  section?: string | null,
): SATTestDefinition {
  const test = getSATTest(mockId)
  return selectSATSection(test, section)
}

function selectSATSection(test: SATTestDefinition, section?: string | null): SATTestDefinition {
  if (!isSATSection(section)) return test

  const modules = test.modules.filter((module) => module.section === section)
  const sectionTitle = section === 'math' ? 'Math' : 'Reading & Writing'

  return {
    ...test,
    id: `${test.id}-${section}`,
    title: `${test.title} · ${sectionTitle}`,
    subtitle: `${sectionTitle} section practice`,
    questionCount: modules.reduce((total, module) => total + module.questions.length, 0),
    totalDurationSeconds: modules.reduce((total, module) => total + module.durationSeconds, 0),
    modules,
    missingModuleIds: test.missingModuleIds?.filter((id) => section === 'math' ? id.startsWith('math') : id.startsWith('rw')),
    badge: `${test.badge} · ${sectionTitle}`,
  }
}

/** Historical versions remain available for review, without appearing as new mocks. */
export function getSATReviewTests(): SATTestDefinition[] {
  const legacy: SATTestDefinition = {
    mockId: 9, ...SAT_MAY_2026_US_LEGACY,
    badge: 'May 2026 US · Original 76-question version', difficulty: 'Easy',
  }
  return [...Object.values(LEGACY_SAT_TEST_CATALOG), legacy, ...SAT_QUESTION_BANK_LEGACY_TESTS, ...Object.values(SAT_TEST_CATALOG)].flatMap((test) => [
    test, selectSATSection(test, 'math'), selectSATSection(test, 'reading-writing'),
  ])
}
