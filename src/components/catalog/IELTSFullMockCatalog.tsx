import { lazy, Suspense } from 'react'
const DraftActions = lazy(() => import('@/components/tests/DraftActions'))
import ProgressiveCatalog from './ProgressiveCatalog'
import { useContext, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, BarChart3, Bookmark, BookOpen, Check, Clock3, Headphones, Layers3, Mic2, PenLine, Play, Search, SlidersHorizontal, Trophy } from 'lucide-react'
import UiText from '@/components/common/UiText'
import StudyAccessChip from '@/features/billing/StudyAccessChip'
import { isFreeStudyResource } from '@/features/billing/studyResources'
import { useStudyAccessPrompt } from '@/features/billing/useStudyAccessPrompt'
import { useAccountDataRevision } from '@/hooks/useAccountDataRevision'
import { useCopy } from '@/i18n/interface'
import { useBillingText } from '@/features/billing/copy'
import { useAuthStore } from '@/store/authStore'
import { accountStorageFor } from '@/utils/accountStorage'
import { getIeltsInProcessAttempts } from '@/utils/ieltsInProcessAttempts'
import { getReadingAnalysisHistory } from '@/utils/readingAnalysisStorage'
import { objectiveCatalogResult } from '@/utils/ieltsCatalogResults'
import { calculateFullMockOverallBand, FULL_MOCK_PROGRESS_EVENT, getFullMockCatalog, getFullMockResults, formatMockDuration } from '@/utils/ieltsMockCatalog'
import { TestLibraryContext } from './TestLibraryContext'
import '@/styles/library-layout.css'
import '@/styles/full-mock-catalog.css'

const icons = { listening: Headphones, reading: BookOpen, writing: PenLine, speaking: Mic2 }
const filters = [{ id: 'all', label: 'All Practices', icon: Layers3 }, { id: 'free', label: 'Free', icon: BookOpen }, { id: 'active', label: 'In Progress', icon: Clock3 }, { id: 'completed', label: 'Completed', icon: Trophy }] as const
type Status = typeof filters[number]['id']
const bookmarkKey = 'ielts-full-mock-bookmarks-v1'

export default function IELTSFullMockCatalog() {
  const { c } = useCopy()
  const text = useBillingText()
  const navigate = useNavigate()
  const location = useLocation()
  const library = useContext(TestLibraryContext)
  const owner = useAuthStore(state => state.user?.id ?? 'guest')
  const access = useStudyAccessPrompt()
  useAccountDataRevision('catalog')
  const [version, refresh] = useState(0)
  const [status, setStatus] = useState<Status>('all')
  const [query, setQuery] = useState('')
  const [savedOnly, setSavedOnly] = useState(false)
  useEffect(() => { const update = () => refresh(value => value + 1); window.addEventListener(FULL_MOCK_PROGRESS_EVENT, update); return () => window.removeEventListener(FULL_MOCK_PROGRESS_EVENT, update) }, [])
  const mocks = useMemo(() => getFullMockCatalog(), [])
  const history = getReadingAnalysisHistory(owner)
  const unfinished = getIeltsInProcessAttempts(owner)
  const bookmarks: string[] = (() => { try { const saved: unknown = JSON.parse(accountStorageFor(owner).getItem(bookmarkKey) ?? '[]'); return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [] } catch { return [] } })()
  const rows = mocks.map(mock => {
    const results = getFullMockResults(mock.id, owner)
    const completed = Object.keys(results).length === 4
    const active = !completed && (Object.keys(results).length > 0 || unfinished.some(item => item.mockId === mock.id))
    const practice = mock.sections.filter(section => section.key === 'listening' || section.key === 'reading').flatMap(section => {
      const testId = section.launchPath?.split('/').pop()
      return testId ? (objectiveCatalogResult(history, testId, section.key === 'listening' ? 4 : 3).practiceResults ?? []).map(result => ({ ...result, skillLabel: section.title })) : []
    })
    return { mock, results, completed, active, practice, overall: calculateFullMockOverallBand(results), free: isFreeStudyResource(`mock:ielts:${mock.id}`) }
  })
  const matches = (row: typeof rows[number], filter: Status) => filter === 'all' || (filter === 'completed' ? Object.keys(row.results).length > 0 || row.practice.length > 0 : filter === 'active' ? row.active : filter === 'free' ? row.free : !row.completed && !row.active && !row.practice.length)
  const search = (library?.search ?? query).trim().toLowerCase()
  const matching = rows.filter(row => (!search || `${row.mock.title} IELTS Listening Reading Writing Speaking`.toLowerCase().includes(search)) && (!savedOnly || bookmarks.includes(row.mock.id)))
  const visible = matching.filter(row => matches(row, status))
  const completed = rows.filter(row => row.completed).length
  const percentage = Math.round(completed / Math.max(1, rows.length) * 100)
  const open = (id: string, review = false) => { if (review || access.open(`mock:ielts:${id}`)) navigate(`/mock/ielts/${id}`, { state: { from: (location.state as { from?: string } | null)?.from ?? 'ielts' } }) }
  return <section className="tl-panel tl-fullmock-panel" data-revision={version}>
    <header className="tl-section-header"><div className="tl-section-copy"><span className="tl-section-icon"><Layers3 size={28} /></span><div><h2><UiText text="Full mock exams" /></h2><p><UiText text="All four skills together" /></p></div></div>
      <div className="tl-stats"><div><Layers3 size={18} /><span><strong>{rows.filter(row => row.mock.fullyReady).length}</strong><small><UiText text="Available" /></small></span></div><div><Check size={18} /><span><strong>{completed}</strong><small><UiText text="Completed" /></small></span></div><div className="tl-ring" role="img" aria-label={c('{{value1}}% completed', { value1: String(percentage) })}><svg viewBox="0 0 72 72" aria-hidden="true"><circle className="tl-ring-track" cx="36" cy="36" r="29" />{percentage > 0 && <circle className="tl-ring-value" cx="36" cy="36" r="29" pathLength="100" strokeDasharray={`${percentage} 100`} />}</svg><strong>{percentage}%</strong></div></div>
      {!library && <label className="tl-search"><Search size={19} /><input aria-label={c('Search full mocks')} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={c('Search mock...')} /></label>}
    </header>
    <div className="tl-toolbar"><div className="tl-status-bar" role="group" aria-label={c('Test status')}>{filters.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={status === id} onClick={() => setStatus(id)}><Icon size={19} /><span><UiText text={label} /></span><b>{matching.filter(row => matches(row, id)).length}</b></button>)}</div>
      <details className="tl-filter"><summary aria-label={c('Filter tests')}><SlidersHorizontal size={22} /></summary><div className="tl-filter-popover"><label className="tl-checkbox"><input type="checkbox" checked={savedOnly} onChange={event => setSavedOnly(event.target.checked)} /><UiText text="Bookmarked only" /></label><button type="button" onClick={() => { setSavedOnly(false); setStatus('all') }}><UiText text="Reset filters" /></button></div></details>
    </div>
    <ProgressiveCatalog items={visible} resetKey={JSON.stringify([owner, search, status, savedOnly, visible.map(row => row.mock.id)])}>{shown => <div className="tl-grid" aria-live="polite">{shown.map(({ mock, results, completed: done, active, practice, overall }) => <article className="tl-card tl-fullmock-card ielts-catalog-card" key={mock.id} data-mock-id={mock.id}>
      <img className="tl-card-landscape" src={`/assets/test-library/listening/${mock.index}.webp`} alt="" width={640} height={180} loading={mock.index <= 6 ? 'eager' : 'lazy'} />
      <div className="tl-card-top">{done ? <span className="tl-status is-completed"><Check size={14} /><UiText text="Completed" /></span> : active ? <span className="tl-status is-progress"><Play size={14} /><UiText text="In Progress" /></span> : practice.length ? <span className="tl-status is-progress"><Check size={14} /><UiText text="Results" /></span> : <StudyAccessChip resource={`mock:ielts:${mock.id}`} />}
        <button type="button" className="tl-bookmark" aria-label={c(bookmarks.includes(mock.id) ? 'Remove bookmark' : 'Bookmark test')} aria-pressed={bookmarks.includes(mock.id)} onClick={() => { accountStorageFor(owner).setItem(bookmarkKey, JSON.stringify(bookmarks.includes(mock.id) ? bookmarks.filter(id => id !== mock.id) : [...bookmarks, mock.id])); refresh(value => value + 1) }}><Bookmark size={19} fill={bookmarks.includes(mock.id) ? 'currentColor' : 'none'} /></button></div>
      <h3><Layers3 size={24} /><span><UiText text="Full Mock" /> {mock.index}</span></h3>
      <div className="tl-card-access"><StudyAccessChip resource={`mock:ielts:${mock.id}`} /><i /><span>{mock.fullyReady ? <UiText text="All four skills together" /> : text(`${mock.readyCount}/4 sections available`, `${mock.readyCount}/4 bo‘lim mavjud`, `Доступно ${mock.readyCount}/4 разделов`)}</span></div>
      <div className="tl-card-meta"><span><Clock3 size={16} />{formatMockDuration(mock.totalMinutes)}</span><span><Layers3 size={17} />4 <UiText text="sections" /></span></div>
      <div className="tl-mock-skill-results">{mock.sections.map(section => { const Icon = icons[section.key]; const result = results[section.key]; return <div key={section.key} data-mock-skill={section.key}><Icon size={17} /><span><UiText text={section.title} /></span>{result ? result.assessmentStatus === 'pending' ? <small><UiText text="Assessment pending" /></small> : <strong>{result.band.toFixed(1)}<small>/9</small></strong> : <small>—</small>}</div> })}</div>
      <div className="tl-performance tl-mock-performance">{done ? overall !== null ? <div className="tl-score-line"><span><UiText text="Overall band" /> <strong>{overall.toFixed(1)}</strong><small> / 9.0</small></span></div> : <p><UiText text="Assessment pending" /></p> : <div className="tl-score-line"><span><UiText text="Sections completed" /></span><strong>{Object.keys(results).length}/4</strong></div>}<progress className="tl-performance-track" value={Object.keys(results).length} max={4} /></div>
      <div className="tl-card-actions"><button className="tl-launch tl-dark" type="button" aria-label={c(done ? 'Review Full Mock {{value1}}' : '{{value1}} Full Mock {{value2}}', done ? { value1: String(mock.index) } : { value1: active ? 'Continue' : mock.fullyReady ? 'Start' : text('View sections', 'Bo‘limlarni ko‘rish', 'Посмотреть разделы'), value2: String(mock.index) })} onClick={() => open(mock.id, done)}>{done ? <BarChart3 size={19} /> : <Play size={19} />}{!done && !active && !mock.fullyReady ? text('View sections', 'Bo‘limlarni ko‘rish', 'Посмотреть разделы') : <UiText text={done ? 'View results' : active ? 'Continue' : 'Start'} />}<ArrowRight size={19} /></button>
        <button type="button" className="tl-card-secondary" disabled={!done} aria-label={`${c('Analyze')} Full Mock ${mock.index}`} title={c(done ? 'Analyze' : 'No completed attempt yet.')} onClick={() => open(mock.id, true)}><BarChart3 size={19} /></button>{active && unfinished.find(attempt => attempt.mockId === mock.id) && <Suspense fallback={null}><DraftActions attempt={unfinished.find(attempt => attempt.mockId === mock.id)!} /></Suspense>}</div>
    </article>)}</div>}</ProgressiveCatalog>
    {!visible.length && <div className="tl-empty"><UiText text="No mocks found for this filter." /><button type="button" onClick={() => { library?.onSearchChange(''); setQuery(''); setStatus('all'); setSavedOnly(false) }}><UiText text="Reset filters" /></button></div>}
  </section>
}
