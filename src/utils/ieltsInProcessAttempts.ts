import { accountStorageFor } from './accountStorage'
import { getQuestionSlotCount } from './ieltsQuestionSlots'
import type { Question } from '@/types/ieltsTypes'
import { getIeltsAttemptResumes, type IeltsAttemptResume } from './ieltsAttemptResume'
import type { InProcessAttempt } from './inProcessAttempts'
import { fullMockLaunchState, getFullMockCatalog, getFullMockCompletedSections, getFullMockPendingSection } from './ieltsMockCatalog'

function parsed(owner: string, key: string) {
  try { return JSON.parse(accountStorageFor(owner).getItem(key) ?? '{}') ?? {} } catch { return {} }
}
function meaningful(value: unknown): boolean {
  if (typeof value === 'string') return !!value.trim()
  if (Array.isArray(value)) return value.some(meaningful)
  if (value && typeof value === 'object') {
    const answer = value as Record<string, unknown>
    return ['answer', 'spoken', 'transcript', 'text', 'response'].some(key => meaningful(answer[key])) || answer.recorded === true
  }
  return false
}
function ieltsMockId(attempt: IeltsAttemptResume): string | undefined {
  return (attempt.state as { mock?: { id?: string } } | null)?.mock?.id ?? new URLSearchParams(attempt.search).get('mock') ?? undefined
}

export function getIeltsInProcessAttempts(owner: string): InProcessAttempt[] {
  const exam = 'IELTS' as const
  const resumes = getIeltsAttemptResumes(owner)
  const standalone: InProcessAttempt[] = resumes.filter(attempt => !ieltsMockId(attempt)).map(attempt => {
    const session = parsed(owner, attempt.sessionKey)
    const paper = parsed(owner, `${attempt.sessionKey}:paper`)
    const sections = Array.isArray(paper.sections) ? paper.sections.filter((_: unknown, index: number) =>
      session.testMode === 'practice' && Array.isArray(session.selectedParts) && session.selectedParts.length
        ? session.selectedParts.includes(index) : typeof session.simulationPart === 'number' ? session.simulationPart === index : true) : null
    const questions: Question[] | null = sections?.flatMap((section: { questions?: Question[] }) => section.questions ?? []) ?? null
    const answered = questions ? questions.reduce((count, question) => {
      const value = session.answers?.[question.id]
      return count + (Array.isArray(value) ? Math.min(getQuestionSlotCount(question), value.filter(meaningful).length) : meaningful(value) ? 1 : 0)
    }, 0) : Object.values(session.answers ?? (session.answer ? { answer: session.answer } : {})).filter(meaningful).length
    const total = questions?.reduce((count, question) => count + getQuestionSlotCount(question), 0)
      ?? paper.tasks?.length ?? (Array.isArray(session.answers) ? session.answers.length : session.answer !== undefined ? 1 : 0)
    return { id: attempt.sessionKey, exam, title: attempt.title, detail: attempt.pathname.includes('/writing/') ? 'Writing' : attempt.pathname.includes('/speaking/') ? 'Speaking' : attempt.pathname.includes('/listening/') ? 'Listening' : 'Reading',
      pathname: attempt.pathname, search: attempt.search, state: attempt.state, answered, total,
      savedAt: session.savedAt ?? session.startedAt, ielts: attempt }
  })
  // A mock remains one in-progress test, even between its four sections.
  for (const mock of getFullMockCatalog()) {
    const completed = getFullMockCompletedSections(mock.id)
    const active = resumes.find(attempt => ieltsMockId(attempt) === mock.id)
    if (completed.length === 4 || (!completed.length && !active)) continue
    const next = getFullMockPendingSection(mock.id)
    standalone.push({ id: `ielts-mock:${mock.id}`, exam, title: mock.title, detail: `${completed.length} of 4 sections completed${next ? ` · Next: ${next.title}` : ''}`,
      pathname: active?.pathname ?? next?.launchPath ?? `/mock/ielts/${mock.id}`, search: active?.search ?? `?mock=${mock.id}`,
      state: active?.state ?? (next ? fullMockLaunchState(mock.id, next.key) : undefined),
      answered: completed.length, total: 4, mockId: mock.id, ielts: active })
  }
  return standalone
}
