import { getSATReviewTests, getSATSectionTest, resolveSATTest, type SATTestDefinition } from './catalog'
import { loadSATAttempt, loadSATAttemptHistory, type SATAttemptHistoryEntry } from './attemptStorage'
import { getSATSessionTest } from './sessionTest'
import { scoreSATModules, type SATSection } from './practiceTest4'

/** Show the subject that was practised instead of attaching it to a full SAT score. */
export function getSATCatalogEntries(mockId: number, history: SATAttemptHistoryEntry[] = loadSATAttemptHistory(), versions = getSATReviewTests()) {
  const entry = (section?: SATSection) => {
    const current = getSATSectionTest(mockId, section)
    const test = getSATSessionTest(mockId, section)
    const attempt = loadSATAttempt(test.id)
    const papers = versions.filter(paper => paper.mockId === mockId && (section
      ? paper.modules.length === 2 && paper.modules.every(module => module.section === section)
      : paper.modules.length === 4))
    const submitted = [...history.map(item => item.attempt), ...papers.flatMap(paper => {
      const saved = loadSATAttempt(paper.id)
      return saved ? [saved] : []
    })].filter(saved => saved.status === 'submitted' && papers.some(paper => paper.id === saved.testId))
      .sort((a, b) => (b.submittedAt ?? b.updatedAt) - (a.submittedAt ?? a.updatedAt))
    const previous = submitted[0]
    const source = previous && papers.find(paper => paper.id === previous.testId)
    const paper: SATTestDefinition | undefined = source && previous ? resolveSATTest(source, previous) : undefined
    const report = paper && previous ? scoreSATModules(paper.modules, previous.answers) : undefined
    const range = section === 'math' ? report?.mathRange : report?.readingWritingRange
    const score = section && range ? Math.round((range[0] + range[1]) / 20) * 10 : report?.midpoint
    return { key: `${mockId}:${section ?? 'full'}`, section, current, test, attempt, previous, paper, report, score, maximum: section ? 800 : 1600, active: attempt?.status === 'active', completed: Boolean(previous) }
  }
  const full = entry()
  const subjects = (['reading-writing', 'math'] as const).map(entry).filter(row => row.active || row.completed)
  if (!subjects.length) return [full]
  const latestSubjectAt = Math.max(...subjects.map(row => Math.max(
    row.previous?.submittedAt ?? row.previous?.updatedAt ?? 0, row.active ? row.attempt!.updatedAt : 0,
  )))
  // A genuinely newer full completion takes precedence over older subject work.
  // Merely opening a full mock must not turn Math practice into a full result.
  if ((full.previous?.submittedAt ?? full.previous?.updatedAt ?? 0) > latestSubjectAt) return [full]
  const continuingFull = full.active && Object.values(full.attempt?.answers ?? {}).some(answer => answer.trim())
  return [...(continuingFull ? [full] : []), ...subjects]
}
