import mathArt from '@/pages/hub/class-math.webp'
import englishArt from '@/pages/hub/class-book.webp'
import writing from '@/pages/hub/coach-mistakes.webp'
import speaking from '@/pages/hub/class-voice.webp'
import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarClock, Plus, Target, Users } from 'lucide-react'
import { useAsyncData } from '@/hooks/useAsyncData'
import { learningCenterApi } from './api'
import { startAssignment } from './assignmentNavigation'
import { useAuthStore } from '@/store/authStore'
import { Avatar, CenterPageHeading, CenterPanel, CenterSkeleton, EmptyState, ErrorState, inputClass, Modal, primaryButton, secondaryButton } from './components'
import type { CenterAssignment, CenterExamTrack } from './types'

export default function AssignmentsView({ slug, canManage }: { slug: string; canManage: boolean }) {
  const { c: uiCopy } = useCopy()
  const navigate = useNavigate()
  const userId = useAuthStore((state) => state.user?.id)
  const [createOpen, setCreateOpen] = useState(false)
  const [openError, setOpenError] = useState('')
  const [opening, setOpening] = useState(false)
  const [filter, setFilter] = useState('ALL')
  const { data, loading, error, refetch } = useAsyncData(() => learningCenterApi.assignments(slug), [slug])
  const groups = useAsyncData(() => learningCenterApi.groupOptions(slug), [slug])
  const students = useAsyncData(() => learningCenterApi.studentOptions(slug), [slug])
  const assignments = data?.assignments.filter((assignment) => {
    if (filter === 'ALL') return true
    if (filter === 'OVERDUE') return assignment.pipeline.overdue > 0
    if (filter === 'COMPLETED') return assignment.pipeline.completed === assignment.submissions.length && assignment.submissions.length > 0
    return assignment.examTrack === filter
  }) ?? []

  async function openAssignment(assignment: CenterAssignment) {
    if (opening) return
    setOpening(true); setOpenError('')
    try {
      const ownSubmission = assignment.submissions.find((submission) => submission.studentId === userId)
      if (!ownSubmission) throw new Error('Your assignment submission could not be found. Refresh this page and try again.')
      navigate(await startAssignment(slug, { ...ownSubmission, assignmentId: assignment.id, routePath: assignment.routePath }))
    } catch (failure) { setOpenError(failure instanceof Error ? failure.message : 'Could not open assignment. Please try again.') }
    finally { setOpening(false) }
  }

  async function completePractice(assignment: CenterAssignment) {
    if (opening) return
    setOpening(true); setOpenError('')
    try {
      const submission = assignment.submissions.find((item) => item.studentId === userId)
      if (!submission) throw new Error('Your assignment submission could not be found.')
      await learningCenterApi.updateSubmission(slug, submission.id, { status: 'COMPLETED', progress: 100 })
      await refetch()
    } catch (failure) { setOpenError(failure instanceof Error ? failure.message : 'Could not complete assignment.') }
    finally { setOpening(false) }
  }

  return (
    <div className="space-y-6">
      <CenterPageHeading eyebrow="Learning plan" title={uiCopy("Assignments")} description={uiCopy("SAT and IELTS tasks, deadlines and completion in one place.")} action={canManage ? <button type="button" onClick={() => setCreateOpen(true)} className={primaryButton}><Plus className="h-4 w-4" /> <UiText text={"New assignment"} /></button> : undefined} />
      {openError && <p role="alert" className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">{openError}</p>}
      <div className="flex flex-wrap gap-2">{['ALL', 'SAT', 'IELTS', 'OVERDUE', 'COMPLETED'].map((item) => <button key={item} type="button" onClick={() => setFilter(item)} aria-pressed={filter === item} className={`rounded-xl px-4 py-2.5 text-xs font-bold transition ${filter === item ? 'bg-gradient-to-r from-ivy-800 to-ivy-500 text-white shadow-[0_8px_18px_rgb(var(--ivy-primary-700-rgb)/0.2)]' : 'border border-slate-200 bg-white/80 text-slate-600 hover:border-ivy-200 hover:text-ivy-700'}`}>{item === 'ALL' ? <UiText text={"All assignments"} /> : item.toLowerCase().replace(/^./, (value) => value.toUpperCase())}</button>)}</div>
      {loading && !data ? <CenterSkeleton blocks={6} /> : error ? <ErrorState message={error} onRetry={() => void refetch()} /> : assignments.length ? (
        <div className="grid gap-5 xl:grid-cols-2">
          {assignments.map((assignment) => <AssignmentCard key={assignment.id} assignment={assignment} canManage={canManage} opening={opening} onOpen={() => void openAssignment(assignment)} onComplete={() => void completePractice(assignment)} />)}
        </div>
      ) : <CenterPanel><EmptyState title={uiCopy("No assignments in this view")} description={uiCopy("Create focused work from Ivygoo's SAT, IELTS, Writing, Speaking and vocabulary experiences.")} action={canManage ? <button type="button" onClick={() => setCreateOpen(true)} className={primaryButton}><UiText text={"Create first assignment"} /></button> : undefined} /></CenterPanel>}
      {createOpen && <CreateAssignmentModal open={createOpen} onClose={() => setCreateOpen(false)} slug={slug} groups={groups.data?.groups ?? []} students={students.data?.students ?? []} onDone={() => { setCreateOpen(false); void refetch() }} />}
    </div>
  )
}

function AssignmentCard({ assignment, canManage, opening, onOpen, onComplete }: { opening: boolean; assignment: CenterAssignment; canManage: boolean; onOpen: () => void; onComplete: () => void }) {
  const { c: uiCopy } = useCopy()
  const total = Object.values(assignment.pipeline).reduce((sum, count) => sum + count, 0) || 1
  const completePercent = Math.round((assignment.pipeline.completed / total) * 100)
  const art = assignment.kind === 'WRITING' ? writing : assignment.kind === 'SPEAKING' ? speaking : assignment.examTrack === 'SAT' ? mathArt : englishArt
  return (
    <CenterPanel className="lc-assignment-card p-5 sm:p-6">
      <div className="flex items-start gap-4"><img className="class-track" src={art} alt="" /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">{assignment.examTrack} · <UiText text={assignment.kind} /></span>{assignment.pipeline.overdue ? <span className="rounded-full bg-ivy-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-ivy-600">{assignment.pipeline.overdue} <UiText text={"overdue"} /></span> : null}</div><h2 className="mt-2 truncate text-lg font-bold text-slate-950">{assignment.title}</h2><p className="mt-1 line-clamp-2 text-xs font-medium leading-5 text-slate-500">{assignment.description || <UiText text={"Focused Ivygoo practice assignment."} />}</p></div></div>
      <div className="mt-5 grid grid-cols-4 gap-2"><Pipeline label={uiCopy("Assigned")} value={assignment.pipeline.assigned} /><Pipeline label={uiCopy("Working")} value={assignment.pipeline.inProgress} tone="red" /><Pipeline label={uiCopy("Done")} value={assignment.pipeline.completed} tone="green" /><Pipeline label={uiCopy("Overdue")} value={assignment.pipeline.overdue} tone="red" /></div>
      <div className="mt-4"><div className="flex justify-between text-[10px] font-bold text-slate-500"><span><UiText text={"Completion"} /></span><span>{completePercent}%</span></div><div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-blue-700 to-blue-500" style={{ width: `${completePercent}%` }} /></div></div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4"><div className="flex flex-wrap items-center gap-3 text-[10px] font-bold text-slate-500"><span className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />{assignment.group?.name ?? (assignment.studentId ? 'Individual' : 'All students')}</span><span className="flex items-center gap-1.5"><CalendarClock className="h-3.5 w-3.5" /><UiText text={"Due"} /> {new Date(assignment.dueAt).toLocaleDateString()}</span>{assignment.targetScore ? <span className="flex items-center gap-1.5"><Target className="h-3.5 w-3.5" />{assignment.targetScore}</span> : null}</div>{!canManage ? <button type="button" disabled={opening} onClick={onOpen} className={primaryButton}>{opening ? <UiText text={"Opening..."} /> : <UiText text={"Open assignment"} />}</button> : <span className="text-[10px] font-bold text-slate-400"><UiText text={"Created by"} /> {assignment.createdBy.fullName}</span>}</div>
      {canManage && assignment.submissions.length ? <div className="mt-4 flex -space-x-2">{assignment.submissions.slice(0, 8).map((submission) => <Avatar key={submission.id} name={submission.student.fullName} url={submission.student.avatarUrl} size="sm" />)}{assignment.submissions.length > 8 ? <span className="grid h-8 w-8 place-items-center rounded-xl bg-slate-900 text-[10px] font-bold text-white ring-2 ring-white">+{assignment.submissions.length - 8}</span> : null}</div> : null}
      {!canManage && ['PRACTICE', 'VOCABULARY'].includes(assignment.kind) && completePercent < 100 && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/60 pt-4"><p className="max-w-xs text-xs leading-5 text-slate-600"><UiText text={"Finished this practice? Mark it complete for your teacher."} /></p><button type="button" disabled={opening} onClick={onComplete} className={secondaryButton}><UiText text={"Mark complete"} /></button></div>}
    </CenterPanel>
  )
}

function Pipeline({ label, value, tone = 'default' }: { label: string; value: number; tone?: 'default' | 'blue' | 'green' | 'red' }) {
  const color = tone === 'blue' ? 'text-ivy-700 bg-ivy-50' : tone === 'green' ? 'text-slate-700 bg-slate-100' : tone === 'red' ? 'text-ivy-700 bg-ivy-50' : 'text-slate-700 bg-slate-50'
  return <div className={`rounded-xl p-2.5 text-center ${color}`}><p className="text-lg font-bold">{value}</p><p className="text-[10px] font-bold uppercase tracking-wider opacity-70"><UiText text={label} /></p></div>
}

function CreateAssignmentModal({ open, onClose, slug, groups, students, onDone }: { open: boolean; onClose: () => void; slug: string; groups: Array<{ id: string; name: string; examTrack: CenterExamTrack }>; students: Array<{ id: string; fullName: string }>; onDone: () => void }) {
  const { c: uiCopy } = useCopy()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [kind, setKind] = useState<CenterAssignment['kind']>('TEST')
  const [examTrack, setExamTrack] = useState<CenterExamTrack>('SAT')
  const [audience, setAudience] = useState<'ALL' | 'GROUP' | 'STUDENT'>('ALL')
  const [audienceId, setAudienceId] = useState('')
  const [routePath, setRoutePath] = useState('/sat')
  const [targetScore, setTargetScore] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  function destinationFor(type: CenterAssignment['kind'], track: CenterExamTrack) {
    if (type === 'WRITING') return '/ielts/writing/tests'
    if (type === 'SPEAKING') return '/ielts/speaking/tests'
    if (type === 'VOCABULARY') return '/vocabulary'
    return track === 'IELTS' ? '/ielts' : '/sat'
  }
  function chooseTrack(value: CenterExamTrack) { setExamTrack(value); setRoutePath(destinationFor(kind, value)) }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); if (busy) return; setBusy(true); setError('')
    try {
      if (!routePath.startsWith('/') || routePath.startsWith('//') || routePath.includes('\\')) throw new Error('Enter a local Ivygoo path beginning with /.')
      if (new Date(dueAt).getTime() <= Date.now()) throw new Error('Choose a deadline in the future.')
      if (title.trim().length < 3) throw new Error('Enter an assignment title with at least 3 characters.')
      if (audience !== 'ALL' && !audienceId) throw new Error('Choose a group or student.')
      await learningCenterApi.createAssignment(slug, { title, description: description || undefined, kind, examTrack, routePath, targetScore: targetScore || undefined, dueAt: new Date(dueAt).toISOString(), ...(audience === 'GROUP' ? { groupId: audienceId } : audience === 'STUDENT' ? { studentId: audienceId } : {}) })
      onDone()
    } catch (submitError) { setError(submitError instanceof Error ? submitError.message : 'Could not create assignment.') }
    finally { setBusy(false) }
  }
  return <Modal open={open} onClose={onClose} busy={busy} title={uiCopy("Create an assignment")} description={uiCopy("Translate an insight into measurable student action.")}><form onSubmit={submit} className="space-y-4"><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-700"><UiText text={"Assignment title"} /></span><input required minLength={3} maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} className={inputClass} placeholder={uiCopy("30 Advanced Math Questions")} /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-700"><UiText text={"Teacher brief"} /></span><textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={2} className={`${inputClass} h-auto py-3`} placeholder={uiCopy("Focus on geometry errors from the last diagnostic.")} /></label><div className="grid gap-3 sm:grid-cols-2"><label><span className="mb-1.5 block text-xs font-bold text-slate-700"><UiText text={"Track"} /></span><select value={examTrack} onChange={(event) => chooseTrack(event.target.value as CenterExamTrack)} className={inputClass}><option value="SAT" disabled={['WRITING', 'SPEAKING'].includes(kind)}>SAT</option><option value="IELTS">IELTS</option><option value="BOTH" disabled={['WRITING', 'SPEAKING'].includes(kind)}><UiText text={"Both"} /></option></select></label><label><span className="mb-1.5 block text-xs font-bold text-slate-700"><UiText text={"Type"} /></span><select value={kind} onChange={(event) => { const value = event.target.value as CenterAssignment['kind']; setKind(value); const track = ['WRITING', 'SPEAKING'].includes(value) ? 'IELTS' : examTrack; setExamTrack(track); setRoutePath(destinationFor(value, track)) }} className={inputClass}><option value="TEST"><UiText text={"Full test"} /></option><option value="PRACTICE"><UiText text={"Practice"} /></option><option value="WRITING"><UiText text={"Writing"} /></option><option value="SPEAKING"><UiText text={"Speaking"} /></option><option value="VOCABULARY"><UiText text={"Vocabulary"} /></option></select></label></div><div className="grid gap-3 sm:grid-cols-[.55fr_1fr]"><label><span className="mb-1.5 block text-xs font-bold text-slate-700"><UiText text={"Audience"} /></span><select value={audience} onChange={(event) => { setAudience(event.target.value as 'ALL' | 'GROUP' | 'STUDENT'); setAudienceId('') }} className={inputClass}><option value="ALL"><UiText text={"All my students"} /></option><option value="GROUP"><UiText text={"Group"} /></option><option value="STUDENT"><UiText text={"One student"} /></option></select></label><label><span className="mb-1.5 block text-xs font-bold text-slate-700">{audience === 'ALL' ? <UiText text={"Delivery"} /> : <UiText text={"Select {{value1}}"} values={{ value1: String(audience.toLowerCase()) }} />}</span><select disabled={audience === 'ALL'} required={audience !== 'ALL'} value={audienceId} onChange={(event) => setAudienceId(event.target.value)} className={inputClass}><option value="">{audience === 'ALL' ? <UiText text={"Every student in your teaching scope ({{value1}})"} values={{ value1: String(students.length) }} /> : <UiText text={"Choose..."} />}</option>{audience === 'GROUP' ? groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>) : students.map((student) => <option key={student.id} value={student.id}>{student.fullName}</option>)}</select></label></div><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-700"><UiText text={"Ivygoo destination"} /></span><input required value={routePath} onChange={(event) => setRoutePath(event.target.value)} className={inputClass} placeholder="/sat or /ielts/writing/tests" /></label><div className="grid gap-3 sm:grid-cols-2"><label><span className="mb-1.5 block text-xs font-bold text-slate-700"><UiText text={"Deadline"} /></span><input required type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} className={inputClass} /></label><label><span className="mb-1.5 block text-xs font-bold text-slate-700"><UiText text={"Target score"} /></span><input value={targetScore} onChange={(event) => setTargetScore(event.target.value)} className={inputClass} placeholder={examTrack === 'SAT' ? '1400' : '7.0'} /></label></div>{error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700">{error}</p> : null}<div className="flex justify-end gap-2"><button type="button" disabled={busy} onClick={onClose} className={secondaryButton}><UiText text={"Cancel"} /></button><button disabled={busy} className={primaryButton}><Plus className="h-4 w-4" />{busy ? <UiText text={"Publishing..."} /> : <UiText text={"Publish assignment"} />}</button></div></form></Modal>
}
