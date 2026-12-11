import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { getWritingAnalysisHistory, type WritingAnalysisEntry } from '@/utils/writingAnalysisStorage'
import { getWritingTaskById } from '@/data/writingTestData'
import WritingReviewPage from '@/components/writing/WritingReviewPage'

/** Kept as a compatible entry point for saved reports; the review is now a page. */
export default function WritingResultModal({ entry, onClose }: { entry: WritingAnalysisEntry; onClose: () => void }) {
  const navigate = useNavigate()
  const owner = useAuthStore(state => state.user?.id)
  const siblings = entry.fullTest ? getWritingAnalysisHistory(owner).filter(candidate =>
    candidate.attemptKey !== entry.attemptKey && candidate.taskType !== entry.taskType
    && candidate.fullTest?.id === entry.fullTest?.id
    && candidate.fullTest?.overallBand === entry.fullTest?.overallBand
    && Math.abs(Date.parse(candidate.savedAt) - Date.parse(entry.savedAt)) < 5000) : []
  const entries = [entry, ...siblings.filter((candidate, index) => siblings.findIndex(item => item.taskType === candidate.taskType) === index)]
    .sort((a, b) => a.taskType.localeCompare(b.taskType))
  const title = entry.testTitle.replace(/\s*[\u00b7\u2022\u2013\u2014-]\s*Task [12]\s*$/i, '')
  return <WritingReviewPage title={title} initialTaskId={entry.attemptKey} sectionBand={entry.fullTest?.overallBand} onExit={onClose}
    onNewWriting={() => navigate('/ielts/writing/tests')}
    reports={entries.map(item => ({ id: item.attemptKey, taskType: item.taskType, task: item.taskSnapshot ?? getWritingTaskById(item.testId), original: item.studentResponse, evaluation: item, wordCount: item.wordCount, assessedAt: item.savedAt }))} />
}
