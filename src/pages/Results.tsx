import { ieltsResultDetails } from '@/features/learningCenter/ieltsResultDetails'
import { useCopy } from '@/i18n/interface'
import { accountStorageFor } from '@/utils/accountStorage'
import UiText from '@/components/common/UiText'
import { testReturnLabel, testReturnPath } from '@/utils/testNavigation'
import TestLeaderboard from '@/components/results/TestLeaderboard'
import CrystalHeader from '@/components/dashboard/crystal/CrystalHeader'
import { useBillingText } from '@/features/billing/copy'
import '@/components/catalog/library.css'
import '@/components/results/attempt.css'
import '@/styles/ielts-results.css'
import ResultBoundary from '@/components/ielts/ResultBoundary'
import { downloadResultImage } from '@/utils/resultImage'
import { waitForIeltsClassSync } from '@/features/learningCenter/ieltsResultSync'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Share2,
  TriangleAlert,
  CheckCircle2,
  XCircle,
  Download,
} from 'lucide-react'

import { apiClient } from '@/lib/apiClient'
import { useAuthStore } from '@/store/authStore'
import type { IELTSTest, ReadingAnalysisReport, Section, TestResult } from '@/types/ieltsTypes'
import { calculateIeltsPaperBandScore, evaluateReadingAnswers, formatQuestionTypeLabel } from '@/utils/ieltsUtils'
import { getReadingAnalysisHistory, saveReadingAnalysisHistory } from '@/utils/readingAnalysisStorage'
import { loadReviewState, saveReviewState } from '@/utils/resultsReviewState'
import { resolveIeltsTestById } from '@/utils/ieltsTestCatalog'
import { createSharedResult } from '@/lib/sharedResultsApi'
import { useToastStore } from '@/store/toastStore'
import {
  firstQuestionNumber,
  formatCorrectAnswer,
  formatUserAnswer,
  questionStatusBadge,
} from '@/utils/readingReview'

type ResultLocationState = {
  result?: TestResult
  test?: IELTSTest
  mock?: { id: string; section: string }
  from?: string
  returnTo?: string
}

const EMPTY_ANALYSIS: ReadingAnalysisReport = {
  generatedAt: '',
  summary: {
    totalQuestions: 0,
    correctAnswers: 0,
    incorrectAnswers: 0,
    skippedAnswers: 0,
    accuracy: 0,
  },
  sectionSummaries: [],
  questionResults: [],
  locationInsights: [],
  typeInsights: [],
}

function formatSpentTime(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return 'N/A'
  const total = Math.max(0, Math.round(value))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60

  if (!seconds && !hours && minutes) return `${minutes} min`
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m`
  }

  return `${minutes}m ${String(seconds).padStart(2, '0')}s`
}

export default function Results() {
  return (
    <ResultBoundary>
      <ResultsContent />
    </ResultBoundary>
  )
}

function ResultsContent() {
  const { c: uiCopy } = useCopy()
  const location = useLocation()
  const navigate = useNavigate()
  const { testId } = useParams<{ testId: string }>()
  const authUser = useAuthStore((state) => state.user)
  const state = (location.state as ResultLocationState) || {}
  const restored = useMemo(() => {
    if (state.result && state.test) return null
    const saved = testId ? loadReviewState(testId) : null
    if (saved) return saved
    try {
      const entry = getReadingAnalysisHistory(authUser?.id).find((item) => item.testId === testId)
      return entry ? { result: entry.resultPayload } : null
    } catch {
      return null
    }
  }, [testId, authUser?.id, state.result, state.test])
  const result = state.result ?? restored?.result
  const storedTest = state.test ?? (restored && 'test' in restored ? restored.test : undefined)
  const { mock, from } = state
  const test = useMemo(
    () =>
      storedTest?.module === 'Listening' || storedTest?.module === 'Reading' || !storedTest
        ? (resolveIeltsTestById(result?.testId ?? testId ?? '', result) ?? storedTest)
        : storedTest,
    [storedTest, result, testId],
  )

  const t = useBillingText()
  const [part, setPart] = useState('')
  const [showCorrectAnswers, setShowCorrectAnswers] = useState(true)
  const [resultTab, setResultTab] = useState<'answers' | 'leaderboard'>('answers')
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'correct' | 'incorrect' | 'skipped'>('all')
  const [sharingResult, setSharingResult] = useState(false)
  const pushToast = useToastStore((state) => state.pushToast)

  const hasPayload = Boolean(result && test)
  const resolvedTestId = result?.testId ?? test?.id ?? testId ?? ''
  const isListeningTest = `${resolvedTestId} ${test?.title ?? ''} ${test?.module ?? ''}`
    .toLowerCase()
    .includes('listening')
  const testType = isListeningTest ? 'listening' : 'reading'
  const catalogPath = `/ielts/${testType}/tests`
  const backPath = testReturnPath(state, mock?.id ? `/mock/ielts/${mock.id}` : catalogPath)
  const backLabel = testReturnLabel(
    backPath,
    mock?.id ? 'Full Mock' : `${isListeningTest ? 'Listening' : 'Reading'} Tests`,
  )
  const goBack = () => navigate(backPath, mock?.id ? { state: { from } } : undefined)

  const allSections = useMemo(
    () => (hasPayload ? (((test as IELTSTest).sections as Section[]) ?? []) : []),
    [hasPayload, test],
  )
  const activeSectionIds = result?.detailedBreakdown?.activeSectionIds
  const activeSections = useMemo(
    () => allSections.filter((section) => !activeSectionIds?.length || activeSectionIds.includes(section.id)),
    [allSections, activeSectionIds],
  )

  const analysis = useMemo(() => {
    if (!result || !test) return EMPTY_ANALYSIS
    return evaluateReadingAnswers(activeSections, result.answers)
  }, [activeSections, result, test])

  const answeredCount = analysis.summary.totalQuestions - analysis.summary.skippedAnswers
  const bandScore = test ? calculateIeltsPaperBandScore(test, analysis.summary.correctAnswers, answeredCount) : 0
  const readingScoreChanged = !isListeningTest && result?.correctAnswers !== analysis.summary.correctAnswers
  const effectiveBandScore = Number(
    (answeredCount > 0 && !isListeningTest && !readingScoreChanged && result?.score && result.score > 0
      ? result.score
      : bandScore
    ).toFixed(1),
  )
  const [displayBand, setDisplayBand] = useState(0)
  useEffect(() => {
    if (!window.requestAnimationFrame || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setDisplayBand(effectiveBandScore)
      return
    }
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const fraction = Math.max(0, Math.min(1, (now - start) / 950))
      setDisplayBand(effectiveBandScore * (1 - (1 - fraction) ** 3))
      if (fraction < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [effectiveBandScore])
  const reviewedResult = useMemo(
    () =>
      result
        ? {
            ...result,
            score: effectiveBandScore,
            correctAnswers: analysis.summary.correctAnswers,
            totalQuestions: analysis.summary.totalQuestions,
          }
        : undefined,
    [result, effectiveBandScore, analysis.summary.correctAnswers, analysis.summary.totalQuestions],
  )
  const questionMetaMap = useMemo(() => {
    const map = new Map<string, { question: Section['questions'][number]; section: Section }>()
    activeSections.forEach((section) => {
      section.questions.forEach((question) => map.set(question.id, { question, section }))
    })
    return map
  }, [activeSections])

  const flatQuestionResults = useMemo(
    () =>
      analysis.questionResults
        .slice()
        .sort((a, b) => firstQuestionNumber(a.displayNumber) - firstQuestionNumber(b.displayNumber)),
    [analysis.questionResults],
  )

  useEffect(() => {
    if (!result || !test) return

    const focusAreas = analysis.typeInsights
      .filter((issue) => issue.incorrectAnswers > 0)
      .slice(0, 4)
      .map((issue) => ({ label: issue.label, incorrectAnswers: issue.incorrectAnswers, accuracy: issue.accuracy }))

    const persistedResultPayload: TestResult = {
      ...result,
      ...(test.module === 'Listening' || test.module === 'Reading'
        ? {
            score: effectiveBandScore,
            correctAnswers: analysis.summary.correctAnswers,
            totalQuestions: analysis.summary.totalQuestions,
          }
        : {}),
      detailedBreakdown: {
        ...result.detailedBreakdown,
        activeSectionIds:
          result.detailedBreakdown?.activeSectionIds ?? activeSections.map((section) => section.id),
        readingAnalysis: analysis,
        paperSnapshot: test,
      },
    }

    saveReviewState(result.testId, { result: persistedResultPayload, test })
    try {
      saveReadingAnalysisHistory({
        userId: authUser?.id,
        attemptKey: `${result.testId}-${result.date}`,
        savedAt: result.date,
        testId: result.testId,
        testTitle: test.title,
        score: persistedResultPayload.score,
        bandScore: effectiveBandScore,
        isPartial: Boolean(result.isPartial),
        accuracy: analysis.summary.accuracy,
        correctAnswers: analysis.summary.correctAnswers,
        totalQuestions: analysis.summary.totalQuestions,
        incorrectAnswers: analysis.summary.incorrectAnswers,
        skippedAnswers: analysis.summary.skippedAnswers,
        timeSpent: result.timeSpent,
        sectionSummaries: analysis.sectionSummaries,
        focusAreas,
        incorrectQuestions: analysis.questionResults
          .filter((question) => question.status !== 'correct')
          .map((question) => ({
            questionId: question.questionId,
            displayNumber: question.displayNumber,
            partNumber: question.partNumber,
            prompt: question.prompt,
            paragraphLabel: question.paragraphLabel,
            location: question.location,
            typeLabel: formatQuestionTypeLabel(question.questionType),
          })),
        questionResults: analysis.questionResults,
        resultPayload: persistedResultPayload,
      })
    } catch {
      /* Saving history must never replace a completed result with an error page. */
    }
  }, [activeSections, analysis, authUser?.id, effectiveBandScore, result, test])

  useEffect(() => {
    if (!result || !test) return
    if (result.isPartial) return
    if (result.leaderboardEligible === false) return
    if (typeof window === 'undefined') return

    const attemptKey = `${result.testId}-${result.date}`
    const moduleLabel = String(test.module ?? '').toLowerCase()
    const isListeningModule = moduleLabel.includes('listening')
    const syncScope = isListeningModule ? 'listening' : 'reading'
    const syncKey = `smarttest-${syncScope}-sync:${authUser?.id ?? 'guest'}:${attemptKey}`
    try {
      if (accountStorageFor(authUser?.id ?? 'guest').getItem(syncKey) === 'ok') return
    } catch {
      /* Still try the idempotent server sync without browser storage. */
    }

    const syncAttempt = async () => {
      try {
        await waitForIeltsClassSync(result.testId, result.date)
        if (useAuthStore.getState().user?.id !== authUser?.id) return
        try {
          if (accountStorageFor(authUser?.id ?? 'guest').getItem(syncKey) === 'ok') return
        } catch {
          /* The server also deduplicates completed attempts. */
        }
        await apiClient.post(
          isListeningModule ? '/tests/listening-sync' : '/tests/reading-sync',
          {
            externalAttemptKey: attemptKey,
            externalTestId: result.testId,
            title: test.title,
            completedAt: result.date,
            durationSec: Math.max(600, test.duration * 60),
            timeSpentSec: Math.max(60, Math.round(result.timeSpent || 0)),
            totalQuestions: analysis.summary.totalQuestions,
            correctAnswers: analysis.summary.correctAnswers,
            accuracy: analysis.summary.accuracy,
            finalScore: analysis.summary.accuracy,
            difficulty: 'HARD',
            isPartial: false,
            breakdown: ieltsResultDetails(test, result, analysis.sectionSummaries),
            subjects: isListeningModule
              ? ['IELTS Listening', 'Listening', 'Audio', 'Comprehension']
              : ['IELTS Reading', 'Reading', 'Passage', 'Comprehension'],
          },
          { expectedUserId: authUser?.id },
        )
        accountStorageFor(authUser?.id ?? 'guest').setItem(syncKey, 'ok')
        window.dispatchEvent(new CustomEvent('smarttest:attempt-submitted'))
      } catch {
        // silent fallback: local review remains available even if backend sync is unavailable
      }
    }

    void syncAttempt()
  }, [
    analysis.summary.accuracy,
    analysis.summary.correctAnswers,
    analysis.summary.totalQuestions,
    authUser?.id,
    result,
    test,
  ])

  const startRetake = () => {
    if (!resolvedTestId) return
    navigate(`/test/${testType}/${resolvedTestId}`)
  }

  const activateFullReview = (initialQuestionId?: string) => {
    if (!resolvedTestId) return
    navigate(`/test/${testType}/${resolvedTestId}`, {
      state: {
        reviewPayload: {
          result: reviewedResult,
          showCorrectAnswers: Boolean(initialQuestionId) || showCorrectAnswers,
          initialQuestionId,
        },
        sourceTest: test,
        fromResults: true,
        resultBackTo: backPath,
        mock,
        from,
      },
    })
  }

  const reportSections = analysis.sectionSummaries.map(section => ({
    title: section.sectionTitle?.trim().slice(0, 100) || 'Part ' + section.partNumber,
    correctAnswers: section.correctAnswers, totalQuestions: section.totalQuestions, accuracy: section.accuracy,
    answers: section.questions.map(q => ({
      number: q.displayNumber, status: q.status,
      given: formatUserAnswer(q.userAnswer, questionMetaMap.get(q.questionId)?.question.options),
      key: formatCorrectAnswer(q.correctAnswer),
    })),
  }))
  const shareResult = async () => {
    if (!result || !test || sharingResult) return
    setSharingResult(true)

    try {
      const attemptedAt = new Date(result.date)
      const response = await createSharedResult({
        attemptKey: `${result.testId}-${result.date}`,
        testId: result.testId,
        testTitle: test.title,
        attemptedAt: Number.isNaN(attemptedAt.getTime()) ? new Date().toISOString() : attemptedAt.toISOString(),
        bandScore: effectiveBandScore,
        accuracy: analysis.summary.accuracy,
        correctAnswers: analysis.summary.correctAnswers,
        incorrectAnswers: analysis.summary.incorrectAnswers,
        skippedAnswers: analysis.summary.skippedAnswers,
        totalQuestions: analysis.summary.totalQuestions,
        timeSpentSec: Math.max(0, Math.round(result.timeSpent || 0)),
        sectionSummaries: reportSections,
        recommendations: [analysis.summary.incorrectAnswers ? 'Review the incorrect answers below and retry those questions.' : analysis.summary.skippedAnswers ? 'Practise the unanswered questions under timed conditions.' : 'Keep practising with another timed test.'],
      })

      const url = new URL(response.path, window.location.origin).toString()
      const sharePayload = {
        title: `${test.title} result`,
        text: `IELTS Band ${effectiveBandScore.toFixed(1)} · ${analysis.summary.accuracy}% accuracy`,
        url,
      }

      if (navigator.share) {
        await navigator.share(sharePayload)
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(url)
        pushToast({
          type: 'success',
          title: 'Result link copied',
          message: 'Anyone with the link can open this result page.',
        })
      } else {
        window.prompt('Copy result link', url)
      }
    } catch (shareError) {
      if (shareError instanceof DOMException && shareError.name === 'AbortError') return
      pushToast({
        type: 'error',
        title: 'Result was not shared',
        message: shareError instanceof Error ? shareError.message : 'Please try again.',
      })
    } finally {
      setSharingResult(false)
    }
  }

  const header = (
    <div className="ivyCrystal">
      <CrystalHeader results />
    </div>
  )
  if (!result || !test)
    return (
      <div className="il-shell">
        {header}
        <div className="il-body">
          <div className="at-empty">
            <h1 className="text-3xl font-black text-slate-900">
              {' '}
              <UiText text={'No Results Found'} />{' '}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              {' '}
              <UiText
                text={
                  isListeningTest
                    ? 'Open the listening test and submit at least one attempt.'
                    : 'Open the reading test and submit at least one attempt.'
                }
              />{' '}
            </p>
            <Link to={catalogPath} className="il-primary">
              <UiText text={isListeningTest ? 'Return to Listening Tests' : 'Return to Reading Tests'} />{' '}
            </Link>
          </div>
        </div>
      </div>
    )
  const visible = flatQuestionResults.filter(
    (q) =>
      (!part || questionMetaMap.get(q.questionId)?.section.id === part) &&
      (outcomeFilter === 'all' || q.status === outcomeFilter),
  )
  const accuracy = analysis.summary.totalQuestions
    ? Number(((100 * analysis.summary.correctAnswers) / analysis.summary.totalQuestions).toFixed(1))
    : 0
  const paper = /^cambridge-(\d+)-test-(\d+)-(reading|listening)$/i.exec(resolvedTestId)
  const title = paper
    ? `Cambridge ${paper[1]} · ${isListeningTest ? 'Listening' : 'Reading'} Test ${paper[2]}`
    : test.title.split(/\s+-\s+/, 2)[0]
  return (
    <div className="il-shell">
      {header}
      <div className="il-body">
        <div className="at-results">
          <header className="at-tools">
            <button className="at-back" onClick={goBack}>
              <ArrowLeft />
              {backPath === '/profile'
                ? t('Back to My Results', 'Natijalarimga qaytish', 'К моим результатам')
                : uiCopy(backLabel)}
            </button>
            <button className="il-outline" disabled={sharingResult} onClick={() => void shareResult()}>
              <Share2 />
              {sharingResult ? uiCopy('Creating link…') : t('Share', 'Ulashish', 'Поделиться')}
            </button>
            <button
              type="button"
              className="il-outline"
              onClick={() => downloadResultImage(test.title, result.date, effectiveBandScore, result.timeSpent || 0,
                analysis.summary.correctAnswers, analysis.summary.totalQuestions, analysis.summary.incorrectAnswers,
                analysis.summary.skippedAnswers, reportSections)}
            >
              <Download size={16} />
              <UiText text="Download result" />
            </button>
          </header>
          <section className="at-hero" aria-label={uiCopy('Test result')}>
            <i className={'at-art ' + testType} />
            <div className="at-copy">
              <h1>{title}</h1>
              {test.title.includes(' - ') && (
                <p className="at-paper-topics">{test.title.split(' - ').slice(1).join(' - ')}</p>
              )}
              <div className="at-meta">
                <span>
                  {result.isPartial ? <TriangleAlert size={15} /> : <CheckCircle2 size={15} />}
                  <UiText text={result.isPartial ? 'Partial submit' : 'Completed'} />
                </span>
                <time dateTime={result.date}>
                  {new Date(result.date).toLocaleString('en-GB', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </time>
              </div>
              <p className="at-summary">
                {analysis.summary.correctAnswers} <UiText text={'of'} /> {analysis.summary.totalQuestions}{' '}
                <UiText text={'correct'} /> <span>&middot;</span> {accuracy}
                <UiText text={'% accuracy'} />
              </p>

              <div className="at-actions">
                <button className="il-primary" onClick={() => activateFullReview()}>
                  {uiCopy('Full Review')}
                  <ArrowRight />
                </button>
                <button className="il-outline" onClick={startRetake}>
                  {uiCopy('Re-Do Test')}
                </button>
              </div>
            </div>
            <div
              className="at-band"
              aria-label={uiCopy('IELTS band {{value1}}', { value1: String(effectiveBandScore.toFixed(1)) })}
            >
              <svg viewBox="0 0 180 180" aria-hidden="true">
                <circle className="at-band-track" cx="90" cy="90" r="75" />
                <circle
                  className="at-band-progress"
                  cx="90"
                  cy="90"
                  r="75"
                  pathLength="100"
                  strokeDasharray="100"
                  strokeDashoffset={100 - (displayBand / 9) * 100}
                  transform="rotate(-90 90 90)"
                />
              </svg>

              <div>
                <strong>{displayBand.toFixed(1)}</strong>
                <small>{uiCopy('IELTS band')}</small>
              </div>
            </div>
          </section>
          <section className="at-metrics" aria-label={uiCopy('Attempt summary')}>
            {[
              ['Correct', analysis.summary.correctAnswers, 'right'],
              ['Incorrect', analysis.summary.incorrectAnswers, 'wrong'],
              ['Skipped', analysis.summary.skippedAnswers, 'skip'],
              ['Time spent', formatSpentTime(result.timeSpent), 'clock'],
            ].map(([label, value, icon]) => (
              <article key={label}>
                <i className={'at-art ' + icon} />
                <div>
                  <strong>{value}</strong>
                  <span>{uiCopy(String(label))}</span>
                </div>
              </article>
            ))}
          </section>
          <div
            className="at-tabs"
            role="tablist"
            aria-label={uiCopy('Result views')}
            onKeyDown={(event) => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
              event.preventDefault()
              const next =
                event.key === 'Home'
                  ? 'answers'
                  : event.key === 'End'
                    ? 'leaderboard'
                    : resultTab === 'answers'
                      ? 'leaderboard'
                      : 'answers'
              setResultTab(next)
              document.getElementById(`ielts-result-tab-${next}`)?.focus()
            }}
          >
            {(
              [
                { id: 'answers', label: 'Answer Sheet' },
                { id: 'leaderboard', label: 'Leaderboard' },
              ] as const
            ).map(({ id, label }) => (
              <button
                key={id}
                id={`ielts-result-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={resultTab === id}
                aria-controls={`ielts-result-panel-${id}`}
                tabIndex={resultTab === id ? 0 : -1}
                onClick={() => setResultTab(id)}
              >
                <UiText text={label} />
              </button>
            ))}
          </div>
          {resultTab === 'answers' ? (
            <section
              className="at-answers"
              role="tabpanel"
              id="ielts-result-panel-answers"
              aria-labelledby="ielts-result-tab-answers"
            >
              <div className="il-controls">
                <div className="il-status" role="group" aria-label={uiCopy('Filter answers')}>
                  {(['all', 'correct', 'incorrect', 'skipped'] as const).map((status) => (
                    <button
                      type="button"
                      key={status}
                      aria-pressed={outcomeFilter === status}
                      onClick={() => setOutcomeFilter(status)}
                    >
                      {status === 'all' ? (
                        <UiText text={'All answers'} />
                      ) : status === 'skipped' ? (
                        <UiText text={'Skipped'} />
                      ) : status === 'correct' ? (
                        <UiText text={'Correct'} />
                      ) : (
                        <UiText text={'Incorrect'} />
                      )}
                    </button>
                  ))}
                </div>
                <button
                  className="il-outline at-eye"
                  aria-label={uiCopy(showCorrectAnswers ? 'Hide Correct Answers' : 'Show Correct Answers')}
                  title={uiCopy(showCorrectAnswers ? 'Hide Correct Answers' : 'Show Correct Answers')}
                  aria-pressed={showCorrectAnswers}
                  onClick={() => setShowCorrectAnswers((value) => !value)}
                >
                  {showCorrectAnswers ? <EyeOff /> : <Eye />}
                </button>
                <select
                  className="il-sort"
                  aria-label={uiCopy('Part')}
                  value={part}
                  onChange={(e) => setPart(e.target.value)}
                >
                  <option value="">{t('All parts', 'Barcha qismlar', 'Все части')}</option>
                  {activeSections.map((section, index) => (
                    <option key={section.id} value={section.id}>
                      {uiCopy('Part')}{' '}
                      {flatQuestionResults.find(
                        (q) => questionMetaMap.get(q.questionId)?.section.id === section.id,
                      )?.partNumber ?? index + 1}{' '}
                      {!/^part\s+\d+$/i.test(section.title.trim()) && ' · ' + section.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className={showCorrectAnswers ? 'at-table' : 'at-table hidden-key'}>
                <div className="at-answer-columns" aria-hidden="true">
                  <span>
                    <UiText text={'No.'} />
                  </span>
                  <span>
                    <UiText text={'Your answer'} />
                  </span>
                  {showCorrectAnswers && (
                    <span>
                      <UiText text={'Correct answer'} />
                    </span>
                  )}
                  <span>
                    <UiText text={'Status'} />
                  </span>
                </div>
                <div className="at-answer-grid">
                  {visible.map((question) => {
                    const meta = questionMetaMap.get(question.questionId)
                    const userAnswer = formatUserAnswer(question.userAnswer, meta?.question.options)
                    const status = questionStatusBadge(question.status)
                    const StatusIcon =
                      question.status === 'correct'
                        ? CheckCircle2
                        : question.status === 'incorrect'
                          ? XCircle
                          : EyeOff
                    return (
                      <button
                        type="button"
                        className={`at-answer is-${question.status}`}
                        key={question.questionId}
                        onClick={() => activateFullReview(question.questionId)}
                        title={uiCopy('Review question {{value1}} in {{value2}}', {
                          value1: String(question.displayNumber),
                          value2: String(isListeningTest ? 'listening' : 'passage'),
                        })}
                      >
                        <b className="at-answer-number">{question.displayNumber}</b>
                        <span className="at-answer-response">
                          <span className="sr-only">
                            <UiText text={'Your answer:'} />{' '}
                          </span>
                          <strong>
                            {question.status === 'skipped' ? (
                              <span className="at-answer-unanswered">
                                <UiText text={'Unanswered'} />
                              </span>
                            ) : (
                              userAnswer
                            )}
                          </strong>
                        </span>
                        {showCorrectAnswers && (
                          <span className="at-answer-correct">
                            <span className="sr-only">
                              <UiText text={'Correct answer:'} />{' '}
                            </span>
                            <strong>{formatCorrectAnswer(question.correctAnswer)}</strong>
                          </span>
                        )}
                        <span className="at-answer-status">
                          <StatusIcon size={15} />
                          <span>
                            <UiText text={status.label} />
                          </span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
              {!visible.length && (
                <p className="at-empty">
                  <UiText text={'No answers match this filter.'} />
                </p>
              )}
            </section>
          ) : (
            <section
              className="at-leaderboard-panel"
              role="tabpanel"
              id="ielts-result-panel-leaderboard"
              aria-labelledby="ielts-result-tab-leaderboard"
            >
              <TestLeaderboard testId={resolvedTestId} title={test.title} eligible={!result.isPartial} />
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
