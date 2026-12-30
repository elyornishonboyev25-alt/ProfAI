import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, CalendarDays, GraduationCap, Plus } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useCopy } from '@/i18n/interface'
import { useWritingReviewShell } from '@/hooks/useWritingReviewShell'
import type { WritingEvaluation } from '@/services/geminiAI'
import type { WritingTask } from '@/data/writingTestData'
import CrystalHeader from '@/components/dashboard/crystal/CrystalHeader'
import WritingReviewWorkbench from './WritingReviewWorkbench'
import WritingSourceVisual from './WritingSourceVisual'
import './report.css'

export type WritingReviewReport = {
  id: string
  taskType: 'task1' | 'task2'
  task?: WritingTask | null
  original: string
  evaluation: Pick<WritingEvaluation, 'overallBand' | 'errors'> &
    Partial<
      Pick<WritingEvaluation, 'taskAchievement' | 'coherenceCohesion' | 'lexicalResource' | 'grammaticalRange'>
    >
  wordCount: number
  assessedAt?: string
}

export default function WritingReviewPage({
  title,
  reports,
  initialTaskId,
  sectionBand,
  onExit,
  onNewWriting,
}: {
  title: string
  reports: WritingReviewReport[]
  initialTaskId?: string
  sectionBand?: number
  onExit: () => void
  onNewWriting?: () => void
}) {
  useWritingReviewShell(true, true)
  const saved = useLocation().pathname.startsWith('/profile')
  const navigate = useNavigate()
  const { language } = useCopy()
  const t = (en: string, uz: string, ru: string) =>
    language.startsWith('uz') ? uz : language.startsWith('ru') ? ru : en
  const [selected, setSelected] = useState(initialTaskId ?? reports[0]?.id)
  const active = reports.find((report) => report.id === selected) ?? reports[0]
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [])
  if (!active) return null
  const date = active.assessedAt ? new Date(active.assessedAt) : null
  const dateLabel =
    date && Number.isFinite(date.getTime())
      ? date.toLocaleString(language.startsWith('uz') ? 'uz-UZ' : language.startsWith('ru') ? 'ru-RU' : 'en-US', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : null
  return (
    <>
      <div className="ivyCrystal ink-header">
        <CrystalHeader results />
      </div>
      <section className="ink-report" aria-label={title}>
        <div className="ink-actions">
          <button type="button" onClick={onExit}>
            <ArrowLeft size={20} />
            {saved
              ? t('Back to My Results', 'Natijalarimga qaytish', 'К моим результатам')
              : t('Back', 'Orqaga', 'Назад')}
          </button>
          <button type="button" onClick={onNewWriting ?? (() => navigate('/ielts/writing/tests'))}>
            <Plus size={17} />
            {t('New Writing', 'Yangi Writing', 'Новый Writing')}
          </button>
        </div>
        {sectionBand !== undefined && (
          <div className="wr-section-band">
            <span>
              {t('Estimated Overall Band', 'Umumiy taxminiy band', 'Общий ориентировочный балл')}{' '}
              <strong>{sectionBand.toFixed(1)}</strong>
            </span>
            <small>
              {t('Task 2 weighted twice', 'Task 2 ikki baravar og‘irlikka ega', 'Task 2 имеет двойной вес')}
            </small>
          </div>
        )}
        <WritingReviewWorkbench
          key={active.id}
          evaluation={active.evaluation}
          original={active.original}
          wordCount={active.wordCount}
          taskType={active.taskType}
          prompt={active.task?.prompt}
          intro={
            <header className="ink-intro">
              <div>
                <h1 ref={heading} tabIndex={-1}>
                  {t('IELTS Writing Results', 'IELTS Writing natijalari', 'Результаты IELTS Writing')}
                </h1>
                <div className="ink-meta">
                  <div>
                    <GraduationCap size={20} />
                    {reports.length > 1 ? (
                      <div
                        className="wr-task-switcher"
                        role="group"
                        aria-label={t('Writing tasks', 'Writing topshiriqlari', 'Задания Writing')}
                      >
                        {reports.map((report) => (
                          <button
                            key={report.id}
                            type="button"
                            aria-pressed={active.id === report.id}
                            onClick={() => setSelected(report.id)}
                          >
                            {report.taskType === 'task1' ? 'Task 1' : 'Task 2'}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="wr-task-label">{active.taskType === 'task1' ? 'Task 1' : 'Task 2'}</span>
                    )}
                  </div>
                  {dateLabel && (
                    <div>
                      <CalendarDays size={18} />
                      {dateLabel}
                    </div>
                  )}
                </div>
              </div>
            </header>
          }
        />
        <WritingSourceVisual task={active.task} allVisuals />
      </section>
    </>
  )
}
