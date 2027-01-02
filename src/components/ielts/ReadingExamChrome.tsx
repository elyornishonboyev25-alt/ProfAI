import { BrandLogo } from '../brand/BrandLogo'
import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeftIcon, ArrowRightIcon, ArrowPathIcon, ArrowsPointingInIcon, ArrowsPointingOutIcon, Bars3Icon, ClipboardDocumentCheckIcon, BookmarkIcon, CheckIcon, PencilSquareIcon, WifiIcon } from '@heroicons/react/24/outline'
import { useAuthStore } from '@/store/authStore'
import { useCopy } from '@/i18n/interface'
import type { SectionMeta } from '@/components/QuestionNavigation'

export function ReadingExamHeader({ title, player, timer, audioStatus, review, showAnswers, fullscreen, fullscreenSupported = true, notesOpen, onRetake, onExit, onFullscreen, onSettings, onNotes, onReview, onToggleAnswers }: {
  title?: string; player?: ReactNode; timer: ReactNode; audioStatus?: ReactNode; review: boolean; showAnswers: boolean; fullscreen: boolean; fullscreenSupported?: boolean; notesOpen: boolean; onRetake?: () => void
  onExit: () => void; onFullscreen: () => void; onSettings: () => void; onNotes: () => void; onReview: () => void; onToggleAnswers: () => void
}) {
  const { c } = useCopy()
  const name = useAuthStore(state => state.user?.fullName?.trim() || state.user?.nickname?.trim() || '')
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update) }
  }, [])
  return <header className="reading-toolbar reading-reference-header">
    <button type="button" className="reading-reference-brand" onClick={onExit} aria-label={c('Exit')} title={c('Back')}><BrandLogo height={30} /></button>
    <div className="reading-reference-candidate"><span title={title}>{title || "Test taker ID"}</span><strong title={name}>{name || c('Test taker')}</strong>{audioStatus}</div>
    {player}
    {review ? <span className="reading-reference-review">{c('Review')}</span> : timer}
    <div className="reading-reference-tools">
      <span className="reading-reference-connection" role="status" aria-label={online ? c('Online') : c('Offline')} title={online ? c('Online') : c('Offline')} data-online={online}><WifiIcon aria-hidden="true" /></span>
      {fullscreenSupported && <button type="button" onClick={onFullscreen} aria-label={fullscreen ? c('Exit full screen') : c('Full screen')} title={c('Full screen')}>{fullscreen ? <ArrowsPointingInIcon /> : <ArrowsPointingOutIcon />}</button>}
      {review && onRetake && <button type="button" onClick={onRetake} aria-label={c('Re-Do Test')} title={c('Re-Do Test')}><ArrowPathIcon /></button>}
      <button type="button" onClick={review ? onToggleAnswers : onReview} aria-label={review ? c(showAnswers ? 'Hide Correct Answers' : 'Show Correct Answers') : c('Review')} aria-pressed={review ? showAnswers : undefined} title={c('Review')}><ClipboardDocumentCheckIcon /></button>
      <button type="button" onClick={onSettings} aria-label={c('Display settings')} title={c('Menu')}><Bars3Icon /></button>
      {!review && <button type="button" onClick={onNotes} aria-label={c('Notes')} aria-pressed={notesOpen} title={c('Notes')}><PencilSquareIcon /></button>}
    </div>
  </header>
}

type NavigationProps = {
  sections: SectionMeta[]; currentSectionIndex: number; currentQuestionIndex: number
  answers: Record<string, string | number | string[]>; flagged: number[]
  onNavigate: (index: number) => void; onSectionChange: (index: number) => void
  onFlag?: (index: number) => void; onFinish: () => void; review: boolean
}

function filled(value: string | number | string[] | undefined) {
  return Array.isArray(value) ? value.filter(item => String(item).trim()).length : String(value ?? '').trim() ? Infinity : 0
}

export function ReadingExamNavigation({ sections, currentSectionIndex, currentQuestionIndex, answers, flagged, onNavigate, onSectionChange, onFlag, onFinish, review }: NavigationProps) {
  const { c } = useCopy()
  return <footer className="reading-reference-footer">
    <nav className="reading-reference-parts" aria-label={c('Questions')}>
      {sections.map((section, index) => {
        const active = index === currentSectionIndex
        const occurrences = new Map<string, number>()
        const slots = section.questionIds.map((id, local) => {
          const position = (occurrences.get(id) ?? 0) + 1
          occurrences.set(id, position)
          return { id, global: section.startIndex + local, number: section.questionNumbers[local], answered: position <= filled(answers[id]) }
        })
        return <div key={section.id} className="reading-reference-part" data-active={active}>
          <button type="button" className="reading-reference-part-label" aria-label={c('Go to Part {{value1}}', { value1: String(section.partNumber) })} aria-pressed={active} onClick={() => onSectionChange(index)}>
            <strong>{c('Part')} {section.partNumber}</strong>
            {!active && <span>{slots.filter(slot => slot.answered).length} {c('of')} {section.questionCount}</span>}
          </button>
          {active && <div className="reading-reference-numbers">{slots.map(slot => <button type="button" key={slot.global} data-answered={slot.answered} data-flagged={flagged.includes(slot.global)} aria-label={c('Question {{value1}}{{value2}}{{value3}}', { value1: String(slot.number), value2: slot.answered ? ', answered' : ', unanswered', value3: flagged.includes(slot.global) ? ', bookmarked' : '' })} aria-current={currentQuestionIndex === slot.global ? 'step' : undefined} onClick={() => onNavigate(slot.global)}>{slot.number}</button>)}</div>}
        </div>
      })}
    </nav>
    {onFlag && <button type="button" className="reading-reference-bookmark" onClick={() => onFlag(currentQuestionIndex)} aria-label={c('Bookmark current question')} aria-pressed={flagged.includes(currentQuestionIndex)}><BookmarkIcon /></button>}
    <button type="button" className="reading-reference-finish" onClick={onFinish} aria-label={c(review ? 'Back' : 'Submit')} title={c(review ? 'Back' : 'Submit')}><CheckIcon /><span className="sr-only">{c(review ? 'Back' : 'Submit')}</span></button>
  </footer>
}

export function ReadingExamArrows({ current, total, onNavigate }: { current: number; total: number; onNavigate: (index: number) => void }) {
  const { c } = useCopy()
  return <div className="reading-reference-arrows">
    <button type="button" disabled={current <= 0} onClick={() => onNavigate(current - 1)} aria-label={c('Previous question')}><ArrowLeftIcon /></button>
    <button type="button" disabled={current >= total - 1} onClick={() => onNavigate(current + 1)} aria-label={c('Next question')}><ArrowRightIcon /></button>
  </div>
}
