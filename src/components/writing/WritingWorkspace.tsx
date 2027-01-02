import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { ArrowLeft, ArrowRight, Bookmark, Check, Eye, EyeOff, MoveHorizontal, Minus, Plus, X } from 'lucide-react'
import { useFullscreen } from '@/hooks/useFullscreen'
import './writing-workspace.css'
import { ReadingExamHeader } from '../ielts/ReadingExamChrome'
import { PromptTools, type PromptMark } from './WritingTaskPrompt'
import { useAuthStore } from '@/store/authStore'
import '@/styles/reading-reference-workspace.css'
import './exam-paper.css'
import NovaAnnotatedEditor from '@/components/ai/NovaAnnotatedEditor'
import '@/components/ai/nova-study.css'

type Task = { id: string; label: string; minutes: number; minimum: number; words: number; marked: boolean }
type Props = {
  title: string
  tasks: Task[]
  activeIndex: number
  onTaskChange?: (index: number) => void
  onExit: () => void
  onBookmark: () => void
  timed: boolean
  seconds: number
  prompt: ReactNode
  answer: string
  onAnswerChange: (value: string) => void
  textareaRef: RefObject<HTMLTextAreaElement>
  onSubmit: () => void
}

export default function WritingWorkspace({ title, tasks, activeIndex, onTaskChange, onExit, onBookmark, timed, seconds, prompt, answer, onAnswerChange, textareaRef, onSubmit }: Props) {
  const { c: uiCopy } = useCopy()
  const [fontSize, setFontSize] = useState(16)
  const [split, setSplit] = useState(50)
  const [mobilePanel, setMobilePanel] = useState<'question' | 'response'>('question')
  const [hideTime, setHideTime] = useState(false)
  const deskRef = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const id = useId()
  const task = tasks[activeIndex]
  const [panel, setPanel] = useState<'review' | 'settings' | 'notes'>()
  const owner = useAuthStore(state => state.user?.id ?? 'guest')
  const [allMarks, setAllMarks] = useState<Record<string, PromptMark[]>>(() => {
    try { return JSON.parse(sessionStorage.getItem('writing-marks:' + owner) || '{}') ?? {} } catch { return {} }
  })
  const marks = allMarks[task.id] ?? []
  const update = (next: PromptMark[]) => {
    const data = { ...allMarks, [task.id]: next }
    setAllMarks(data)
    try { sessionStorage.setItem('writing-marks:' + owner, JSON.stringify(data)) } catch { /* In-memory notes still work. */ }
  }
  const edit = (start: number) => {
    setPanel('notes')
    requestAnimationFrame(() => document.getElementById(id + '-note-' + start)?.focus())
  }
  const togglePanel = (type: typeof panel) => setPanel(panel === type ? undefined : type)
  const last = activeIndex === tasks.length - 1
  const forward = () => last ? onSubmit() : changeTask(activeIndex + 1)
  const { isFullscreen, supported, toggle } = useFullscreen()
  useEffect(() => {
    setMobilePanel('question')
    setPanel(undefined)
    deskRef.current?.querySelector('.writing-question-pane')?.scrollTo?.(0,0)
  }, [activeIndex])
  const changeTask = (index: number) => {
    onTaskChange?.(index)
    setMobilePanel('question')
  }

  return (
    <div className="writing-desk" style={{ '--writing-split': `${split}%` } as CSSProperties}>
      <ReadingExamHeader review={false} showAnswers={false} fullscreen={isFullscreen} fullscreenSupported={supported}
        onExit={onExit} onFullscreen={toggle} notesOpen={panel === 'notes'} onNotes={() => togglePanel('notes')}
        onSettings={() => togglePanel('settings')} onReview={() => togglePanel('review')} onToggleAnswers={() => togglePanel('review')}
        timer={timed && <button type="button" className="writing-desk-clock" data-urgent={seconds <= 300}
          onClick={() => setHideTime(!hideTime)} aria-label={hideTime ? uiCopy('Show remaining time') : uiCopy('Hide remaining time')}>
          {hideTime ? <EyeOff size={16}/> : <><Eye size={16}/>{String(Math.floor(seconds / 60)).padStart(2,'0')}:{String(seconds % 60).padStart(2,'0')}</>}
        </button>} />
      <div className="reading-reference-banner">
        <strong>Part {task.label.replace('Task ', '')}</strong>
        <p>You should spend about {task.minutes} minutes on this task. Write at least {task.minimum} words.</p>
      </div>
      {panel && <aside className="paper-panel" onKeyDown={e => { if(e.key === 'Escape') setPanel(undefined) }}>
        <button type="button" className="paper-close" autoFocus aria-label={uiCopy('Close')} onClick={() => setPanel(undefined)}><X/></button>
        <strong>{panel === 'notes' ? uiCopy('Notes') : panel === 'settings' ? uiCopy('Display settings') : uiCopy('Review')}</strong>
        {panel === 'review' && <>
          <p>{title}</p>
          {tasks.map((item, i) => <button type="button" key={item.id} onClick={() => { changeTask(i); setPanel(undefined) }}>
            {item.label} · {item.words} / {item.minimum} {uiCopy('words')} {item.marked && <Bookmark size={16}/>}
          </button>)}
          <button type="button" aria-pressed={task.marked} onClick={onBookmark}><Bookmark size={16} fill={task.marked ? 'currentColor' : 'none'}/>{uiCopy('Mark for review')}</button>
          <small>{uiCopy('Responses save automatically')}</small>
        </>}
        {panel === 'settings' && <>
          <div className="writing-font-controls" role="group" aria-label={uiCopy('Response text size')}>
            <button type="button" disabled={fontSize <= 14} aria-label={uiCopy('Decrease response text size')} onClick={() => setFontSize(fontSize - 2)}><Minus size={14}/></button>
            {fontSize}px
            <button type="button" disabled={fontSize >= 22} aria-label={uiCopy('Increase response text size')} onClick={() => setFontSize(fontSize + 2)}><Plus size={14}/></button>
          </div>
          <button type="button" onClick={onExit}>{uiCopy('Save and exit')}</button>
        </>}
        {panel === 'notes' && <>
          <button type="button" onClick={() => { if (!marks.some(m => m.start === -1)) update([{start:-1,end:-1,quote:task.label,note:''}, ...marks]); edit(-1) }}>+ {uiCopy('Note')}</button>
          {marks.filter(m => m.note !== undefined).map(m => <div key={m.start}>
            <blockquote>{m.quote}</blockquote>
            <textarea id={id + '-note-' + m.start} aria-label={uiCopy('Note')} value={m.note}
              onChange={e => update(marks.map(other => other === m ? {...m,note:e.target.value} : other))}/>
            <button type="button" onClick={() => update(marks.filter(other => other !== m))}>{uiCopy('Delete note')}</button>
          </div>)}
        </>}
      </aside>}

      <div className="writing-mobile-panels" role="group" aria-label={uiCopy("Writing view")}>
        <button type="button" aria-pressed={mobilePanel === 'question'} aria-controls={`${id}-question`} onClick={() => setMobilePanel('question')}><UiText text={"Question"} /></button>
        <button type="button" aria-pressed={mobilePanel === 'response'} aria-controls={`${id}-response`} onClick={() => { setMobilePanel('response'); requestAnimationFrame(() => textareaRef.current?.focus()) }}><UiText text={"Your response"} /> <span>{task.words}</span></button>
      </div>

      <div className="writing-desk-body" ref={deskRef} data-mobile-panel={mobilePanel}>
        <section id={`${id}-question`} className="writing-question-pane" aria-label={uiCopy("{{value1}} question", { value1: String(task.label) })}>
          <PromptTools.Provider key={task.id} value={{ marks, update, edit }}>{prompt}</PromptTools.Provider>
        </section>
        <div className="writing-desk-divider" role="separator" aria-label={uiCopy("Resize question and response panels")} aria-orientation="vertical" aria-valuemin={35} aria-valuemax={65} aria-valuenow={split} tabIndex={0}
          onDoubleClick={() => setSplit(50)}
          onKeyDown={event => { if (['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) { event.preventDefault(); setSplit(value => event.key === 'Home' ? 50 : Math.min(65, Math.max(35, value + (event.key === 'ArrowLeft' ? -2 : 2)))) } }}
          onPointerDown={event => { dragging.current = true; event.currentTarget.setPointerCapture(event.pointerId) }}
          onPointerMove={event => { if (!dragging.current || !deskRef.current) return; const rect = deskRef.current.getBoundingClientRect(); setSplit(Math.round(Math.min(65, Math.max(35, (event.clientX - rect.left) / rect.width * 100)))) }}
          onPointerUp={() => { dragging.current = false }} onPointerCancel={() => { dragging.current = false }} onLostPointerCapture={() => { dragging.current = false }}
          title={uiCopy("Drag to resize. Use arrow keys or double-click to reset.")}><MoveHorizontal size={19} /></div>
        <section id={`${id}-response`} className="writing-response-pane" aria-label={uiCopy("{{value1}} response", { value1: String(task.label) })}>
          <label className="sr-only" htmlFor={id+'-answer'}>{uiCopy('Your response')}</label>
          <NovaAnnotatedEditor id={id+'-answer'} value={answer} onChange={onAnswerChange} textareaRef={textareaRef}
            placeholder="" describedBy={id+'-minimum'} fontSize={fontSize}/>
          <div className="paper-count" id={id+'-minimum'}>Words: {task.words}</div>
          <div className="paper-arrows">
            <button type="button" aria-label={uiCopy('Previous')} disabled={!activeIndex} onClick={() => changeTask(activeIndex-1)}><ArrowLeft/></button>
            <button type="button" aria-label={last ? uiCopy('Submit') : uiCopy('Next: Task 2')} onClick={forward}><span className="sr-only">{last ? uiCopy('Submit') : uiCopy('Next: Task 2')}</span><ArrowRight/></button>
          </div>
        </section>
      </div>
      <footer className="paper-bottom">
        {tasks.map((item,i) => <button key={item.id} type="button" aria-current={i === activeIndex ? 'step' : undefined} onClick={() => changeTask(i)}>
          Part {item.label.replace('Task ', '')}
          {i !== activeIndex && <span>{item.words ? 1 : 0} of 1</span>}
          {item.marked && <Bookmark size={15}/>}
        </button>)}
        <button type="button" className="paper-finish" aria-label={tasks.length > 1 ? uiCopy('Submit Full Test') : uiCopy('Submit')} onClick={onSubmit}><span className="sr-only">{tasks.length > 1 ? uiCopy('Submit Full Test') : uiCopy('Submit')}</span><Check/></button>
      </footer>
    </div>
  )
}
