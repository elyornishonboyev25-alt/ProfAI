import WritingMockResponse from '@/components/writing/WritingMockResponse'
import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import { useBillingText } from '@/features/billing/copy'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowUpRight, BookOpen, CheckCircle2, Headphones, Mic2, PenSquare, Trophy, X } from 'lucide-react'
import ImprovedResponse from './ImprovedResponse'
import SpeakingResult from '@/components/speaking/SpeakingResult'
import { calculateFullMockOverallBand, getFullMockResults, saveFullMockSectionResult } from '@/utils/ieltsMockCatalog'
import type { FullMockEntry, FullMockSectionResult, MockSection, MockSectionKey } from '@/utils/ieltsMockCatalog'
import './full-mock-results.css'

const icons = { listening: Headphones, reading: BookOpen, writing: PenSquare, speaking: Mic2 }

export default function FullMockResults({ mock, results, onBack, onReview, onRegrade, onResume, readOnly = false }: {
  mock: FullMockEntry
  results: Partial<Record<MockSectionKey, FullMockSectionResult>>
  overall: number | null
  onRegrade?: () => Promise<void>
  onResume?: () => void
  onBack: () => void
  onReview: (section: MockSection) => void
  readOnly?: boolean
}) {
  const { c: uiCopy } = useCopy()
  const text = useBillingText()
  const complete = mock.sections.every(section => !!results[section.key])
  const missingUnavailable = mock.sections.some(section => !section.available && !results[section.key])
  const [selected, setSelected] = useState<MockSectionKey | null>(null)
  const [regrading, setRegrading] = useState(false)
  const [error, setError] = useState('')
  const regradeCallback = useRef(onRegrade)
  regradeCallback.current = onRegrade
  const regradeInFlight = useRef(false)
  const retryTimer = useRef<ReturnType<typeof window.setTimeout>>()
  const overall = calculateFullMockOverallBand(results)
  const detailRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!selected) return
    detailRef.current?.focus({ preventScroll: true })
    detailRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' })
  }, [selected])
  const regrade = useCallback(async () => {
    if (regradeInFlight.current || !regradeCallback.current) return
    window.clearTimeout(retryTimer.current)
    regradeInFlight.current = true
    setRegrading(true); setError('')
    try { await regradeCallback.current() } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not complete the assessment. Please retry.') }
    finally { regradeInFlight.current = false; setRegrading(false) }
  }, [])
  const section = mock.sections.find(item => item.key === selected)
  const saved = selected ? results[selected] : undefined
  const objective = selected === 'listening' || selected === 'reading'
  const pending = saved?.assessmentStatus === 'pending'
  const speakingPending = results.speaking?.assessmentStatus === 'pending'
  const canRegrade = !!onRegrade
  useEffect(() => {
    if (!speakingPending || readOnly || !canRegrade) return
    // Recover old pending attempts when their report opens, and when a lost
    // connection returns. One scheduled retry avoids a perpetual paid AI loop.
    const retry = () => { if (navigator.onLine !== false) void regrade() }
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
  return <main className="full-mock-results workspace-page">
    <div className="full-mock-results-content">
      <nav><button type="button" onClick={onBack}><ArrowLeft size={16} /> {complete ? <UiText text={"All mocks"} /> : text('Exam overview', 'Imtihon sahifasi', 'Обзор экзамена')}</button><span><UiText text={"IELTS ACADEMIC · FULL MOCK"} /> {String(mock.index).padStart(2, '0')}</span><span className="full-mock-results-complete"><CheckCircle2 size={15} /> {complete ? <UiText text={"Completed"} /> : text('In progress', 'Davom etmoqda', 'В процессе')}</span></nav>
      <header className="full-mock-results-hero">
        <div><p className="full-mock-results-eyebrow"><UiText text={"IELTS ACADEMIC · PRACTICE TEST REPORT"} /></p><h1><UiText text={"Full Mock"} /> {mock.index}<br /><span>{complete ? <UiText text={"Your overall result."} /> : text('Your saved results.', 'Saqlangan natijalaringiz.', 'Ваши сохранённые результаты.')}</span></h1><p>{complete ? <UiText text={"Your complete test result in one place. Select a skill card below to review that section."} /> : text('Your completed sections are saved. Review them now and return to finish your test.', 'Tugallangan bo‘limlar saqlangan. Natijalarni ko‘ring va testni yakunlash uchun qayting.', 'Завершённые разделы сохранены. Посмотрите результаты и вернитесь, чтобы закончить тест.')}</p><div className="full-mock-results-calculation" aria-label={uiCopy("Overall band calculation")}>{overall === null ? <span><UiText text={"Overall will appear when all four section scores are ready."} /></span> : <><span>({mock.sections.map(item => results[item.key]!.band.toFixed(1)).join(' + ')}) ÷ 4</span><strong>= {Number(average.toFixed(3))}</strong><span>→</span><strong><UiText text={"Band"} /> {overall.toFixed(1)}</strong></>}</div></div>
        <aside aria-label={uiCopy("Overall band")} className="mock-run-overall is-complete"><div><Trophy size={18} /> <UiText text={"OVERALL BAND"} /></div><p className="mock-run-band">{overall === null ? '—' : overall.toFixed(1)}<span>/ 9.0</span></p><small>{overall === null ? complete ? <UiText text={"Test complete · Speaking assessment pending"} /> : text('Complete all four sections for an overall band', 'Umumiy band uchun to‘rtta bo‘limni tugating', 'Завершите четыре раздела для общего балла') : <UiText text={"IELTS overall rounding · Practice result"} />}</small></aside>
      </header>
      <div className="full-mock-results-heading"><h2><UiText text={"Your four skills"} /></h2><p><UiText text={"Select a card to see the section result"} /></p></div>
      <div className="full-mock-results-skills" role="group" aria-label={uiCopy("Section results")}>
        {mock.sections.map(item => {
          const result = results[item.key]
          const Icon = icons[item.key]
          return <button type="button" disabled={!result} id={`result-card-${item.key}`} aria-expanded={selected === item.key} aria-controls={selected === item.key ? 'full-mock-result-detail' : undefined}
            key={item.key} className={`mock-run-section full-mock-result-card ${selected === item.key ? 'is-selected' : ''}`} onClick={() => setSelected(current => current === item.key ? null : item.key)}>
            <span><Icon size={21} /><span>{item.title}</span>{result && <CheckCircle2 size={15} />}</span><strong className="mock-run-skill-band">{!result || result.assessmentStatus === 'pending' ? '—' : result.band.toFixed(1)}<small>{!result ? text('Not completed', 'Tugallanmagan', 'Не завершён') : result.assessmentStatus === 'pending' ? <UiText text={"Assessment pending"} /> : <UiText text={"band score"} />}</small></strong>
            <span className="full-mock-result-meta">{!result ? text('Finish this section to receive a score', 'Ball olish uchun bo‘limni tugating', 'Завершите раздел, чтобы получить оценку') : result.result ? <UiText text={"{{value1}} / {{value2}} correct"} values={{ value1: String(result.result.correctAnswers), value2: String(result.result.totalQuestions) }} /> : item.key === 'writing' ? 'Task 1 + Task 2' : 'Parts 1–3'}</span>
            <span className="full-mock-result-review">{result ? <><UiText text={"Review"} /> {item.title.toLowerCase()} <ArrowUpRight size={14} /></> : text('Awaiting your session', 'Sessiya kutilmoqda', 'Ожидает прохождения')}</span>
          </button>
        })}
      </div>
      {!complete && <div className="full-mock-assessment-notice is-incomplete" role="status"><div><h3>{text('Your progress is safe', 'Natijalaringiz saqlangan', 'Ваш прогресс сохранён')}</h3><p>{missingUnavailable ? text('A remaining section is unavailable. Your completed results are saved; choose a complete mock for an overall band.', 'Qolgan bo‘limlardan biri mavjud emas. Natijalaringiz saqlangan; umumiy band uchun to‘liq mock tanlang.', 'Один из оставшихся разделов недоступен. Результаты сохранены; выберите полный тест для общего балла.') : text('Unfinished sections have no band yet. Your overall band appears only after all four scores are ready.', 'Tugallanmagan bo‘limlarga hali ball berilmagan. Umumiy band to‘rtta ball tayyor bo‘lgach chiqadi.', 'Незавершённые разделы пока без оценки. Общий балл появится после всех четырёх оценок.')}</p></div>{onResume && <button type="button" className="mock-run-review" onClick={onResume}>{text('Continue test', 'Testni davom ettirish', 'Продолжить тест')} <ArrowUpRight size={16} /></button>}</div>}
      {speakingPending && <div className="full-mock-assessment-notice" role="status"><div><h3><UiText text={"Your answers are saved"} /></h3><p><UiText text={"All four sections are complete. Your overall band will appear after Speaking is assessed."} /></p></div>{onRegrade && !readOnly && <button type="button" disabled={regrading} className="mock-run-review" onClick={() => void regrade()}>{regrading ? <UiText text={"Assessing your saved recordings..."} /> : <UiText text={"Retry Speaking assessment"} />}</button>}</div>}
      {error && <p role="alert" className="full-mock-assessment-error">{error}</p>}
      {selected && section && saved && <section ref={detailRef} tabIndex={-1} aria-labelledby="full-mock-section-title" id="full-mock-result-detail" className="full-mock-result-detail" key={selected}>
        <header><div><p className="full-mock-results-eyebrow"><UiText text={"SECTION RESULT"} /></p><h2 id="full-mock-section-title">{section.title} <span>{pending ? <UiText text={"Assessment pending"} /> : saved.band.toFixed(1)}</span></h2></div>{objective && saved.result && <button type="button" className="mock-run-review" onClick={() => onReview(section)}><UiText text={"Review answers"} /> <ArrowUpRight size={16} /></button>}<button type="button" className="full-mock-result-close" onClick={closeSection} aria-label={uiCopy("Close section review")}><X size={18} /></button></header>
        {saved.result && <div className="full-mock-result-stats"><div><strong>{saved.result.correctAnswers}<small> / {saved.result.totalQuestions}</small></strong><span><UiText text={"Correct answers"} /></span></div><div><strong>{Math.round(saved.result.correctAnswers / Math.max(1, saved.result.totalQuestions) * 100)}<small>%</small></strong><span><UiText text={"Accuracy"} /></span></div><div><strong>{Math.round(saved.result.timeSpent / 60)}<small> <UiText text={"min"} /></small></strong><span><UiText text={"Time used"} /></span></div></div>}
        {selected !== 'writing' && saved.summary && <p className="mock-run-summary">{saved.summary}</p>}
        <div className="mock-run-section-review">
          {selected === 'speaking' && saved.speaking ? <SpeakingResult evaluation={saved.speaking.evaluation} transcript={saved.speaking.transcript} modeLabel={section.title} reviewMode embedded hideVocabularyReview autoImprove={!readOnly} onRetry={() => {}} onExit={onBack} onImprovedAnswers={improvedAnswers => {
            if (readOnly) return
            const current = getFullMockResults(mock.id).speaking
            if (!current?.speaking || current.completedAt !== saved.completedAt) return
            improvedAnswers = [...(current.speaking.evaluation.improvedAnswers ?? []).filter(item => !improvedAnswers.some(answer => answer.answerIndex === item.answerIndex)), ...improvedAnswers].sort((a, b) => a.answerIndex - b.answerIndex)
            let answerIndex = 0
            saveFullMockSectionResult(mock.id, 'speaking', { ...current, speaking: { ...current.speaking, evaluation: { ...current.speaking.evaluation, improvedAnswers } }, review: current.review?.map(item => {
              if (item.label !== 'Your answer') return item
              const index = answerIndex++
              return { ...item, improvedVersion: improvedAnswers.find(answer => answer.answerIndex === index && answer.original === item.response)?.improved }
            }) })
          }} /> : selected === 'writing' ? saved.review?.map((item, index) => <WritingMockResponse key={index} item={item} testId={saved.testId} completedAt={saved.completedAt} />) : !!saved.review?.length && <details open><summary><UiText text={"Your responses and feedback"} /></summary><div className="mock-run-responses">{saved.review.map((item, index) => <div key={index}><h4><UiText text={item.label} /></h4><p>{item.response || <UiText text={"No response recorded."} />}</p>{item.feedback && <p className="mock-run-feedback">{item.feedback}</p>}{(selected === 'speaking' && item.label === 'Your answer') && item.response.trim() && <ImprovedResponse text={item.improvedVersion} speakingAnswer={selected === 'speaking' ? item.response : undefined} onImproved={improvedVersion => {
            if (readOnly) return
            const current = getFullMockResults(mock.id)[selected]
            if (!current || current.completedAt !== saved.completedAt) return
            saveFullMockSectionResult(mock.id, selected, { ...current, review: current.review?.map((response, position) => position === index ? { ...response, improvedVersion } : response) })
          }} />}</div>)}</div></details>}
        </div>
      </section>}
      <footer><UiText text={"Each skill contributes equally: add the four bands, divide by 4 and round to the nearest half band. Averages ending in .25 round up to .5; .75 rounds up to the next whole band. Writing Task 2 carries twice the weight of Task 1. Listening and Reading use answer keys; Writing and Speaking use AI assessment against IELTS criteria. These are practice estimates."} /></footer>
    </div>
  </main>
}
