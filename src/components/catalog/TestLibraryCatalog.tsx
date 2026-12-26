import { lazy, Suspense } from 'react'
const DraftActions = lazy(() => import('@/components/tests/DraftActions'))
import ProgressiveCatalog from './ProgressiveCatalog'
import CambridgeBookFilter from './CambridgeBookFilter'
import CatalogFilterMenu from './CatalogFilterMenu'
import { prepareIeltsRetake } from '@/utils/ieltsRetake'
import CatalogPracticeResults from './CatalogPracticeResults'
import '@/styles/full-mock-catalog.css'
import { useContext, useMemo, useState, type ComponentProps } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, BarChart3, BookOpenText, Bookmark, Check, CheckCircle2, Clock3, FileText, Headphones, Layers3, Lock, Mic2, PenLine, Play, RotateCcw, Search, SlidersHorizontal, Trophy } from 'lucide-react'
import CompactIeltsCatalog, { type CompactIeltsTestRow } from './CompactIeltsCatalog'
import { TestLibraryContext } from './TestLibraryContext'
import { useStudyAccessPrompt } from '@/features/billing/useStudyAccessPrompt'
import { isFreeStudyResource } from '@/features/billing/studyResources'
import StudyAccessChip from '@/features/billing/StudyAccessChip'
import { useAuthStore } from '@/store/authStore'
import { accountStorageFor } from '@/utils/accountStorage'
import { getIeltsInProcessAttempts } from '@/utils/ieltsInProcessAttempts'
import { useAccountDataRevision } from '@/hooks/useAccountDataRevision'
import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import '@/styles/test-library-responsive.css'
import '@/styles/library-layout.css'

type Props = ComponentProps<typeof CompactIeltsCatalog>
const meta = {
  listening: { label: 'Listening Tests', icon: Headphones, description: 'Focused audio practice with complete academic simulations.' },
  reading: { label: 'Reading Tests', icon: BookOpenText, description: 'Build understanding with complete academic reading tests.' },
  writing: { label: 'Writing Tests', icon: PenLine, description: 'Develop clear, confident answers for Task 1 and Task 2.' },
  speaking: { label: 'Speaking Tests', icon: Mic2, description: 'Practice your fluency, pronunciation, and confidence.' },
}
const statuses = [
  { id: 'all', label: 'All Practices', icon: Layers3 },
  { id: 'cambridge', label: 'Cambridge', icon: BookOpenText },
  { id: 'free', label: 'Free', icon: BookOpenText },
  { id: 'active', label: 'In Progress', icon: Clock3 },
  { id: 'completed', label: 'Completed', icon: Trophy },
] as const
type Status = typeof statuses[number]['id']
const bookmarkKey = 'ielts-library-bookmarks-v1'

function readBookmarks(owner: string): string[] {
  try {
    const value: unknown = JSON.parse(accountStorageFor(owner).getItem(bookmarkKey) ?? '[]')
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []
  } catch { return [] }
}

function Performance({ row }: { row: CompactIeltsTestRow }) {
  const band = row.result ? (row.result.maximum === 9 ? row.result.score : undefined) : row.band
  const detail = row.result?.detail ?? row.scoreLabel
  const counts = detail?.match(/^(\d+)\s*\/\s*(\d+) correct$/)
  const numerator = counts ? Number(counts[1]) : row.result?.score
  const denominator = counts ? Number(counts[2]) : row.result?.maximum
  const percent = numerator !== undefined && denominator && denominator > 0
    ? Math.max(0, Math.min(100, numerator / denominator * 100)) : undefined
  return <div className="tl-performance">
    <div className="tl-score-line">
      {band !== undefined && Number.isFinite(band) ? <span><UiText text="Band" /> <strong>{band.toFixed(1)}</strong><small> / 9.0</small></span>
        : row.progressLabel ? <span><UiText text={row.progressLabel} /></span> : <span><UiText text="Completed" /></span>}
      {detail && <span><UiText text={detail} /></span>}
    </div>
    {percent !== undefined && <progress className="tl-performance-track" value={percent} max={100} aria-label={detail} />}
  </div>
}

function PremiumCatalog({ search, resetSearch, ...props }: Props & { search: string; resetSearch: () => void }) {
  const { section, rows, onLaunch, headerExtra } = props
  const { c: uiCopy } = useCopy()
  const navigate = useNavigate()
  const location = useLocation()
  const access = useStudyAccessPrompt()
  const owner = useAuthStore(state => state.user?.id ?? 'guest')
  const revision = useAccountDataRevision('catalog')
  const [bookmarkRevision, setBookmarkRevision] = useState(0)
  const bookmarks = useMemo(() => readBookmarks(owner), [owner, revision, bookmarkRevision])
  const savedAttempts = useMemo(() => getIeltsInProcessAttempts(owner), [owner, revision])
  const [sort, setSort] = useState('catalog')
  const [status, setStatus] = useState<Status>('all')
  const [cambridgeBook, setCambridgeBook] = useState(0)
  const [savedOnly, setSavedOnly] = useState(false)
  const info = meta[section]
  const Icon = info.icon
  const available = rows.filter(row => row.available)
  const completed = available.filter(row => row.completed).length
  const percentage = available.length ? Math.round(completed / available.length * 100) : 0
  const query = `${search} ${props.searchTerm}`.trim().toLowerCase()
  const resumeFor = (row: CompactIeltsTestRow) => savedAttempts.find(attempt =>
    !attempt.mockId && attempt.pathname.endsWith(`/${row.id}`) && attempt.detail.toLowerCase() === section)
  const matchesStatus = (row: CompactIeltsTestRow, filter: Status) => {
    if (filter === 'cambridge') return Boolean(row.cambridge)
    if (filter === 'completed') return Boolean(row.completed || row.practiceResults?.length)
    if (filter === 'active') return Boolean(resumeFor(row))
    if (filter === 'free') return row.available && isFreeStudyResource(`test:${section}:${row.id}`)
    return true
  }
  const matchingRows = rows.filter(row => (!query || `${row.title} ${row.subtitle} ${row.badge} ${section}`.toLowerCase().includes(query))
    && (!savedOnly || bookmarks.includes(`${section}:${row.id}`)))
  const visible = matchingRows.filter(row => matchesStatus(row, status)
    && (status !== 'cambridge' || !cambridgeBook || row.cambridge?.book === cambridgeBook)).sort((a, b) =>
    sort === 'newest' ? b.number - a.number : sort === 'title' ? a.title.localeCompare(b.title, undefined, { numeric: true }) : a.number - b.number)
  const toggleBookmark = (id: string) => {
    const current = readBookmarks(owner)
    accountStorageFor(owner).setItem(bookmarkKey, JSON.stringify(current.includes(id) ? current.filter(value => value !== id) : [...current, id]))
    setBookmarkRevision(value => value + 1)
  }
  const launch = (row: CompactIeltsTestRow) => {
    if (!access.open(`test:${section}:${row.id}`)) return
    const saved = resumeFor(row)
    if (saved) {
      navigate({ pathname: saved.pathname, search: saved.search }, {
        state: { ...(saved.state as object ?? {}), resumeIntent: true, returnTo: `${location.pathname}${location.search}${location.hash}` },
      })
    } else { prepareIeltsRetake(section, row.id, owner); onLaunch(row) }
  }

  return <section className="tl-panel" aria-labelledby={`tl-${section}-heading`}>
    <header className="tl-section-header">
      <div className="tl-section-copy">
        <span className="tl-section-icon" aria-hidden="true"><Icon size={36} strokeWidth={1.65} /></span>
        <div><h2 id={`tl-${section}-heading`}><UiText text={info.label} /></h2><p><UiText text={info.description} /></p></div>
      </div>
      <div className="tl-stats" aria-label={uiCopy('Test progress')}>
        <div><Layers3 size={23} aria-hidden="true" /><span><strong>{available.length}</strong><small><UiText text="Available" /></small></span></div>
        <div><CheckCircle2 size={23} aria-hidden="true" /><span><strong>{completed}</strong><small><UiText text="Completed" /></small></span></div>
        <div className="tl-ring" role="img" aria-label={uiCopy('{{value1}}% completed', { value1: String(percentage) })}>
          <svg viewBox="0 0 72 72" aria-hidden="true"><circle className="tl-ring-track" cx="36" cy="36" r="29" />{percentage > 0 && <circle className="tl-ring-value" cx="36" cy="36" r="29" pathLength="100" strokeDasharray={`${percentage} 100`} />}</svg><strong>{percentage}%</strong>
        </div>
      </div>
    </header>
    <div className="tl-toolbar">
      <div className="tl-status-bar" role="group" aria-label={uiCopy('Test status')}>
        {statuses.map(({ id, label, icon: StatusIcon }) => <button key={id} type="button" aria-pressed={status === id} data-status={id}
          onClick={() => setStatus(id)}>
          <StatusIcon size={19} aria-hidden="true" /><span><UiText text={label} /></span><b>{matchingRows.filter(row => matchesStatus(row, id)).length}</b>
        </button>)}
      </div>
      {props.contentFilters ? <CatalogFilterMenu activeCount={(props.contentFilterCount ?? 0) + Number(savedOnly) + Number(sort !== 'catalog')} resultCount={visible.length}
        onReset={() => { setStatus('all'); setCambridgeBook(0); setSavedOnly(false); setSort('catalog'); props.onSearchChange(''); resetSearch(); props.onResetFilters?.() }}>
        {props.contentFilters}
        <div className="catalog-filter-options">
          <label><UiText text="Sort tests" /><select aria-label={uiCopy('Sort tests')} value={sort} onChange={event => setSort(event.target.value)}><option value="catalog">{uiCopy('Test number')}</option><option value="newest">{uiCopy('Newest')}</option><option value="title">{uiCopy('Title')}</option></select></label>
          <label className="catalog-filter-checkbox"><input type="checkbox" checked={savedOnly} onChange={event => setSavedOnly(event.target.checked)} /><UiText text="Bookmarked only" /></label>
        </div>
      </CatalogFilterMenu> : <details className="tl-filter">
        <summary aria-label={uiCopy('Filter tests')} title={uiCopy('Filter tests')}><SlidersHorizontal size={22} aria-hidden="true" />{(savedOnly || sort !== 'catalog') && <span className="tl-filter-dot" />}</summary>
        <div className="tl-filter-popover">
          {!props.contentFilters && (section === 'writing' || section === 'speaking') && props.filters && props.onFilterChange && <label><UiText text="Practice content" /><select aria-label={uiCopy('Practice content')} value={props.activeFilter} onChange={event => props.onFilterChange?.(event.target.value)}>{props.filters.map(filter => <option key={filter.value} value={filter.value}>{uiCopy(filter.label)}</option>)}</select></label>}
          <label><UiText text="Sort tests" /><select aria-label={uiCopy('Sort tests')} value={sort} onChange={event => setSort(event.target.value)}><option value="catalog">{uiCopy('Test number')}</option><option value="newest">{uiCopy('Newest')}</option><option value="title">{uiCopy('Title')}</option></select></label>
          <label className="tl-checkbox"><input type="checkbox" checked={savedOnly} onChange={event => setSavedOnly(event.target.checked)} /><UiText text="Bookmarked only" /></label>
          <button type="button" onClick={() => { setStatus('all'); setCambridgeBook(0); setSavedOnly(false); setSort('catalog'); props.onSearchChange(''); resetSearch(); props.onResetFilters?.() }}><UiText text="Reset filters" /></button>
        </div>
      </details>}
    </div>
    {status === 'cambridge' && <CambridgeBookFilter rows={matchingRows} selectedBook={cambridgeBook} onSelect={setCambridgeBook} />}
    {headerExtra && <div className="tl-access-note">{headerExtra}</div>}
    <ProgressiveCatalog items={visible} resetKey={JSON.stringify([owner, section, query, status, cambridgeBook, sort, savedOnly, props.activeFilter, visible.map(row => row.id)])}>{shown => <div className="tl-grid" aria-live="polite" aria-relevant="additions removals">
      {shown.map(row => {
        const saved = bookmarks.includes(`${section}:${row.id}`)
        const resume = resumeFor(row)
        const details = (row.detail ?? '').split(/\s*[·•]\s*/).filter(Boolean)
        return <article key={row.id} className={`tl-card ielts-catalog-card${row.completed ? ' is-completed' : ''}${!row.available ? ' is-unavailable' : ''}`}>
          <img className="tl-card-landscape" src={`/assets/test-library/${section}/${row.coverNumber ?? row.number}.webp`} alt="" width={640} height={180} loading={row.number <= 6 ? 'eager' : 'lazy'} decoding="async" />
          <div className="tl-card-top">
            {resume ? <span className="tl-status is-progress"><Play size={13} aria-hidden="true" /><UiText text="In Progress" /></span>
              : row.completed ? <span className="tl-status is-completed"><Check size={13} aria-hidden="true" /><UiText text="Completed" /></span> : row.assessmentPending ? <span className="tl-status is-progress"><Clock3 size={13} /><UiText text="Assessment pending" /></span> : row.practiceResults?.length ? <span className="tl-status is-progress"><Check size={13} aria-hidden="true" /><UiText text="Practice results" /></span> : <StudyAccessChip resource={`test:${section}:${row.id}`} />}
            <button className="tl-bookmark" type="button" aria-label={uiCopy(saved ? 'Remove bookmark' : 'Bookmark test')} aria-pressed={saved} onClick={() => toggleBookmark(`${section}:${row.id}`)}><Bookmark size={19} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" /></button>
          </div>
          <h3><Icon size={24} strokeWidth={1.7} aria-hidden="true" />{row.title}</h3>
          {row.cambridge && <p className="tl-card-subtitle">{section === 'writing' && props.activeFilter !== 'full' ? `Cambridge IELTS ${row.cambridge.book} · Test ${row.cambridge.test}` : row.subtitle}</p>}
          <div className="tl-card-access">
            <StudyAccessChip resource={`test:${section}:${row.id}`} />
            {row.badge && <><i aria-hidden="true" /><span><UiText text={row.badge} /></span></>}
            {row.completed && !resume && <><i aria-hidden="true" /><span className="tl-completion-label"><Check size={14} aria-hidden="true" /><UiText text="Completed" /></span></>}
          </div>
          <div className="tl-card-meta">
            {row.durationMinutes ? <span><Clock3 size={16} aria-hidden="true" />{row.durationMinutes} <UiText text="min" /></span> : null}
            {details.map((detail, index) => <span key={detail}>{index === 0 ? <Layers3 size={17} aria-hidden="true" /> : <FileText size={16} aria-hidden="true" />}<UiText text={detail} /></span>)}
          </div>
          {resume ? <p className="tl-no-result">{resume.total > 0 ? `${resume.answered}/${resume.total} ` : ''}<UiText text="Saved progress" /></p>
            : row.partial ? <div className="tl-practice-summary">
              {(!row.practiceResults?.length || row.practiceResults.length > 1) && <div className="tl-score-line"><span><UiText text={row.progressLabel ?? 'Practice results'} /></span><strong><UiText text={row.scoreLabel ?? ''} /></strong></div>}
              <CatalogPracticeResults results={row.practiceResults} />
            </div> : <>
              {(row.completed || row.progressLabel || row.scoreLabel) ? <Performance row={row} /> : <p className="tl-no-result"><UiText text="No completed attempt yet." /></p>}
              {!row.completed && <CatalogPracticeResults results={row.practiceResults} />}
            </>}
          {section === 'writing' && !/^(Complete academic|New full test|Cambridge IELTS \d+ · Test \d+$)/.test(row.subtitle) && <p className="tl-card-subtitle">{row.cambridge ? row.subtitle.replace(/^Cambridge IELTS \d+ · Test \d+ · /, '') : row.subtitle}</p>}
          <div className="tl-card-actions">
            <button type="button" className={`tl-launch${row.completed || resume ? ' tl-dark' : ''}`} disabled={!row.available} onClick={() => launch(row)}>
              {!row.available ? <Lock size={17} aria-hidden="true" /> : row.completed && !resume ? <RotateCcw size={18} aria-hidden="true" /> : <Play size={19} aria-hidden="true" />}
              <UiText text={!row.available ? 'Coming soon' : resume ? 'Continue' : row.completed ? 'Retake' : 'Open'} /><ArrowRight size={20} aria-hidden="true" />
            </button>
            <button type="button" className="tl-card-secondary" disabled={!row.completed && !row.progressLabel && !row.practiceResults?.length} aria-label={`${uiCopy('Analyze')} ${row.title}`} title={uiCopy(row.completed || row.progressLabel || row.practiceResults?.length ? 'Analyze' : 'No completed attempt yet.')} onClick={() => navigate(`/ielts/analysis/${section}/${encodeURIComponent(row.id)}`, { state: { returnTo: location.pathname + location.search + location.hash, testTitle: row.title } })}><BarChart3 size={19} aria-hidden="true" /></button>
            {resume && <Suspense fallback={null}><DraftActions attempt={resume} /></Suspense>}
          </div>
        </article>
      })}
    </div>}</ProgressiveCatalog>
    {!visible.length && <div className="tl-empty" role="status"><Search size={26} aria-hidden="true" /><p><UiText text={status === 'cambridge' && !rows.some(row => row.cambridge) ? 'Cambridge tests are being prepared.' : 'No tests found.'} /></p><button type="button" onClick={() => { setStatus('all'); setCambridgeBook(0); setSavedOnly(false); setSort('catalog'); props.onSearchChange(''); resetSearch(); props.onResetFilters?.() }}><UiText text="Reset filters" /></button></div>}
  </section>
}

export default function TestLibraryCatalog(props: Props) {
  const library = useContext(TestLibraryContext)
  return library ? <PremiumCatalog key={props.section} {...props} search={library.search} resetSearch={() => library.onSearchChange('')} /> : <CompactIeltsCatalog {...props} />
}
