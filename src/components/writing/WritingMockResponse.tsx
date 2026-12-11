import type { FullMockSectionResult } from '@/utils/ieltsMockCatalog'
import { getWritingFullTestById } from '@/data/writingTestData'
import { getWritingAnalysisHistory } from '@/utils/writingAnalysisStorage'
import { useAuthStore } from '@/store/authStore'
import WritingReviewWorkbench from './WritingReviewWorkbench'
import WritingSourceVisual from './WritingSourceVisual'
import { useWritingReviewShell } from '@/hooks/useWritingReviewShell'

export default function WritingMockResponse({ item, testId, completedAt }: { item: NonNullable<FullMockSectionResult['review']>[number]; testId?: string; completedAt?: string }) {
  useWritingReviewShell()
  const owner = useAuthStore(state => state.user?.id)
  const task = item.writingTask ?? getWritingFullTestById(testId ?? '')?.tasks.find((_task, index) => item.label === `Task ${index + 1}`)
  // Older mocks stored only text. Recover the matching saved attempt locally,
  // never a different prompt/attempt and never by paying to regrade it.
  const saved = task && completedAt ? getWritingAnalysisHistory(owner).find(entry =>
    entry.testId === task.id && entry.fullTest?.id === testId && entry.studentResponse === item.response
    && Date.parse(completedAt) >= Date.parse(entry.savedAt)
    && Date.parse(completedAt) - Date.parse(entry.savedAt) < 5000) : undefined
  const evaluation = item.writing ? { ...saved, ...item.writing } : saved
  return <><h4>{item.label}</h4>{evaluation
    ? <WritingReviewWorkbench evaluation={evaluation} original={item.response} taskType={task?.taskType} />
    : <p className="whitespace-pre-wrap">{item.response}</p>}<WritingSourceVisual task={task} /></>
}
