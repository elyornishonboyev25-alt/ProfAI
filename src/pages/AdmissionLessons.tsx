import { useBillingText } from '@/features/billing/copy'
import {HubBack} from './Journey'
import {useLocation} from 'react-router-dom'
import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, CheckCircle2, Clock3 } from 'lucide-react'
import LucideIcon from '@/components/admission/LucideIcon'
import { getLessons, getLessonsByPhase, lessonPhases, LESSON_COUNT } from '@/data/admission'
import { getCompletedLessons, subscribeLessonProgress } from '@/utils/admissionProgressStore'
import './admission-lessons.css'

export default function AdmissionLessons() {
  const t=useBillingText()
  const {hash}=useLocation()
  useEffect(()=>{
    if(!hash)return
    const frame=requestAnimationFrame(()=>document.getElementById(hash.slice(1))?.scrollIntoView())
    return ()=>cancelAnimationFrame(frame)
  },[hash])
  const { c: uiCopy } = useCopy()
  const [completed, setCompleted] = useState<Set<string>>(() => getCompletedLessons())
  useEffect(() => subscribeLessonProgress(() => setCompleted(getCompletedLessons())), [])

  const orderedLessons = getLessons()
  const completedCount = orderedLessons.filter((lesson) => completed.has(lesson.slug)).length
  const progress = Math.round((completedCount / LESSON_COUNT) * 100)
  const nextLesson = orderedLessons.find((lesson) => !completed.has(lesson.slug))

  return (
    <main className="workspace-page admission-lessons-page">
      <div className="lessons-shell">
        <HubBack/>
        <header className="hub-heading">
            <h1><UiText text="Study Abroad" /> <span><UiText text="Lessons" /></span></h1>
          <p>{t('A complete guide to planning, applying and going abroad.','Chet elda o‘qish va hujjat topshirish bo‘yicha qo‘llanma.','Как подготовиться к учёбе за рубежом и подать документы.')}</p>
        </header>
        <label className="hub-overall"><progress max={100} value={progress}/>{progress}% {t('Complete','Tugallandi','Пройдено')}</label>
        <nav className="lessons-phase-navigation" aria-label={uiCopy("Study-abroad phases")}>
          {lessonPhases.map((phase) => {
            const phaseLessons = getLessonsByPhase(phase.id)
            const done = phaseLessons.filter((lesson) => completed.has(lesson.slug)).length
            return (
              <a key={phase.id} href={`#phase-${phase.id}`} className="lessons-phase-link lessons-glass">
                <i aria-hidden="true"><span/></i>
                <strong>{phase.title}</strong>
                <progress aria-label={phase.title} max={phaseLessons.length} value={done}/>
                <span>{Math.round(done/phaseLessons.length*100)}%</span><ArrowRight/>
              </a>
            )
          })}
        </nav>

        <Link to={nextLesson ? `/admission/lessons/${nextLesson.slug}` : '/admission/universities'} className="lessons-resume lessons-glass">
          <span className="lessons-resume-icon" aria-hidden="true">{nextLesson ? <LucideIcon name={nextLesson.icon} className="h-6 w-6" /> : <CheckCircle2 size={24} />}</span>
          <span className="lessons-resume-copy">
            <small><UiText text={nextLesson ? 'Continue learning' : 'Completed'} /></small>
            <strong>{nextLesson ? <><UiText text="Lesson" /> {nextLesson.order}: {nextLesson.title}</> : <><UiText text="Lessons completed" />: {LESSON_COUNT}/{LESSON_COUNT}</>}</strong>
          </span>
          <span className="lessons-resume-action"><UiText text={nextLesson ? 'Continue' : 'Explore universities →'} /><ArrowRight size={18} aria-hidden="true" /></span>
        </Link>

        <div className="lessons-phases">
          {lessonPhases.map((phase, index) => {
            const phaseLessons = getLessonsByPhase(phase.id)
            const done = phaseLessons.filter((lesson) => completed.has(lesson.slug)).length
            return (
              <section key={phase.id} id={`phase-${phase.id}`} className="lessons-phase" aria-labelledby={`phase-title-${phase.id}`}>
                <header className="lessons-phase-header">
                  <span className="lessons-phase-icon lessons-glass" aria-hidden="true"><LucideIcon name={phase.icon} className="h-6 w-6" /></span>
                  <div className="lessons-phase-copy">
                    <p className="lessons-eyebrow"><UiText text="Phase" /> {index + 1} <span>·</span> {phaseLessons.length} <UiText text="lessons" /></p>
                    <h2 id={`phase-title-${phase.id}`}>{phase.title}</h2>
                    <p>{phase.subtitle}</p>
                  </div>
                  <div className="lessons-phase-progress">
                    <span>{done}/{phaseLessons.length} <UiText text="Completed" /></span>
                    <div className="lessons-progress-track" aria-hidden="true"><span style={{ width: `${(done / phaseLessons.length) * 100}%` }} /></div>
                  </div>
                </header>

                <div className="lessons-card-grid">
                  {phaseLessons.map((lesson) => {
                    const isDone = completed.has(lesson.slug)
                    const isNext = lesson.slug === nextLesson?.slug
                    return (
                      <Link key={lesson.id} to={`/admission/lessons/${lesson.slug}`} className={`lessons-card lessons-glass${isDone ? ' is-done' : ''}${isNext ? ' is-next' : ''}`} aria-current={isNext ? 'step' : undefined}>
                        <div className="lessons-card-top">
                          <span className="lessons-card-icon" aria-hidden="true">{isDone ? <CheckCircle2 size={24} /> : <LucideIcon name={lesson.icon} className="h-6 w-6" />}</span>
                          <span className="lessons-card-number" aria-hidden="true">{String(lesson.order).padStart(2, '0')}</span>
                        </div>
                        <p className="lessons-card-kicker"><UiText text="Lesson" /> {String(lesson.order).padStart(2, '0')}{isDone ? <span><CheckCircle2 size={12} aria-hidden="true" /><UiText text="Completed" /></span> : null}</p>
                        <h3>{lesson.title}</h3>
                        <p className="lessons-card-summary">{lesson.summary}</p>
                        <div className="lessons-card-footer">
                          <span><Clock3 size={14} aria-hidden="true" />{lesson.durationMin} <UiText text="min" /></span>
                          <span className="lessons-level">{lesson.level}</span>
                          <ArrowUpRight size={18} className="lessons-card-arrow" aria-hidden="true" />
                        </div>
                      </Link>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
      </div>
    </main>
  )
}
