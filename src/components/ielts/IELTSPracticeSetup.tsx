import { motion } from 'framer-motion'
import type { CSSProperties } from 'react'
import { ArrowRight, BookOpen, Check, Clock3, Headphones, Layers3, Sparkles, X } from 'lucide-react'
import type { IELTSTest } from '@/types/ieltsTypes'
import { getQuestionSlotCount } from '@/utils/ieltsQuestionSlots'
import UiText from '@/components/common/UiText'
import { useCopy } from '@/i18n/interface'

type Props = {
  test: IELTSTest
  listening: boolean
  mode: 'practice' | 'simulation'
  selectedParts: number[]
  simulationPart: number | null
  customTime: number
  officialMinutes: number
  askAiEnabled: boolean
  showAi: boolean
  busy?: boolean
  error?: string
  onTogglePart: (index: number) => void
  onSelectAll: () => void
  onChangeTime: (minutes: number) => void
  onToggleAi: () => void
  onStart: () => void
  onClose: () => void
}

export default function IELTSPracticeSetup(props: Props) {
  const { test, listening, mode, selectedParts, simulationPart, customTime, officialMinutes } = props
  const { c } = useCopy()
  const practice = mode === 'practice'
  const selection = practice ? selectedParts : test.sections.map((_, index) => index).filter(index => simulationPart === null || index === simulationPart)
  const questions = selection.reduce((total, index) => total + test.sections[index].questions.reduce((count, question) => count + getQuestionSlotCount(question), 0), 0)
  const invalidTime = practice && !listening && customTime !== -1 && (!Number.isInteger(customTime) || customTime < 5 || customTime > 180)
  const Icon = listening ? Headphones : BookOpen
  const minutes = practice ? customTime : officialMinutes
  const suggested = Math.max(5, Math.round(test.duration * selection.length / test.sections.length))

  return <motion.div data-ielts-dialog role="dialog" aria-modal="true" aria-labelledby="ielts-setup-title"
    initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} className="ielts-setup-dialog ip-dialog">
    <header className="ip-header">
      <div className="ip-heading"><span className="ip-subject-icon"><Icon size={27} strokeWidth={1.6} /></span><div>
        <p className="ip-test-name">{test.title}</p>
        <h2 id="ielts-setup-title"><UiText text={practice ? 'Make this session yours' : 'Ready for your simulation?'} /></h2>
      </div></div>
      <button type="button" className="ip-close" aria-label={c('Close test setup')} onClick={props.onClose}><X size={21} /></button>
    </header>
    <div className="ip-layout">
      <div className="ip-options">
        {practice && <section className="ip-section" aria-labelledby="ip-parts-title">
          <div className="ip-section-heading"><div><h3 id="ip-parts-title"><UiText text={listening ? 'Choose your parts' : 'Choose your passages'} /></h3><p><UiText text="Focus on one, or practise the full test." /></p></div>
            <button type="button" className="ip-text-button" onClick={props.onSelectAll} disabled={selection.length === test.sections.length}><UiText text="Select all" /></button>
          </div>
          <div className="ip-parts" style={{ '--ip-parts': Math.min(4, test.sections.length) } as CSSProperties}>
            {test.sections.map((section, index) => <button type="button" className="ip-part" key={section.id} aria-pressed={selectedParts.includes(index)} onClick={() => props.onTogglePart(index)}>
              <span className="ip-part-top"><Icon size={21} strokeWidth={1.6} /><span className="ip-part-check">{selectedParts.includes(index) && <Check size={12} strokeWidth={3} />}</span></span>
              <strong><UiText text={listening ? 'Part' : 'Passage'} /> {index + 1}</strong>
              <small>{section.questions.reduce((count, question) => count + getQuestionSlotCount(question), 0)} <UiText text="questions" /></small>
            </button>)}
          </div>
        </section>}
        <section className="ip-section" aria-labelledby="ip-timing-title">
          <div className="ip-section-heading"><div><h3 id="ip-timing-title"><UiText text="Set your pace" /></h3><p><UiText text={listening ? 'Timing follows your selected audio.' : practice ? 'Choose a time limit that works for you.' : 'Official IELTS timing applies.'} /></p></div><Clock3 size={21} /></div>
          {!listening && practice ? <fieldset className="ip-timing"><legend className="sr-only"><UiText text="Session timing" /></legend>
            <div className={`ip-time-option${customTime !== -1 ? ' is-selected' : ''}`}>
              <input id="ip-timed-practice" type="radio" name="ielts-practice-timing" checked={customTime !== -1} onChange={() => props.onChangeTime(suggested)} />
              <label htmlFor="ip-timed-practice"><strong><UiText text="Timed practice" /></strong><small><UiText text="A focused session with a countdown" /></small></label>
              <span className="ip-minutes"><input aria-label={c('Reading practice time in minutes')} type="number" min={5} max={180} step={1} value={customTime === -1 ? '' : customTime}
                placeholder={String(suggested)} aria-invalid={invalidTime} aria-describedby={invalidTime ? 'ip-duration-error' : undefined}
                onChange={event => props.onChangeTime(Number.isNaN(event.target.valueAsNumber) ? 0 : event.target.valueAsNumber)} /><span><UiText text="min" /></span></span>
            </div>
            <label className={`ip-time-option${customTime === -1 ? ' is-selected' : ''}`}><input type="radio" name="ielts-practice-timing" checked={customTime === -1} onChange={() => props.onChangeTime(-1)} />
              <span><strong><UiText text="Untimed practice" /></strong><small><UiText text="Take your time to understand each answer" /></small></span>
            </label>
            {invalidTime && <p id="ip-duration-error" className="ip-error" role="alert"><UiText text="Enter a whole number from 5 to 180 minutes." /></p>}
          </fieldset> : <div className="ip-audio-note"><Clock3 size={22} /><div><strong><UiText text={listening ? 'Original audio + answer review' : `${officialMinutes} minutes`} /></strong><p><UiText text={listening ? 'Your 2-minute answer review begins after the final audio track ends.' : 'Answers submit automatically when time expires.'} /></p></div></div>}
        </section>
        {practice && props.showAi && <button type="button" className="ip-ai" role="switch" aria-checked={props.askAiEnabled} onClick={props.onToggleAi}>
          <Sparkles size={21} /><span><strong><UiText text="Ask AI" /></strong><small><UiText text="Get word explanations as you practise" /></small></span><span className="ip-switch"><span /></span>
        </button>}
      </div>
      <aside className="ip-summary" aria-label={c('Your session summary')}>
        <span className="ip-mode"><span /><UiText text={practice ? 'Practice Mode' : 'Simulation Mode'} /></span>
        <h3><UiText text="Your session" /></h3>
        <div className="ip-session-time"><Clock3 size={25} strokeWidth={1.5} /><strong>{listening ? <UiText text="Audio-led" /> : minutes === -1 ? <UiText text="Untimed" /> : invalidTime ? '—' : minutes}<small>{!listening && minutes !== -1 && !invalidTime ? c('minutes') : c('At your pace')}</small></strong></div>
        <dl className="ip-session-facts"><div><dt><Layers3 size={17} /><UiText text={listening ? 'Parts' : 'Passages'} /></dt><dd>{selection.length} <small>/ {test.sections.length}</small></dd></div><div><dt><BookOpen size={17} /><UiText text="Questions" /></dt><dd>{questions}</dd></div></dl>
        <p className="ip-summary-note"><UiText text={practice ? 'Your progress is saved as you go. Return whenever you’re ready.' : 'Your answers are saved throughout the test.'} /></p>
        <button type="button" className="ielts-config-start ip-start" onClick={props.onStart} disabled={props.busy || invalidTime} aria-busy={props.busy}>
          <UiText text={props.busy ? 'Preparing…' : practice ? 'Start Training Session' : 'Start Simulation'} /><ArrowRight size={19} />
        </button>
        {props.error && <p className="ip-error" role="alert"><UiText text={props.error} /></p>}
        <p className="ip-ready-note"><UiText text="Your session starts when you are ready." /></p>
      </aside>
    </div>
  </motion.div>
}
