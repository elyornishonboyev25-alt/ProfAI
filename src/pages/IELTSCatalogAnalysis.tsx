import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, BarChart3 } from 'lucide-react'
import WritingResultModal from '@/components/WritingResultModal'
import SpeakingResult from '@/components/speaking/SpeakingResult'
import UiText from '@/components/common/UiText'
import { getWritingFullTestById } from '@/data/writingTestData'
import { useAccountDataRevision } from '@/hooks/useAccountDataRevision'
import { useAuthStore } from '@/store/authStore'
import { useSpeakingStore } from '@/store/speakingStore'
import { getReadingAnalysisHistory } from '@/utils/readingAnalysisStorage'
import { getWritingAnalysisHistory } from '@/utils/writingAnalysisStorage'
import { resolveIeltsTestById } from '@/utils/ieltsTestCatalog'
import { getCatalogMockResults } from '@/utils/ieltsCatalogResults'

/** Open the selected paper's saved analysis, including after a browser reload. */
export default function IELTSCatalogAnalysis() {
  const { section, testId = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const owner = useAuthStore(state => state.user?.id)
  const sessions = useSpeakingStore(state => state.sessions)
  useAccountDataRevision()
  const state = location.state as { returnTo?: string; testTitle?: string } | null
  const returnTo = state?.returnTo?.startsWith('/ielts/') ? state.returnTo : `/ielts/tests#${section}`
  const back = () => navigate(returnTo)

  if (section === 'listening' || section === 'reading') {
    const history = getReadingAnalysisHistory(owner).filter(entry => entry.testId === testId)
      .sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt))
    const entry = history.find(item => !item.isPartial) ?? history[0]
    const mock = getCatalogMockResults(owner, section).filter(item => item.testId === testId && item.result)
      .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))[0]
    const newerMock = mock && (!entry || entry.isPartial || Date.parse(mock.completedAt) > Date.parse(entry.savedAt))
    const result = newerMock ? mock.result : entry?.resultPayload
    if (result) return <Navigate replace to={`/results/${encodeURIComponent(testId)}`} state={{ result, test: resolveIeltsTestById(testId, result), returnTo }} />
  }

  const taskIds = section === 'writing' ? getWritingFullTestById(testId)?.tasks.map(task => task.id) ?? [testId] : []
  const writing = section === 'writing' ? getWritingAnalysisHistory(owner)
    .filter(entry => entry.testId === testId || entry.fullTest?.id === testId || taskIds.includes(entry.testId))
    .sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt)) : []
  const selectedWriting = writing[0]
  const speaking = section === 'speaking' ? sessions.filter(entry => entry.userId === (owner ?? null)
    && (entry.testId === testId || (state?.testTitle && entry.modeLabel === state.testTitle)) && entry.evaluation)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0] : undefined
  const spokenMock = section === 'speaking' ? getCatalogMockResults(owner, 'speaking')
    .filter(entry => entry.testId === testId && entry.speaking)
    .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))[0] : undefined
  if (spokenMock?.speaking && (!speaking || Date.parse(spokenMock.completedAt) > Date.parse(speaking.date))) {
    return <SpeakingResult testId={testId} evaluation={spokenMock.speaking.evaluation}
      transcript={spokenMock.speaking.transcript} modeLabel={state?.testTitle ?? testId} reviewMode onRetry={back} onExit={back} />
  }

  if (speaking?.evaluation) return <SpeakingResult testId={testId} evaluation={speaking.evaluation}
    transcript={speaking.transcript} modeLabel={speaking.modeLabel} reviewMode onRetry={back} onExit={back} />

  if (selectedWriting) return <WritingResultModal entry={selectedWriting} onClose={back} />
  return <main className="mx-auto max-w-5xl px-5 py-8">
    <button type="button" className="mb-6 flex items-center gap-2" onClick={back}><ArrowLeft size={18} /><UiText text="Back to Test Library" /></button>
    <h1 className="mb-5 flex items-center gap-3 text-2xl font-bold"><BarChart3 /><UiText text="Analyze" /></h1>
    <p><UiText text="No completed attempt yet." /></p>
  </main>
}
