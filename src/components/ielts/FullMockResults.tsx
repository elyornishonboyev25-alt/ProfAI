import WritingMockResponse from '@/components/writing/WritingMockResponse'
import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import { useBillingText } from '@/features/billing/copy'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowUpRight, CalendarDays, Layers, Play, X } from 'lucide-react'
import ImprovedResponse from './ImprovedResponse'
import SpeakingResult from '@/components/speaking/SpeakingResult'
import {
  calculateFullMockOverallBand,
  getFullMockResults,
  saveFullMockSectionResult,
} from '@/utils/ieltsMockCatalog'
import type { FullMockEntry, FullMockSectionResult, MockSection, MockSectionKey } from '@/utils/ieltsMockCatalog'
import './full-mock-results.css'

import CrystalHeader from '@/components/dashboard/crystal/CrystalHeader'
import { useWritingReviewShell } from '@/hooks/useWritingReviewShell'
import { useLocation, useNavigate } from 'react-router-dom'
import './mock-report.css'

export default function FullMockResults({
  mock,
  results,
  onBack,
  onReview,
  onRegrade,
  onResume,
  readOnly = false,
}: {
  mock: FullMockEntry
  results: Partial<Record<MockSectionKey, FullMockSectionResult>>
  overall: number | null
  onRegrade?: () => Promise<void>
  onResume?: () => void
  onBack: () => void
  onReview: (section: MockSection) => void
  readOnly?: boolean
}) {
  useWritingReviewShell(!readOnly, true)
  const location = useLocation()
  const navigate = useNavigate()
  const profile = location.pathname === '/profile' || location.state?.from === 'profile'
  const { c: uiCopy, language } = useCopy()
  const text = useBillingText()
  const complete = mock.sections.every((section) => !!results[section.key])
  const missingUnavailable = mock.sections.some((section) => !section.available && !results[section.key])
  const [selected, setSelected] = useState<MockSectionKey | null>(
    results.listening ? 'listening' : results.reading ? 'reading' : null,
  )
  const [regrading, setRegrading] = useState(false)
  const [error, setError] = useState('')
  const regradeCallback = useRef(onRegrade)
  regradeCallback.current = onRegrade
  const regradeInFlight = useRef(false)
  const retryTimer = useRef<ReturnType<typeof window.setTimeout>>()
  const overall = calculateFullMockOverallBand(results)
  const detailRef = useRef<HTMLElement>(null)
  const requested = useRef(false)
  useEffect(() => {
    if (!readOnly) window.scrollTo(0, 0)
  }, [readOnly])
  useEffect(() => {
    if (!selected || !requested.current) return
    requested.current = false
    detailRef.current?.focus({ preventScroll: true })
    detailRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' })
  }, [selected])
  const regrade = useCallback(async () => {
    if (regradeInFlight.current || !regradeCallback.current) return
    window.clearTimeout(retryTimer.current)
    regradeInFlight.current = true
    setRegrading(true)
    setError('')
    try {
      await regradeCallback.current()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not complete the assessment. Please retry.')
    } finally {
      regradeInFlight.current = false
      setRegrading(false)
    }
  }, [])
  const section = mock.sections.find((item) => item.key === selected)
  const saved = selected ? results[selected] : undefined
  const objective = selected === 'listening' || selected === 'reading'
  const speakingPending = results.speaking?.assessmentStatus === 'pending'
  const canRegrade = !!onRegrade
  useEffect(() => {
    if (!speakingPending || readOnly || !canRegrade) return
    // Recover old pending attempts when their report opens, and when a lost
    // connection returns. One scheduled retry avoids a perpetual paid AI loop.
    const retry = () => {
      if (navigator.onLine !== false) void regrade()
    }
    retryTimer.current = window.setTimeout(retry, 5000)
    window.addEventListener('online', retry)
    return () => {
      window.clearTimeout(retryTimer.current)
      window.removeEventListener('online', retry)
    }
  }, [speakingPending, results.speaking?.completedAt, mock.id, readOnly, canRegrade, regrade])
  const closeSection = () => {
    const card = document.getElementById(`result-card-${selected}`)
    setSelected(null)
    card?.focus()
  }
  const average = mock.sections.reduce((sum, item) => sum + (results[item.key]?.band ?? 0), 0) / 4
  const date = new Date(
    Math.max(
      ...Object.values(results)
        .map((r) => Date.parse(r.completedAt))
        .filter(Number.isFinite),
    ),
  )
  const score = overall?.toFixed(1) ?? '—'
  return (
    <>
      <div className="ivyCrystal fm-nav">
        <CrystalHeader results />
      </div>
      <main className="fm-report">
        <button
          type="button"
          className="fm-back"
          onClick={profile && !readOnly ? () => navigate('/profile') : onBack}
        >
          <ArrowLeft size={20} />
          {profile ? (
            text('Back to My Results', 'Natijalarimga qaytish', 'К моим результатам')
          ) : readOnly ? (
            <UiText text="Close review" />
          ) : complete ? (
            <UiText text="All mocks" />
          ) : (
            text('Exam overview', 'Imtihon sahifasi', 'Обзор экзамена')
          )}
        </button>
        <header className="fm-top">
          <div className="fm-title">
            <i className="fm-art fm-board" />
            <div>
              <h1 autoFocus={readOnly} tabIndex={-1}>
                {text('IELTS Full Mock Results', 'IELTS Full Mock natijalari', 'Результаты IELTS Full Mock')}
              </h1>
              <div className="fm-tags">
                <span>
                  <Layers size={20} />
                  Full Mock {String(mock.index).padStart(2, '0')}
                </span>
                {Number.isFinite(+date) && (
                  <span>
                    <CalendarDays size={19} />
                    {date.toLocaleDateString(language.startsWith('en') ? 'en-US' : language, {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                )}
              </div>
            </div>
          </div>
          <aside className="fm-band">
            <i className="fm-art fm-cup" />
            <div
              className="fm-ring"
              style={{ background: 'conic-gradient(#043bff ' + ((overall ?? 0) / 9) * 100 + '%,#e1e7f4 0)' }}
            >
              <strong>
                {score}
                <small>/ 9</small>
              </strong>
            </div>
            <div>
              <UiText text="Overall band" />
              <strong>{score}</strong>
            </div>
          </aside>
        </header>
        <h2 className="fm-skills-title">
          <UiText text="Your four skills" />
        </h2>
        <div className="fm-skills" role="group" aria-label={uiCopy('Section results')}>
          {mock.sections.map((item) => {
            const result = results[item.key]
            const waiting = result?.assessmentStatus === 'pending'
            return (
              <button
                type="button"
                disabled={!result}
                id={`result-card-${item.key}`}
                aria-expanded={selected === item.key}
                aria-controls={selected === item.key ? 'full-mock-result-detail' : undefined}
                key={item.key}
                onClick={() => {
                  requested.current = true
                  setSelected((current) => (current === item.key ? null : item.key))
                }}
              >
                <i className={'fm-art fm-' + item.key} />
                <span className="fm-skill">
                  {item.title}
                  <strong>{!result || waiting ? '—' : result.band.toFixed(1)}</strong>
                  <small>
                    {!result ? (
                      text('Not completed', 'Tugallanmagan', 'Не завершён')
                    ) : waiting ? (
                      <UiText text="Assessment pending" />
                    ) : result.result ? (
                      <UiText
                        text="{{value1}} / {{value2}} correct"
                        values={{
                          value1: String(result.result.correctAnswers),
                          value2: String(result.result.totalQuestions),
                        }}
                      />
                    ) : item.key === 'writing' ? (
                      'Task 1 & Task 2'
                    ) : item.key === 'speaking' ? (
                      'Parts 1–3'
                    ) : (
                      <UiText text="band score" />
                    )}
                  </small>
                </span>
                <span className="fm-review">
                  {result ? (
                    <UiText text="Review" />
                  ) : (
                    text('Awaiting your session', 'Sessiya kutilmoqda', 'Ожидает прохождения')
                  )}
                </span>
              </button>
            )
          })}
        </div>
        {!complete && (
          <div className="full-mock-assessment-notice is-incomplete" role="status">
            <div>
              <h3>{text('Your progress is safe', 'Natijalaringiz saqlangan', 'Ваш прогресс сохранён')}</h3>
              <p>
                {missingUnavailable
                  ? text(
                      'A remaining section is unavailable. Your completed results are saved; choose a complete mock for an overall band.',
                      'Qolgan bo‘limlardan biri mavjud emas. Natijalaringiz saqlangan; umumiy band uchun to‘liq mock tanlang.',
                      'Один из оставшихся разделов недоступен. Результаты сохранены; выберите полный тест для общего балла.',
                    )
                  : text(
                      'Unfinished sections have no band yet. Your overall band appears only after all four scores are ready.',
                      'Tugallanmagan bo‘limlarga hali ball berilmagan. Umumiy band to‘rtta ball tayyor bo‘lgach chiqadi.',
                      'Незавершённые разделы пока без оценки. Общий балл появится после всех четырёх оценок.',
                    )}
              </p>
            </div>
            {onResume && (
              <button type="button" className="mock-run-review" onClick={onResume}>
                {text('Continue test', 'Testni davom ettirish', 'Продолжить тест')} <ArrowUpRight size={16} />
              </button>
            )}
          </div>
        )}
        {speakingPending && (
          <div className="full-mock-assessment-notice" role="status">
            <div>
              <h3>
                <UiText text={'Your answers are saved'} />
              </h3>
              <p>
                <UiText
                  text={
                    'All four sections are complete. Your overall band will appear after Speaking is assessed.'
                  }
                />
              </p>
            </div>
            {onRegrade && !readOnly && (
              <button
                type="button"
                disabled={regrading}
                className="mock-run-review"
                onClick={() => void regrade()}
              >
                {regrading ? (
                  <UiText text={'Assessing your saved recordings...'} />
                ) : (
                  <UiText text={'Retry Speaking assessment'} />
                )}
              </button>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="full-mock-assessment-error">
            {error}
          </p>
        )}
        {selected && section && saved && (
          <section
            ref={detailRef}
            tabIndex={-1}
            aria-labelledby="full-mock-section-title"
            id="full-mock-result-detail"
            className="full-mock-result-detail"
            key={selected}
          >
            <div className="fm-detail">
              <i className={'fm-art fm-' + selected} />
              <h2 id="full-mock-section-title">{section.title}</h2>
              {saved.result && (
                <>
                  <div>
                    <strong>
                      {saved.result.correctAnswers}/{saved.result.totalQuestions}
                    </strong>
                    {text('Correct', 'To‘g‘ri', 'Верно')}
                  </div>
                  <div>
                    <strong>
                      {Math.round((saved.result.correctAnswers / Math.max(1, saved.result.totalQuestions)) * 100)}%
                    </strong>
                    <UiText text="Accuracy" />
                  </div>
                  <div>
                    <strong>
                      {Math.round(saved.result.timeSpent / 60)} <UiText text="min" />
                    </strong>
                    {text('Time spent', 'Sarflangan vaqt', 'Время')}
                  </div>
                </>
              )}
              {objective && saved.result && (
                <button type="button" className="fm-open" onClick={() => onReview(section)}>
                  <Play size={17} fill="currentColor" />
                  <UiText text="Review answers" />
                </button>
              )}
              {!objective && (
                <button
                  type="button"
                  className="fm-close"
                  onClick={closeSection}
                  aria-label={uiCopy('Close section review')}
                >
                  <X />
                </button>
              )}
            </div>
            {selected !== 'writing' && saved.summary && <p className="mock-run-summary">{saved.summary}</p>}
            <div className="mock-run-section-review">
              {selected === 'speaking' && saved.speaking ? (
                <SpeakingResult
                  evaluation={saved.speaking.evaluation}
                  transcript={saved.speaking.transcript}
                  modeLabel={section.title}
                  reviewMode
                  embedded
                  hideVocabularyReview
                  autoImprove={!readOnly}
                  onRetry={() => {}}
                  onExit={onBack}
                  onImprovedAnswers={(improvedAnswers) => {
                    if (readOnly) return
                    const current = getFullMockResults(mock.id).speaking
                    if (!current?.speaking || current.completedAt !== saved.completedAt) return
                    improvedAnswers = [
                      ...(current.speaking.evaluation.improvedAnswers ?? []).filter(
                        (item) => !improvedAnswers.some((answer) => answer.answerIndex === item.answerIndex),
                      ),
                      ...improvedAnswers,
                    ].sort((a, b) => a.answerIndex - b.answerIndex)
                    let answerIndex = 0
                    saveFullMockSectionResult(mock.id, 'speaking', {
                      ...current,
                      speaking: {
                        ...current.speaking,
                        evaluation: { ...current.speaking.evaluation, improvedAnswers },
                      },
                      review: current.review?.map((item) => {
                        if (item.label !== 'Your answer') return item
                        const index = answerIndex++
                        return {
                          ...item,
                          improvedVersion: improvedAnswers.find(
                            (answer) => answer.answerIndex === index && answer.original === item.response,
                          )?.improved,
                        }
                      }),
                    })
                  }}
                />
              ) : selected === 'writing' ? (
                saved.review?.map((item, index) => (
                  <WritingMockResponse
                    key={index}
                    item={item}
                    testId={saved.testId}
                    completedAt={saved.completedAt}
                  />
                ))
              ) : (
                !!saved.review?.length && (
                  <details open>
                    <summary>
                      <UiText text={'Your responses and feedback'} />
                    </summary>
                    <div className="mock-run-responses">
                      {saved.review.map((item, index) => (
                        <div key={index}>
                          <h4>
                            <UiText text={item.label} />
                          </h4>
                          <p>{item.response || <UiText text={'No response recorded.'} />}</p>
                          {item.feedback && <p className="mock-run-feedback">{item.feedback}</p>}
                          {selected === 'speaking' && item.label === 'Your answer' && item.response.trim() && (
                            <ImprovedResponse
                              text={item.improvedVersion}
                              speakingAnswer={selected === 'speaking' ? item.response : undefined}
                              onImproved={(improvedVersion) => {
                                if (readOnly) return
                                const current = getFullMockResults(mock.id)[selected]
                                if (!current || current.completedAt !== saved.completedAt) return
                                saveFullMockSectionResult(mock.id, selected, {
                                  ...current,
                                  review: current.review?.map((response, position) =>
                                    position === index ? { ...response, improvedVersion } : response,
                                  ),
                                })
                              }}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </details>
                )
              )}
            </div>
          </section>
        )}
        <details className="fm-info">
          <summary>
            <UiText text="Overall band calculation" />
          </summary>
          {overall === null ? (
            <UiText text="Overall will appear when all four section scores are ready." />
          ) : (
            <strong>
              ({mock.sections.map((item) => results[item.key]!.band.toFixed(1)).join(' + ')}) ÷ 4 ={' '}
              {Number(average.toFixed(3))} → {score}
            </strong>
          )}
          <footer>
            <UiText
              text={
                'Each skill contributes equally: add the four bands, divide by 4 and round to the nearest half band. Averages ending in .25 round up to .5; .75 rounds up to the next whole band. Writing Task 2 carries twice the weight of Task 1. Listening and Reading use answer keys; Writing and Speaking use AI assessment against IELTS criteria. These are practice estimates.'
              }
            />
          </footer>
        </details>
      </main>
    </>
  )
}
