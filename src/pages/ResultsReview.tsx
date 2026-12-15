import { useEffect, useMemo } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'

import IELTSReadingInterface from '@/components/IELTSReadingInterface'
import UiText from '@/components/common/UiText'
import ResultBoundary from '@/components/ielts/ResultBoundary'
import type { IELTSTest, TestResult } from '@/types/ieltsTypes'
import { useAuthStore } from '@/store/authStore'
import { getReadingAnalysisHistory } from '@/utils/readingAnalysisStorage'
import { resolveIeltsTestById } from '@/utils/ieltsTestCatalog'
import { loadReviewState, saveReviewState } from '@/utils/resultsReviewState'
import { testReturnPath } from '@/utils/testNavigation'

type ReviewLocationState = {
  result?: TestResult
  test?: IELTSTest
  initialPart?: number
  initialQuestionId?: string
  showCorrectAnswers?: boolean
  returnTo?: string
}

export default function ResultsReview() {
  return <ResultBoundary><ResultsReviewContent /></ResultBoundary>
}

function ResultsReviewContent() {
  const navigate = useNavigate()
  const location = useLocation()
  const { testId } = useParams<{ testId: string }>()
  const userId = useAuthStore((state) => state.user?.id)
  const state = (location.state as ReviewLocationState) || {}
  const sessionState = useMemo(() => (testId ? loadReviewState(testId) : null), [testId, userId])
  const fallbackEntry = useMemo(() => {
    try { return getReadingAnalysisHistory(userId).find((entry) => entry.testId === testId) }
    catch { return undefined }
  }, [testId, userId])

  const result = state.result ?? sessionState?.result ?? fallbackEntry?.resultPayload
  const resolvedTestId = result?.testId ?? fallbackEntry?.testId ?? testId ?? ''
  const catalogTest = useMemo(() => resolveIeltsTestById(resolvedTestId, result), [resolvedTestId, result])
  const test = catalogTest ?? state.test ?? sessionState?.test
  const skill = test?.module === 'Listening' || resolvedTestId.toLowerCase().includes('listening') ? 'listening' : 'reading'
  const catalogPath = `/ielts/${skill}/tests`
  const initialQuestionId = state.initialQuestionId ?? (state.initialPart ? test?.sections[state.initialPart - 1]?.questions[0]?.id : undefined)
  const reviewPayload = useMemo(() => result ? {
    result, showCorrectAnswers: state.showCorrectAnswers ?? (skill === 'reading'), initialQuestionId,
  } : undefined, [result, state.showCorrectAnswers, skill, initialQuestionId])

  useEffect(() => {
    if (resolvedTestId && result && test) saveReviewState(resolvedTestId, { result, test })
  }, [resolvedTestId, result, test])

  if (!result || !test) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[linear-gradient(155deg,#fff_0%,#fff5f5_55%,#fffaf8_100%)] px-4">
        <div className="w-full max-w-xl rounded-3xl border border-ivy-200 bg-white p-8 text-center shadow-[0_20px_46px_rgb(var(--ivy-primary-600-rgb)/0.16)]">
          <h1 className="text-3xl font-black text-slate-900"><UiText text="Review Data Not Found" /></h1>
          <p className="mt-2 text-sm text-slate-600">
            <UiText text="This attempt is not available right now. Open it from Results or Analyze Mistakes." />
          </p>
          <button type="button" onClick={() => navigate(catalogPath)} className="route-back-button mt-5">
            <ArrowLeft className="h-4 w-4" /> <UiText text="Back to" /> <UiText text={skill === 'listening' ? 'Listening' : 'Reading'} /> <UiText text="Tests" />
          </button>
        </div>
      </div>
    )
  }

  return <IELTSReadingInterface
    key={resolvedTestId}
    test={test}
    reviewPayload={reviewPayload}
    onComplete={() => {}}
    onRetake={skill === 'listening' ? () => navigate(`/test/listening/${resolvedTestId}`) : undefined}
    onExit={() => navigate(`/results/${resolvedTestId}`, { state: { result, test, returnTo: testReturnPath(state, catalogPath) } })}
  />
}
