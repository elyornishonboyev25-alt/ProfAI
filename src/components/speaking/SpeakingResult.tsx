import SpeakingReviewWorkbench from './SpeakingReviewWorkbench'
import '@/styles/assessment-studio.css'
import { useEffect, useRef, useState } from 'react'

import UiText from '@/components/common/UiText'
import TestLeaderboard from '@/components/results/TestLeaderboard'
import { Sparkles } from 'lucide-react'
import type { ExaminerTurn, SpeakingEvaluation } from '@/services/speakingAI'
import { improveSpeakingAnswers } from '@/services/speakingAI'
import { useAuthStore } from '@/store/authStore'
import { readSpeakingRewrite, saveSpeakingRewrite } from '@/utils/speakingRewriteCache'

import SpeakingReport from './SpeakingReport'

const CRITERIA: Array<{ key: keyof SpeakingEvaluation; label: string }> = [
  { key: 'fluencyBand', label: 'Fluency & Coherence' },
  { key: 'lexicalBand', label: 'Lexical Resource' },
  { key: 'grammarBand', label: 'Grammar' },
  { key: 'pronunciationBand', label: 'Pronunciation' },
]

export default function SpeakingResult({
  testId,
  date,
  evaluation,
  modeLabel,
  transcript,
  reviewMode = false,
  onRetry,
  onRegrade,
  onExit,
  embedded = false,
  onImprovedAnswers,
  autoImprove = false,
}: {
  testId?: string
  date?: string
  evaluation: SpeakingEvaluation
  modeLabel: string
  transcript?: ExaminerTurn[]
  reviewMode?: boolean
  onRetry: () => void
  onRegrade?: () => void
  onExit: () => void
  hideVocabularyReview?: boolean
  embedded?: boolean
  onImprovedAnswers?: (answers: NonNullable<SpeakingEvaluation['improvedAnswers']>) => void
  autoImprove?: boolean
}) {
  const unavailable = evaluation.source === 'offline'
  const owner = useAuthStore((state) => state.user?.id ?? 'guest')
  const [coaching, setCoaching] = useState<NonNullable<SpeakingEvaluation['improvedAnswers']>>([])
  const [coachingPending, setCoachingPending] = useState(false)
  const onImprovedRef = useRef(onImprovedAnswers)
  onImprovedRef.current = onImprovedAnswers
  const answerKey = JSON.stringify(transcript?.filter((turn) => turn.role === 'candidate') ?? [])
  useEffect(() => {
    let disposed = false
    const candidates = JSON.parse(answerKey) as ExaminerTurn[]
    setCoaching([])
    setCoachingPending(false)
    if (!autoImprove || unavailable) return
    const missing = candidates.flatMap((turn, answerIndex) =>
      turn.text.trim() &&
      !evaluation.improvedAnswers?.some(
        (item) => item.answerIndex === answerIndex && item.original === turn.text,
      ) &&
      !readSpeakingRewrite(owner, turn.text)
        ? [{ ...turn, answerIndex }]
        : [],
    )
    if (!missing.length) return
    setCoachingPending(true)
    // Coaching recovery never blocks or repeats the paid audio assessment.
    void improveSpeakingAnswers(missing.map(({ role, text }) => ({ role, text })))
      .then((answers) => {
        if (disposed) return
        const repaired = answers.map((item) => ({ ...item, answerIndex: missing[item.answerIndex].answerIndex }))
        for (const item of repaired) saveSpeakingRewrite(owner, item.original, item.improved)
        setCoaching(repaired)
        onImprovedRef.current?.(
          [...(evaluation.improvedAnswers ?? []), ...repaired].sort((a, b) => a.answerIndex - b.answerIndex),
        )
      })
      .catch(() => {
        /* The score stays visible; each original answer retains its retry action. */
      })
      .finally(() => {
        if (!disposed) setCoachingPending(false)
      })
    return () => {
      disposed = true
    }
    // One automatic recovery per set of answers; callback/result updates must
    // not start duplicate requests or create an automatic retry loop.
  }, [answerKey, autoImprove, unavailable, owner])
  const improvedAnswers = [
    ...(evaluation.improvedAnswers ?? []).filter(
      (item) => !coaching.some((answer) => answer.answerIndex === item.answerIndex),
    ),
    ...coaching,
  ]

  const notes = (
    <>
      {' '}
      <p className="mt-3 text-[10px] leading-5 text-slate-500">
        {unavailable ? (
          <UiText text={'No band was awarded. Your answers are available for another assessment.'} />
        ) : evaluation.assessmentMode === 'audio' ? (
          <UiText
            text={
              'IELTS-style practice estimate using your answers and recordings. Four criteria carry equal weight. This is not an official IELTS score.'
            }
          />
        ) : (
          <UiText
            text={
              'This estimate uses your transcribed answers. Pronunciation was not assessed; it needs audio or examiner review.'
            }
          />
        )}{' '}
        <a
          href="https://ielts.org/cdn/ielts-guides/ielts-speaking-band-descriptors.pdf"
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-ivy-700 underline"
        >
          <UiText text={'Official IELTS Speaking descriptors'} />
        </a>
      </p>
      {unavailable && onRegrade && !reviewMode && (
        <div className="surface-card mt-4 p-4">
          <p role="alert" className="mb-2 text-sm text-slate-700">
            {evaluation.summary}
          </p>
          <p className="mb-3 text-sm text-slate-600">
            <UiText text={'Retry AI feedback without taking the test again.'} />
          </p>
          <button onClick={onRegrade} className="assessment-primary">
            <Sparkles size={15} />
            <UiText text={'Retry AI feedback'} />
          </button>
        </div>
      )}
    </>
  )
  const analysis = (
    <SpeakingReviewWorkbench
      evaluation={{ ...evaluation, improvedAnswers }}
      transcript={transcript ?? []}
      pending={coachingPending}
      onImprovedAnswers={onImprovedAnswers}
    />
  )

  const leaderboard = (
    <>
      {' '}
      {testId && (
        <details className="ir-glass mt-6 p-5">
          <summary className="cursor-pointer font-bold">
            <UiText text={'Test leaderboard'} />
          </summary>
          <div className="mt-5">
            <TestLeaderboard testId={testId} title={modeLabel} eligible={!unavailable} />
          </div>
        </details>
      )}
    </>
  )
  if (!embedded)
    return (
      <SpeakingReport
        {...{
          evaluation: { ...evaluation, improvedAnswers },
          transcript: transcript ?? [],
          modeLabel,
          date,
          testId,
          onExit,
          onRetry,
          reviewMode,
          analysis,
          notes,
          leaderboard,
        }}
      />
    )
  return (
    <div className="speaking-review-studio speaking-result-embedded">
      {embedded && <p className="mt-3 text-sm leading-7 text-slate-600">{evaluation.summary}</p>}
      <div className="speaking-criteria-compact">
        {CRITERIA.map(({ key, label }) => (
          <div key={key} className="surface-card">
            <p>
              <UiText text={label} />
            </p>
            <strong>
              {unavailable || (key === 'pronunciationBand' && evaluation.assessmentMode !== 'audio') ? (
                <span>&mdash;</span>
              ) : (
                (evaluation[key] as number).toFixed(1)
              )}
            </strong>
            {key === 'pronunciationBand' && evaluation.assessmentMode !== 'audio' && (
              <small>
                <UiText text={'Not assessed'} />
              </small>
            )}
          </div>
        ))}
      </div>
      {notes}
      {analysis}
      {leaderboard}
    </div>
  )
}
