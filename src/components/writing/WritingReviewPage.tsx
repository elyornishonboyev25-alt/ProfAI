import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, ChevronRight, FilePenLine, Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useCopy } from '@/i18n/interface'
import { useWritingReviewShell } from '@/hooks/useWritingReviewShell'
import type { WritingEvaluation } from '@/services/geminiAI'
import type { WritingTask } from '@/data/writingTestData'
import WorkspaceToolbar from '@/components/layout/WorkspaceToolbar'
import WritingReviewWorkbench from './WritingReviewWorkbench'
import WritingSourceVisual from './WritingSourceVisual'
import './writing-review.css'

export type WritingReviewReport = {
  id: string
  taskType: 'task1' | 'task2'
  task?: WritingTask | null
  original: string
  evaluation: Pick<WritingEvaluation, 'overallBand' | 'errors'> & Partial<Pick<WritingEvaluation, 'taskAchievement' | 'coherenceCohesion' | 'lexicalResource' | 'grammaticalRange'>>
  wordCount: number
  assessedAt?: string
}

export default function WritingReviewPage({ title, reports, initialTaskId, sectionBand, onExit, onNewWriting }: {
  title: string
  reports: WritingReviewReport[]
  initialTaskId?: string
  sectionBand?: number
  onExit: () => void
  onNewWriting?: () => void
}) {
  useWritingReviewShell()
  const navigate = useNavigate()
  const { language } = useCopy()
  const t = (en: string, uz: string, ru: string) => language.startsWith('uz') ? uz : language.startsWith('ru') ? ru : en
  const [selected, setSelected] = useState(initialTaskId ?? reports[0]?.id)
  const active = reports.find(report => report.id === selected) ?? reports[0]
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { window.scrollTo(0, 0); heading.current?.focus({ preventScroll: true }) }, [])
  if (!active) return null
  const date = active.assessedAt ? new Date(active.assessedAt) : null
  const dateLabel = date && Number.isFinite(date.getTime()) ? date.toLocaleString(language.startsWith('uz') ? 'uz-UZ' : language.startsWith('ru') ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null
  return <section className="writing-review-page" aria-label={t('Writing review', 'Writing tahlili', 'Анализ Writing')}>
    <div className="wr-topbar">
      <nav className="wr-breadcrumbs" aria-label={t('Breadcrumb', 'Sahifa yo‘li', 'Навигация')}>
        <button type="button" className="wr-icon-button" onClick={onExit} aria-label={t('Back to Tests', 'Testlarga qaytish', 'Назад к тестам')}><ArrowLeft size={19} /></button>
        <span>IELTS</span><ChevronRight size={14} /><span>Writing</span><ChevronRight size={14} /><span className="wr-breadcrumb-title">{title}</span>
      </nav>
      <div className="wr-topbar-actions"><WorkspaceToolbar /><button type="button" className="wr-primary" aria-label={t('New Writing', 'Yangi Writing', 'Новый Writing')} onClick={onNewWriting ?? (() => navigate('/ielts/writing/tests'))}><Plus size={17} /><span>{t('New Writing', 'Yangi Writing', 'Новый Writing')}</span></button></div>
    </div>
    <div className="wr-page-content">
      <header className="wr-page-heading">
        <span className="wr-document-icon" aria-hidden="true"><FilePenLine size={28} strokeWidth={1.5} /></span>
        <div><div className="wr-title-row"><h1 ref={heading} tabIndex={-1}>{t('Writing Review', 'Writing tahlili', 'Анализ Writing')}</h1><span className="wr-complete"><Check size={14} />{t('Review complete', 'Tekshiruv yakunlandi', 'Проверка завершена')}</span></div>
          <p>{title} <span aria-hidden="true">·</span> {active.taskType === 'task1' ? 'Task 1' : 'Task 2'}{dateLabel && <> <span aria-hidden="true">·</span> {dateLabel}</>} <span aria-hidden="true">·</span> {active.wordCount} {t('words', 'so‘z', 'слов')}</p>
        </div>
      </header>
      {sectionBand !== undefined && <div className="wr-section-band"><span>{t('Estimated Overall Band', 'Umumiy taxminiy band', 'Общий ориентировочный балл')} <strong>{sectionBand.toFixed(1)}</strong></span><small>{t('Task 2 weighted twice', 'Task 2 ikki baravar og‘irlikka ega', 'Task 2 имеет двойной вес')}</small></div>}
      <WritingReviewWorkbench key={active.id} evaluation={active.evaluation} original={active.original} wordCount={active.wordCount} taskType={active.taskType} taskSelector={reports.length > 1 ? <div className="wr-task-switcher" role="group" aria-label={t('Writing tasks', 'Writing topshiriqlari', 'Задания Writing')}>{reports.map(report => <button key={report.id} type="button" aria-pressed={active.id === report.id} onClick={() => setSelected(report.id)}>{report.taskType === 'task1' ? 'Task 1' : 'Task 2'}</button>)}</div> : <span className="wr-task-label">{active.taskType === 'task1' ? 'Task 1' : 'Task 2'}</span>} />
      <WritingSourceVisual task={active.task} allVisuals />
    </div>
  </section>
}
