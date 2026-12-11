import { CalendarDays, ChevronDown, ChevronRight, PenLine } from 'lucide-react'
import { useCopy } from '@/i18n/interface'
import type { ResultRecord } from '@/utils/resultsHistory'
import type { WritingAnalysisEntry } from '@/utils/writingAnalysisStorage'

export default function WritingResultRow({ record, open, onToggle, onAnalyze, dateLabel }: {
  record: ResultRecord; open: boolean; onToggle: () => void; onAnalyze: (entry: WritingAnalysisEntry) => void; dateLabel: string
}) {
  const { language, c } = useCopy()
  const t = (en: string, uz: string, ru: string) => language.startsWith('uz') ? uz : language.startsWith('ru') ? ru : en
  const panelId = `writing-tasks-${record.id}`
  return <li className={`mr-row mr-writing-row tone-${record.tone}${open ? ' is-open' : ''}`}>
    <button type="button" className="mr-writing-toggle" aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
      <span className="mr-seq">#{record.sequence}</span>
      <span className="mr-mark is-ielts"><PenLine aria-hidden="true" /><small>IELTS</small></span>
      <span className="mr-row-main"><span className="mr-row-kind">IELTS · Writing</span><strong className="mr-writing-title">{record.title}</strong><span className="mr-row-meta"><span><CalendarDays aria-hidden="true" />{dateLabel}</span><span>Task 1 + Task 2</span></span></span>
      <span className="mr-score"><b>{record.score?.value ?? '—'}</b><small>{c('Overall')}</small></span>
      <span className="mr-analyze mr-writing-expand">{t('Tasks', 'Topshiriqlar', 'Задания')}<ChevronDown aria-hidden="true" /></span>
    </button>
    {open && <div className="mr-writing-panel" id={panelId}>
      <ol className="mr-writing-tasks">{(['task1', 'task2'] as const).map((taskType, index) => {
        const entry = record.writing?.entries.find(item => item.taskType === taskType)
        return <li key={taskType} className="mr-writing-task">
          <span className="mr-writing-task-icon"><PenLine size={20} aria-hidden="true" /></span>
          <span className="mr-writing-task-copy"><strong>Task {index + 1}</strong><small>{index === 0 ? t('One-third of the overall band', 'Umumiy bandning uchdan bir qismi', 'Треть общего балла') : t('Two-thirds of the overall band', 'Umumiy bandning uchdan ikki qismi', 'Две трети общего балла')}</small></span>
          <span className="mr-writing-task-band"><b>{entry && Number.isFinite(entry.overallBand) ? entry.overallBand.toFixed(1) : '—'}</b><small>{c('Band')}</small></span>
          <button type="button" className="mr-mock-analyze" disabled={!entry} title={entry ? undefined : t('This task report is not saved on this device.', 'Bu topshiriq tahlili ushbu qurilmada saqlanmagan.', 'Отчёт по этому заданию не сохранён на устройстве.')} onClick={() => entry && onAnalyze(entry)} aria-label={`${c('Analyze')} Task ${index + 1}`}>{c('Analyze')}<ChevronRight size={15} aria-hidden="true" /></button>
        </li>
      })}</ol>
      <p className="mr-writing-weight">{t('Task 2 carries twice the weight of Task 1.', 'Task 2 bahosi Task 1 ga nisbatan ikki baravar hisoblanadi.', 'Оценка Task 2 имеет двойной вес по сравнению с Task 1.')}</p>
    </div>}
  </li>
}
