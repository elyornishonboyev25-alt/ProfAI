import { useId, useState, type ReactNode } from 'react'
import { ArrowRight, CheckCircle2, Info } from 'lucide-react'
import WritingAnnotatedResponse, { locateWritingEdits } from './WritingAnnotatedResponse'
import './writing-review.css'
import type { WritingEvaluation, WritingError } from '@/services/geminiAI'
import { useCopy } from '@/i18n/interface'
import '@/styles/assessment-studio.css'

export function InlineCorrections({ text, errors, showReasons = false }: { text: string; errors: WritingError[]; showReasons?: boolean }) {
  const [dismissed, setDismissed] = useState<number | null>(null)
  const ranges: Array<{ start: number; end: number; error: WritingError }> = []
  for (const error of errors) {
    if ((!showReasons && error.category === 'task') || !error.original || error.original === error.corrected) continue
    let start = text.indexOf(error.original)
    while (start >= 0 && ranges.some(range => start < range.end && start + error.original.length > range.start)) start = text.indexOf(error.original, start + 1)
    if (start >= 0) ranges.push({ start, end: start + error.original.length, error })
  }
  ranges.sort((a, b) => a.start - b.start)
  let end = 0
  return <p className="assessment-annotated">{ranges.map(range => {
    const before = text.slice(end, range.start)
    end = range.end
    return <span key={`${range.start}-${range.end}`}>{before}<span className="assessment-edit" title={range.error.explanation}
      tabIndex={showReasons ? 0 : undefined} data-dismissed={dismissed === range.start || undefined}
      onFocus={showReasons ? () => setDismissed(null) : undefined} onMouseEnter={showReasons ? () => setDismissed(null) : undefined}
      onClick={showReasons ? event => { setDismissed(null); event.currentTarget.focus() } : undefined}
      onKeyDown={showReasons ? event => { if (event.key === 'Escape') { setDismissed(range.start); event.currentTarget.blur() } } : undefined}
      aria-label={showReasons ? `${range.error.original}: ${range.error.corrected}. ${range.error.explanation}` : undefined}>
      <del>{range.error.original}</del>{' '}<span aria-hidden="true">→</span>{' '}<ins>{range.error.corrected}</ins>
      {showReasons && <span className="writing-edit-reason" role="tooltip">{range.error.explanation}</span>}
    </span></span>
  })}{text.slice(end)}</p>
}

type Review = Pick<WritingEvaluation, 'overallBand' | 'errors'> & Partial<Pick<WritingEvaluation, 'taskAchievement' | 'coherenceCohesion' | 'lexicalResource' | 'grammaticalRange'>>
export default function WritingReviewWorkbench({ evaluation, original, taskSelector, wordCount, taskType, intro, prompt }: { intro?: ReactNode; prompt?: string; evaluation: Review; original: string; taskSelector?: ReactNode; wordCount?: number; taskType?: 'task1' | 'task2' }) {
  const { language } = useCopy()
  const t = (en: string, uz: string, ru: string) => language.startsWith('uz') ? uz : language.startsWith('ru') ? ru : en
  const id = useId()
  const [selected, setSelected] = useState<number | null>(null)
  const [expanded, setExpanded] = useState(false)
  const edits = locateWritingEdits(original, evaluation.errors)
  const band = Number.isFinite(evaluation.overallBand) && evaluation.overallBand >= 0 && evaluation.overallBand <= 9 ? evaluation.overallBand : null
  const circumference = 2 * Math.PI * 54
  const criteria = [
    { code: 'TA', label: taskType === 'task2' ? t('Task response', 'Topshiriqqa javob', 'Ответ на задание') : t('Task achievement', 'Topshiriqning bajarilishi', 'Выполнение задания'), value: evaluation.taskAchievement },
    { code: 'CC', label: t('Coherence & cohesion', 'Mantiq va bog‘liqlik', 'Связность и логика'), value: evaluation.coherenceCohesion },
    { code: 'LR', label: t('Lexical resource', 'Lug‘at boyligi', 'Лексический запас'), value: evaluation.lexicalResource },
    { code: 'GRA', label: t('Grammar range & accuracy', 'Grammatika va aniqlik', 'Грамматика и точность'), value: evaluation.grammaticalRange },
  ]
  const words = typeof wordCount === 'number' && Number.isFinite(wordCount) && wordCount >= 0 ? Math.round(wordCount) : original.trim() ? original.trim().split(/\s+/).length : 0
  const selectCorrection = (index: number) => {
    setSelected(index)
    const target = document.getElementById(`${id}-edit-${index}`)
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
  }
  return <section className="assessment-studio writing-review-workbench writing-review-compact wr-review" aria-label={t('Writing analysis', 'Writing tahlili', 'Анализ Writing')}>
    <div className="wr-review-grid">
      {intro}
      <article className="wr-paper wr-glass">
        {intro ? <header className="ink-paper"><div>
          <h2>{t('Your response', 'Sizning javobingiz', 'Ваш ответ')}</h2>
          <strong>{words} {t('words', 'so‘z', 'слов')}</strong>
          {prompt && <p><b>{taskType === 'task1' ? 'Task 1' : 'Task 2'}: </b>{prompt}</p>}
        </div></header> : <header className="wr-paper-heading"><h2>{t('Your response', 'Sizning javobingiz', 'Ваш ответ')}</h2>{taskSelector}
          <div className="assessment-legend wr-legend"><span><del>Aa</del>{t('Error', 'Xato', 'Ошибка')}</span><span><ins>Aa</ins>{t('Correction', 'To‘g‘ri shakli', 'Исправление')}</span></div>
        </header>}
        <div className="assessment-panel wr-essay-body">{original.trim() ? <WritingAnnotatedResponse text={original} edits={edits} selected={selected} onSelect={setSelected} idPrefix={id} /> : <p className="wr-empty-answer">{t('No response recorded.', 'Javob yozilmagan.', 'Ответ не записан.')}</p>}</div>
      </article>
      <aside className="wr-insights" aria-label={t('Band and corrections', 'Band va tuzatishlar', 'Балл и исправления')}>
        <section className="wr-score wr-glass" aria-label={t('Band score', 'Band bahosi', 'Балл')}>
          <div className="wr-score-ring"><svg viewBox="0 0 128 128" aria-hidden="true"><defs><linearGradient id={`${id}-ring`} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="var(--writing-accent-start, #527eb5)" /><stop offset="100%" stopColor="var(--writing-accent-end, #152236)" /></linearGradient></defs><circle cx="64" cy="64" r="54" fill="none" stroke="var(--writing-ring-track, #d9e6f7)" strokeWidth="10" /><circle cx="64" cy="64" r="54" fill="none" stroke={`url(#${id}-ring)`} strokeWidth="10" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - (band ?? 0) / 9)} transform="rotate(-90 64 64)" /></svg>
            <div className="writing-review-heading"><span className="wr-sr-only">Band </span><strong>{band === null ? '—' : band.toFixed(1)}</strong><small>/ 9</small></div>
          </div>
          <div className="wr-score-copy"><h2>{t('Band score', 'Band bahosi', 'Балл')}</h2>{intro && <strong>{band === null ? '—' : band.toFixed(1)}</strong>}<p>{t('AI practice estimate', 'AI taxminiy bahosi', 'Учебная оценка ИИ')}</p><span className="wr-complete"><CheckCircle2 size={14} />{t('Assessment complete', 'Tekshiruv yakunlandi', 'Проверка завершена')}</span></div>
        </section>
        <section className="wr-metrics wr-glass" aria-label={t('Assessment breakdown', 'Baholash mezonlari', 'Критерии оценки')}>
          <header><h2>{t('Assessment breakdown', 'Baholash mezonlari', 'Критерии оценки')}</h2><span className="wr-word-count"><strong>{words}</strong>{t('words', 'so‘z', 'слов')}</span></header>
          <dl>{criteria.map(criterion => {
            const value = typeof criterion.value === 'number' && Number.isFinite(criterion.value) && criterion.value >= 0 && criterion.value <= 9 ? criterion.value : null
            return <div key={criterion.code} data-writing-criterion={criterion.code}><dt><abbr title={criterion.label}>{criterion.code}</abbr><span>{criterion.label}</span></dt><dd><span className="wr-criterion-track" aria-hidden="true"><span style={{ width: `${(value ?? 0) / 9 * 100}%` }} /></span><strong>{value === null ? '—' : value.toFixed(1)}</strong></dd></div>
          })}</dl>
        </section>
        <section className="wr-corrections wr-glass" aria-labelledby={`${id}-corrections-title`}>
          <header><h2 id={`${id}-corrections-title`}>{t('Corrections', 'Tuzatishlar', 'Исправления')}</h2><span className="wr-count">{edits.length}</span></header>
          {edits.length ? <>
            <ol className="wr-correction-list">{edits.slice(0, expanded ? edits.length : 6).map((edit, index) => <li key={`${edit.start}-${edit.end}`}>
              <button type="button" id={`${id}-correction-${index}`} className="wr-correction" aria-pressed={selected === index} aria-controls={`${id}-edit-${index}`} onClick={() => selectCorrection(index)}>
                <span className="wr-reference" aria-hidden="true">{index + 1}</span><span className="wr-correction-content"><span className="wr-correction-pair"><del>{edit.error.original}</del><ArrowRight size={15} aria-hidden="true" /><ins>{edit.error.corrected}</ins></span><span className="wr-explanation">{edit.error.explanation}</span></span>
              </button>
            </li>)}</ol>
            {edits.length > 6 && <button type="button" className="wr-show-more" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>{expanded ? t('Show fewer corrections', 'Kamroq ko‘rsatish', 'Показать меньше') : `${t('Show all corrections', 'Barcha tuzatishlar', 'Все исправления')} (${edits.length})`}</button>}
            <p className="wr-hint"><Info size={15} /><span>{t('Select a correction to find it in your response.', 'Tuzatishni tanlab, matndagi joyini ko‘ring.', 'Выберите исправление, чтобы найти его в ответе.')}</span></p>
          </> : <p className="writing-review-clear"><CheckCircle2 size={20} /><span>{t('No clear errors were identified in this response.', 'Bu javobda aniq xato topilmadi.', 'Явных ошибок в этом ответе не обнаружено.')}</span></p>}
        </section>
      </aside>
    </div>
  </section>
}
