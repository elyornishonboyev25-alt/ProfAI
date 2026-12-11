import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { getWritingAnalysisHistory, type WritingAnalysisEntry } from '@/utils/writingAnalysisStorage'
import { getWritingTaskById } from '@/data/writingTestData'
import WritingReviewPage from '@/components/writing/WritingReviewPage'
import { groupWritingAttempts, writingAttemptTitle } from '@/utils/writingAttemptGroups'

/** Kept as a compatible entry point for saved reports; the review is now a page. */
export default function WritingResultModal({ entry, onClose }: { entry: WritingAnalysisEntry; onClose: () => void }) {
  const navigate = useNavigate()
  const owner = useAuthStore(state => state.user?.id)
  const history = getWritingAnalysisHistory(owner).filter(item => item.attemptKey !== entry.attemptKey)
  const entries = groupWritingAttempts([entry, ...history]).find(group => group.entries.some(item => item.attemptKey === entry.attemptKey))?.entries ?? [entry]
  const title = writingAttemptTitle(entry.testTitle)
  return <WritingReviewPage title={title} initialTaskId={entry.attemptKey} sectionBand={entry.fullTest?.overallBand} onExit={onClose}
    onNewWriting={() => navigate('/ielts/writing/tests')}
    reports={entries.map(item => ({ id: item.attemptKey, taskType: item.taskType, task: item.taskSnapshot ?? getWritingTaskById(item.testId), original: item.studentResponse, evaluation: item, wordCount: item.wordCount, assessedAt: item.savedAt }))} />
}
