import { useState } from 'react'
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

type Review = Pick<WritingEvaluation, 'overallBand' | 'errors'>
export default function WritingReviewWorkbench({ evaluation, original }: { evaluation: Review; original: string }) {
  const { language } = useCopy()
  const t = (en: string, uz: string, ru: string) => language.startsWith('uz') ? uz : language.startsWith('ru') ? ru : en
  return <section className="assessment-studio writing-review-workbench writing-review-compact" aria-label={t('Writing analysis', 'Writing tahlili', 'Анализ Writing')}>
    <header className="writing-review-heading">
      <div><span>{t('Your original response', 'Siz yozgan javob', 'Ваш исходный ответ')}</span><h3>Band <strong>{evaluation.overallBand.toFixed(1)}</strong><small> / 9</small></h3></div>
      <span className="writing-review-estimate">{t('AI practice estimate', 'AI taxminiy bahosi', 'Учебная оценка ИИ')}</span>
    </header>
    <div className="assessment-panel">
      <div className="assessment-legend"><span><del>Aa</del> {t('Error', 'Xato', 'Ошибка')}</span><span><ins>Aa</ins> {t('Correction', 'To‘g‘ri shakli', 'Исправление')}</span></div>
      <InlineCorrections text={original} errors={evaluation.errors} showReasons />
      {!evaluation.errors.length && <p className="writing-review-clear">{t('No clear errors were identified in this response.', 'Bu javobda aniq xato topilmadi.', 'Явных ошибок в этом ответе не обнаружено.')}</p>}
    </div>
  </section>
}
