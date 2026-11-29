import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BookOpen, Calculator, Check, ChevronRight, Clock3, Coffee, FileText, GraduationCap, Layers3, MessageSquareText, Play, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { SATGlobalHeader } from '@/components/sat/SATStudio'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { SATDiscussion } from '@/components/sat/SATResultSocial'
import { useAuthStore } from '@/store/authStore'
import { useFullscreen } from '@/hooks/useFullscreen'
import { getSATSectionTest, getSATReviewTests, isSATSection, resolveSATTest } from '@/features/sat/catalog'
import { getSATSessionTest, satRunSearch } from '@/features/sat/sessionTest'
import { createSATAttempt, scoreSATModules, type SATMode } from '@/features/sat/practiceTest4'
import { configuredSATModules, type SATTimingConfiguration } from '@/features/sat/configuration'
import { loadSATAttempt, loadSATAttemptHistory, clearSATAttempt, saveSATAttempt } from '@/features/sat/attemptStorage'
import { saveActiveTestPaper } from '@/utils/activeTestPaper'
import { getInProcessAttempts, discardInProcessAttempt } from '@/utils/inProcessAttempts'
import { useStudyAccessPrompt } from '@/features/billing/useStudyAccessPrompt'
import { useAccountDataRevision } from '@/hooks/useAccountDataRevision'
import '@/styles/sat-setup.css'

const sections = [{ id: 'full', title: 'Full SAT', description: 'Reading & Writing + Math', icon: Layers3 }, { id: 'reading-writing', title: 'Reading & Writing', description: 'Both English modules', icon: BookOpen }, { id: 'math', title: 'Math', description: 'Both Math modules', icon: Calculator }] as const

export default function MockSAT() {
  const navigate = useNavigate()
  const location = useLocation()
  const { mockId = '1' } = useParams()
  const [params, setParams] = useSearchParams()
  const requestedSection = isSATSection(params.get('section')) ? params.get('section')! : null
  const user = useAuthStore(s => s.user)
  const owner = user?.id ?? 'guest'
  useAccountDataRevision()
  const access = useStudyAccessPrompt()
  const { enter } = useFullscreen()
  const [mode, setMode] = useState<SATMode>(params.get('mode') === 'exam' || params.get('diagnostic') === '1' ? 'exam' : 'practice')
  const selectedSection = mode === 'exam' ? null : requestedSection
  const [timing, setTiming] = useState<SATTimingConfiguration['timing']>('standard')
  const [custom, setCustom] = useState('120')
  const [breakEnabled, setBreakEnabled] = useState(true)
  const [advanced, setAdvanced] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const launching = useRef(false)
  const [replace, setReplace] = useState(false)
  const [discussionRef, setDiscussionRef] = useState('')
  const current = getSATSectionTest(mockId, selectedSection)
  const savedTest = useMemo(() => getSATSessionTest(mockId, selectedSection, params.get('testId')), [mockId, selectedSection, params, owner])
  const existing = loadSATAttempt(savedTest.id)
  const active = existing?.status === 'active'
  const configuration: SATTimingConfiguration = { timing: mode === 'exam' ? 'standard' : timing, customMinutes: mode === 'practice' && timing === 'custom' ? Number(custom) : undefined, breakEnabled: !selectedSection && (mode === 'exam' || breakEnabled) }
  const validCustom = configuration.timing !== 'custom' || (Number.isInteger(Number(custom)) && Number(custom) >= current.modules.length && Number(custom) <= 1440)
  const modules = validCustom ? configuredSATModules(current.modules, configuration) : current.modules
  const testMinutes = modules.reduce((sum, m) => sum + m.durationSeconds, 0) / 60
  const untimed = configuration.timing === 'untimed'
  const history = loadSATAttemptHistory().filter(h => h.attempt.status === 'submitted')
  const versions = getSATReviewTests()
  const previous = existing?.status === 'submitted' ? existing : history.find(h => versions.some(v => v.id === h.attempt.testId && v.mockId === current.mockId && (selectedSection ? v.modules.length === 2 && v.modules[0].section === selectedSection : v.modules.length === 4)))?.attempt
  const previousPaper = previous ? versions.find(v => v.id === previous.testId) : undefined
  const report = previous && previousPaper ? scoreSATModules(resolveSATTest(previousPaper, previous).modules, previous.answers) : undefined
  const range = selectedSection === 'math' ? report?.mathRange : report?.readingWritingRange
  const score = selectedSection && range ? Math.round((range[0] + range[1]) / 20) * 10 : report?.midpoint
  const backPath = '/sat/mocks'
  useEffect(() => { setError(''); setReplace(false) }, [mockId, selectedSection, owner])
  function chooseMode(value: SATMode) {
    setMode(value)
    const next = new URLSearchParams(params)
    next.set('mode', value)
    if (value === 'exam') {
      next.delete('section')
      next.delete('testId')
      setAdvanced(false)
    }
    setParams(next, { replace: true })
  }
  function chooseSection(id: string) {
    if (mode === 'exam') return
    const next = new URLSearchParams(params)
    next.delete('testId')
    if (id === 'full') next.delete('section'); else next.set('section', id)
    setParams(next, { replace: true })
  }
  async function start(resume = false, confirmed = false) {
    if (launching.current) return
    if (!resume && !validCustom) { setError(`Enter a whole number from ${current.modules.length} to 1440 minutes.`); return }
    if (!resume && active && !confirmed) { setReplace(true); return }
    if (!access.open(`mock:sat:${current.mockId}`)) return
    launching.current = true; setBusy(true); setError('')
    try {
      const launchMode = resume ? existing!.mode : mode
      if (launchMode === 'exam') await enter()
      if ((useAuthStore.getState().user?.id ?? 'guest') !== owner) return
      let launchTest = savedTest
      if (!resume) {
        if (active) {
          const saved = getInProcessAttempts('SAT', owner).find(a => a.satId === savedTest.id)
          if (saved) await discardInProcessAttempt(owner, saved); else clearSATAttempt(savedTest.id)
        }
        if ((useAuthStore.getState().user?.id ?? 'guest') !== owner) return
        launchTest = { ...current, modules, totalDurationSeconds: modules.reduce((sum, m) => sum + m.durationSeconds, 0) }
        const attempt = createSATAttempt(launchTest.id, modules, launchMode)
        attempt.configuration = configuration
        if (!untimed) attempt.moduleDeadlines = { [modules[0].id]: attempt.startedAt + modules[0].durationSeconds * 1000 }
        saveActiveTestPaper(`profai:sat:${launchTest.id}:attempt:v1`, launchTest)
        saveSATAttempt(attempt)
      }
      navigate(`/sat/mock/${launchTest.mockId}/run${satRunSearch(launchTest, selectedSection, params.get('diagnostic') === '1')}`, { state: { resumeIntent: true, returnTo: backPath } })
    } catch { setError('Could not start the test. Please try again.') }
    finally { launching.current = false; setBusy(false); setReplace(false) }
  }
  const review = () => previous && navigate(`/sat/results/${encodeURIComponent(previous.attemptId)}`, { state: { returnTo: `${location.pathname}${location.search}` } })
  const formatDuration = (seconds: number) => `${Math.floor(seconds / 60)}${seconds % 60 ? `:${String(seconds % 60).padStart(2, '0')}` : ''} min`
  if (params.get('view') === 'discussion') return <main className="ss-page ss-setup"><SATGlobalHeader setup /><button className="ss-back-link" onClick={() => { const next = new URLSearchParams(params); next.delete('view'); setParams(next) }}><ArrowLeft />Back to test</button><section className="ss-discussion ss-glass"><h1>Full Mock {current.mockId} · Discussion</h1><SATDiscussion testId={savedTest.id} modules={savedTest.modules} signedIn={Boolean(user)} userName={user?.fullName?.trim() || 'Ivygoo learner'} questionRef={discussionRef} onQuestionRefChange={setDiscussionRef} /></section></main>
  return <main className="ss-page ss-setup ss-setup-workspace">
    <ConfirmDialog open={replace} title="Replace your unfinished test?" description="Starting again deletes the answers, notes and progress from this unfinished attempt. Your completed results stay in My Results." confirmLabel="Replace & start again" cancelLabel="Keep saved test" destructive onClose={() => setReplace(false)} onConfirm={() => start(false, true)} />
    <div className="ss-setup-toolbar">
    <nav className="ss-breadcrumb" aria-label="Breadcrumb"><button className="ss-icon" aria-label="Back to Test Library" onClick={() => navigate(backPath)}><ArrowLeft size={26} /></button><button onClick={() => navigate(backPath)}>Test Library</button><ChevronRight size={21} /><span>Full Mock {current.mockId}</span><button className="ss-discussion-link" onClick={() => { const next = new URLSearchParams(params); next.set('view', 'discussion'); setParams(next) }}><MessageSquareText size={19} /><span>Discussion</span></button></nav>
    <SATGlobalHeader setup /></div>
    <div className="ss-setup-grid">
      <section className="ss-configuration ss-glass">
        <div className="ss-setup-title"><span className="ss-heading-icon ss-glass"><Layers3 size={44} /></span><div><h1>Full Mock {current.mockId}</h1><p>Digital SAT · Adaptive practice</p></div></div>
        <fieldset className="ss-mode ss-mode-first"><legend><b>01</b>Test mode</legend><div className="ss-mode-options">{(['practice', 'exam'] as const).map(value => <label key={value} className={mode === value ? 'ss-dark' : 'ss-glass'}><input type="radio" name="mode" checked={mode === value} onChange={() => chooseMode(value)} />{value === 'practice' ? <GraduationCap size={30} /> : <ShieldCheck size={30} />}<strong>{value === 'practice' ? 'Practice Mode' : 'Exam Mode'}</strong><span className="ss-radio">{mode === value && <Check size={17} />}</span></label>)}</div><p>{mode === 'practice' ? 'Learn at your own pace with flexible time and tools.' : 'Full SAT with official module timing and the scheduled 10-minute break.'}</p></fieldset>
        <fieldset className="ss-section-choice" disabled={mode === 'exam'}><legend><b>02</b>Choose your section</legend><div className="ss-section-options">{sections.map(({ id, title, description, icon: Icon }) => {
          const paper = getSATSectionTest(mockId, id === 'full' ? null : id)
          const selected = (selectedSection ?? 'full') === id
          return <label key={id} className={`ss-section-option ${selected ? 'ss-dark' : 'ss-glass'}`}><input type="radio" name="section" value={id} checked={selected} onChange={() => chooseSection(id)} /><div className="ss-option-top"><Icon size={35} /><span><strong>{title}</strong><small>{description}</small></span><span className="ss-radio">{selected && <Check size={17} />}</span></div><div className="ss-option-meta"><span><Clock3 size={21} />{Math.round(paper.totalDurationSeconds / 60)} min</span><i /><span><Layers3 size={23} />{paper.questionCount} questions</span></div></label>
        })}</div></fieldset>
        <div className="ss-mode-timing ss-time-only">
        <fieldset className="ss-timing" disabled={mode === 'exam'}>
          <legend><b>03</b>Time management</legend>
          <div className="ss-timing-options">
            <label className="ss-timing-row"><input type="radio" name="timing" checked={configuration.timing === 'standard'} onChange={() => setTiming('standard')} /><strong>Standard timing (Official)</strong><b>{Math.round(current.totalDurationSeconds / 60)} min</b></label>
            <div className={`ss-timing-row ss-custom-timing${mode === 'exam' ? ' is-disabled' : ''}`}>
              <label><input type="radio" name="timing" disabled={mode === 'exam'} checked={configuration.timing === 'custom'} onChange={() => setTiming('custom')} /><strong>Custom time limit</strong></label>
              <div className="ss-custom-controls"><input className="ss-custom-minutes ss-glass" aria-label="Custom time limit in minutes" type="number" min={current.modules.length} max={1440} step={1} value={custom} disabled={mode === 'exam'} onChange={e => { setCustom(e.target.value); setTiming('custom') }} /><span>min</span><button className="ss-allocation" disabled={mode === 'exam'} aria-label="Module time allocation" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}><SlidersHorizontal size={19} /></button></div>
            </div>
            <label className={`ss-timing-row${mode === 'exam' ? ' is-disabled' : ''}`}><input type="radio" name="timing" disabled={mode === 'exam'} checked={configuration.timing === 'untimed'} onChange={() => setTiming('untimed')} /><strong>Untimed practice</strong></label>
          </div>
          {mode === 'exam' && <p className="ss-timing-note">Exam Mode requires official module timing.</p>}
          {advanced && <p className="ss-timing-note">Custom time is split across modules in proportion to official durations, rounded to seconds. The exact total is preserved.</p>}
        </fieldset></div>
        {!selectedSection && <label className="ss-break ss-glass"><input type="checkbox" checked={configuration.breakEnabled} disabled={mode === 'exam'} onChange={e => setBreakEnabled(e.target.checked)} /><Coffee size={28} /><span className="ss-break-copy"><strong>{mode === 'exam' ? 'Scheduled break' : 'Optional break'}</strong><span>A 10-minute break between the Reading &amp; Writing and Math sections.</span></span><small>{configuration.breakEnabled ? '+10 min' : 'Off'}</small><span className="ss-break-toggle" aria-hidden="true" /></label>}
      </section>
      <aside className="ss-summary ss-glass"><h2>Module breakdown</h2><div className="ss-breakdown">{(['reading-writing', 'math'] as const).map(section => { const selected = modules.filter(m => m.section === section); if (!selected.length) return null; const Icon = section === 'math' ? Calculator : BookOpen; return <div key={section} className="ss-breakdown-row"><Icon size={31} /><span><strong>{section === 'math' ? 'Math' : 'Reading & Writing'}</strong><small>{selected.length} modules · {selected.reduce((sum,m) => sum+m.questions.length,0)} questions</small></span><b>{untimed ? 'Untimed' : selected.map(m => formatDuration(m.durationSeconds)).join(' + ')}</b></div> })}</div>
        <div className="ss-summary-divider" /><h2>Your test summary</h2><div className="ss-summary-stats">{[{ icon: Layers3, value: current.questionCount, label: 'Questions' }, { icon: Layers3, value: modules.length, label: 'Modules' }, { icon: Clock3, value: untimed ? 'Untimed' : validCustom ? `${testMinutes} min` : 'Invalid', label: 'Test time' }].map(({ icon: Icon, value, label }) => <div className="ss-glass" key={label}><Icon size={27} /><span><strong>{value}</strong><small>{label}</small></span></div>)}</div>
        <p className="ss-session-time">{!untimed && validCustom && configuration.breakEnabled ? `${testMinutes + 10} min total session, including break` : untimed ? 'Elapsed time is tracked without a countdown.' : 'Testing time excludes breaks.'}</p>
        <div className="ss-summary-actions">
        {(!validCustom || error) && <p role="alert" className="ss-error">{error || `Enter a whole number from ${current.modules.length} to 1440 minutes.`}</p>}
        <button className="ss-start ss-dark" disabled={busy || !validCustom} onClick={() => void start()}><Play size={28} />{busy ? 'Starting…' : `Start ${mode === 'practice' ? 'Practice' : 'Exam'} Mode`}<ArrowRight size={27} /></button>
        {active && <button className="ss-previous ss-glass" onClick={() => void start(true)} disabled={busy}><Play size={28} /><span><strong>Continue Saved Attempt</strong><small>{Object.values(existing!.answers).filter(a => a.trim()).length}/{savedTest.questionCount} answered · {existing!.mode === 'exam' ? 'Exam' : 'Practice'} Mode · original timing preserved</small></span><ChevronRight /></button>}
        {previous && report && <button className="ss-previous ss-glass" onClick={review}><FileText size={29} /><span><strong>Review previous attempt</strong><small>Last attempt: {previous.testId === current.id ? 'Estimated score' : 'Previous version score'} {score}/{selectedSection ? 800 : 1600} · {report.correct}/{previousPaper!.questionCount} correct</small></span><ChevronRight /></button>}
        </div>
      </aside>
    </div>
  </main>
}
