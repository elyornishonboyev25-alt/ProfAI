import { getSATReviewTests, resolveSATTest, type SATTestDefinition } from './catalog'
import { loadSATAttempt, loadSATAttemptHistory, type SATAttemptHistoryEntry } from './attemptStorage'
import { scoreSATModules, type SATAttempt, type SATSection } from './practiceTest4'

export type SATCatalogSectionResult = { section: SATSection; attempt: SATAttempt; paper: SATTestDefinition; score: number; correct: number; total: number }

/** Standalone subjects remain /800 results, never a fabricated full SAT total. */
export function getSATCatalogSectionResults(mockId: number, history: SATAttemptHistoryEntry[] = loadSATAttemptHistory(), versions = getSATReviewTests()): SATCatalogSectionResult[] {
  return (['reading-writing', 'math'] as const).flatMap(section => {
    const papers = versions.filter(test => test.mockId === mockId && test.modules.length === 2 && test.modules.every(module => module.section === section))
    const candidates = [...history.filter(item => item.attempt.status === 'submitted' && papers.some(paper => paper.id === item.attempt.testId)).map(item => item.attempt), ...papers.flatMap(paper => {
      const saved = loadSATAttempt(paper.id)
      return saved?.status === 'submitted' ? [saved] : []
    })].sort((a, b) => (b.submittedAt ?? b.updatedAt ?? b.startedAt) - (a.submittedAt ?? a.updatedAt ?? a.startedAt))
    const attempt = candidates[0]
    const source = attempt && papers.find(paper => paper.id === attempt.testId)
    if (!source) return []
    const paper = resolveSATTest(source, attempt)
    const report = scoreSATModules(paper.modules, attempt.answers)
    const range = section === 'math' ? report.mathRange : report.readingWritingRange
    return [{ section, attempt, paper, score: Math.round((range[0] + range[1]) / 20) * 10, correct: report.correct, total: paper.questionCount }]
  })
}
