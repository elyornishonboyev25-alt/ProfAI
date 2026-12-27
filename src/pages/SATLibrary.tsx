import DraftActions from '@/components/tests/DraftActions'
import { getInProcessAttempts } from '@/utils/inProcessAttempts'
import ProgressiveCatalog from '@/components/catalog/ProgressiveCatalog'
import { isDecemberPrediction, satCatalogTitle } from '@/features/sat/decemberPrediction'
import { getSATCatalogEntries } from '@/features/sat/catalogEntries'
import '@/styles/full-mock-catalog.css'
import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, Bookmark, Check, CircleCheck, Clock3, BarChart3, Filter, Layers3, Play, RotateCw, SlidersHorizontal, Sparkles, Trophy, BookOpen } from 'lucide-react'
import SATSectionTabs from '@/components/sat/SATSectionTabs'
import { SATProgressRing } from '@/components/sat/SATStudio'
import SATCatalogHeader from '@/components/sat/SATCatalogHeader'
import { getSATReviewTests, isSATSection, SAT_TEST_CATALOG } from '@/features/sat/catalog'
import { satRunSearch } from '@/features/sat/sessionTest'
import { loadSATAttemptHistory } from '@/features/sat/attemptStorage'
import { isFreeStudyResource } from '@/features/billing/studyResources'
import StudyAccessChip from '@/features/billing/StudyAccessChip'
import { useStudyAccessPrompt } from '@/features/billing/useStudyAccessPrompt'
import { useAccountDataRevision } from '@/hooks/useAccountDataRevision'
import { useAuthStore } from '@/store/authStore'
import { accountStorage } from '@/utils/accountStorage'
import UiText from '@/components/common/UiText'

const filters = [{ id: 'all', label: 'All Papers', icon: Filter }, { id: 'new', label: 'New Tests', icon: Sparkles }, { id: 'free', label: 'Free Tests', icon: BookOpen }, { id: 'active', label: 'In Progress', icon: Clock3 }, { id: 'completed', label: 'Completed', icon: Trophy }] as const
type Status = typeof filters[number]['id']

export default function SATLibrary() {
  const { section = 'mocks' } = useParams()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const preferredSection = isSATSection(params.get('section')) ? params.get('section') : null
  const access = useStudyAccessPrompt()
  const owner = useAuthStore(s => s.user?.id)
  const accountRevision = useAccountDataRevision('catalog')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<Status>('all')
  const [sort, setSort] = useState('title')
  const [extra, setExtra] = useState(false)
  const [difficulty, setDifficulty] = useState('all')
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false)
  const [revision, setRevision] = useState(0)
  // Scoring saved papers and reading attempt storage belongs to account changes,
  // not every search keystroke, filter toggle or popover interaction.
  const rows = useMemo(() => {
    const history = loadSATAttemptHistory().filter(h => h.attempt.status === 'submitted')
    const versions = getSATReviewTests()
    return Object.values(SAT_TEST_CATALOG).flatMap(current => {
      // Catalog IDs embed the source release date. New means released within the last 30 days.
      const release = /\d{4}-\d{2}-\d{2}/.exec(current.id)?.[0]
      const publishedAt = release ? Date.parse(`${release}T00:00:00Z`) : 0
      const isNew = publishedAt > 0 && Date.now() >= publishedAt && Date.now() - publishedAt <= 30 * 86400000
      const bookmarked = accountStorage.getItem(`sat:bookmark:${current.mockId}`) === '1'
      return getSATCatalogEntries(current.mockId, history, versions).map(entry => ({ ...entry, publishedAt, isNew, bookmarked, free: isFreeStudyResource(entry.section ? `test:sat:${current.mockId}:${entry.section}` : `mock:sat:${current.mockId}`) }))
    })
  }, [owner, accountRevision, revision])
  const drafts = useMemo(() => getInProcessAttempts('SAT', owner ?? 'guest'), [owner, accountRevision])
  if (isSATSection(section)) return <Navigate to={`/sat/mocks?section=${section}`} replace />
  if (section !== 'mocks') return <Navigate to="/sat/mocks" replace />
  const matches = (row: typeof rows[number], filter: Status) => filter === 'all' || (filter === 'new' ? row.isNew : filter === 'free' ? row.free : filter === 'active' ? row.active : row.completed)
  const title = (row: typeof rows[number]) => satCatalogTitle(row.current, row.section)
  const base = rows.filter(r => `${title(r)} ${r.current.title}`.toLowerCase().includes(query.toLowerCase()) && (difficulty === 'all' || r.current.difficulty === difficulty) && (!bookmarkedOnly || r.bookmarked))
  const visible = base.filter(r => matches(r, status)).sort((a,b) => sort === 'title' ? a.test.mockId - b.test.mockId : sort === 'progress' ? Number(b.active) - Number(a.active) || a.test.mockId - b.test.mockId : b.publishedAt - a.publishedAt || a.test.mockId - b.test.mockId)
  const ordered = [...visible.filter(row => isDecemberPrediction(row.current)), ...visible.filter(row => !isDecemberPrediction(row.current))]
  const completed = rows.filter(r => r.completed).length
  const open = (row: typeof rows[number]) => {
    if (!row.active && row.previous) { navigate(`/sat/results/${encodeURIComponent(row.previous.attemptId)}`, { state: { returnTo: '/sat/mocks' } }); return }
    if (!access.open(row.section ? `test:sat:${row.test.mockId}:${row.section}` : `mock:sat:${row.test.mockId}`)) return
    if (row.active) navigate(`/sat/mock/${row.test.mockId}/run${satRunSearch(row.test, row.section)}`, { state: { resumeIntent: true, returnTo: '/sat/mocks' } })
    else navigate(`/mock/sat/${row.test.mockId}${row.section || preferredSection ? `?section=${row.section ?? preferredSection}` : ''}`, { state: { from: '/sat/mocks' } })
  }
  const renderCard = (row: typeof rows[number]) => {
        const { test, current, active, completed, previous, paper, report } = row
        const Icon = row.section === 'reading-writing' ? BookOpen : Layers3
        const action = active ? 'Continue' : completed ? 'Review' : 'Open'
        return <article className="ss-test-card ss-glass ss-compact-card" key={row.key} data-sat-mock={test.mockId} data-sat-collection={current.collection} data-sat-section={row.section ?? 'full'}>
          <div className="ss-mountain" aria-hidden="true" style={{ backgroundImage: `url(/assets/sat-studio/mountains/mountain-${String((test.mockId - 1) % 48 + 1).padStart(2, '0')}.webp)` }} />
          <div className="ss-card-top"><span className={`ss-badge ${active ? 'is-active' : completed ? 'is-completed' : row.free ? 'is-free' : access.allowed(row.section ? `test:sat:${test.mockId}:${row.section}` : `mock:sat:${test.mockId}`) ? 'is-included' : 'is-locked'}`}>{active ? <Play size={15} /> : completed ? <Check size={16} /> : <span className="ss-dot" />}{active ? 'In Progress' : completed ? 'Completed' : row.free ? 'Free' : access.allowed(row.section ? `test:sat:${test.mockId}:${row.section}` : `mock:sat:${test.mockId}`) ? 'Included' : 'IvyGoo Premium'}</span><button className="ss-bookmark" aria-label={`Bookmark ${title(row)}`} aria-pressed={row.bookmarked} onClick={() => { accountStorage.setItem(`sat:bookmark:${test.mockId}`, row.bookmarked ? '0' : '1'); setRevision(r => r + 1) }}><Bookmark fill={row.bookmarked ? 'currentColor' : 'none'} size={21} /></button></div>
          <div className="ss-card-body"><h3><Icon size={24} /><span>{current.collection ? title(row) : <><UiText text={row.section === 'math' ? 'Math' : row.section ? 'Reading & Writing' : 'Full Mock'} /> {test.mockId}</>}</span></h3><div className="ss-card-access"><StudyAccessChip resource={row.section ? `test:sat:${test.mockId}:${row.section}` : `mock:sat:${test.mockId}`} /><i /><span><UiText text={current.difficulty} /></span>{completed && !active && <><i /><span><Check size={16} />Completed</span></>}</div><div className="ss-card-metadata"><span><Clock3 size={18} />{Math.floor(test.totalDurationSeconds / 3600)}h {Math.round(test.totalDurationSeconds / 60) % 60}m</span><span><Layers3 size={18} />{test.questionCount} questions</span></div>
            <div className="ss-card-performance">{report && paper && !active ? <div className="ss-score"><span><UiText text={previous?.testId === current.id ? 'Estimated score' : 'Previous version score'} /></span><strong>{row.score}<small>/{row.maximum}</small></strong><span>{report.correct}/{paper.questionCount} correct</span></div> : active ? <p className="ss-no-result">{Object.values(row.attempt?.answers ?? {}).filter(answer => answer.trim()).length}/{test.questionCount} <UiText text="Saved progress" /></p> : <p className="ss-no-result"><UiText text="No completed attempt yet." /></p>}</div>
            <div className="ss-card-actions"><button className={`ss-action ${action === 'Open' ? 'ss-glass' : 'ss-dark'}`} onClick={() => open(row)}>{action === 'Review' ? <RotateCw size={24} /> : <Play size={24} />}<UiText text={action} /><ArrowRight size={23} /></button>{row.section && previous ? <button type="button" className="ss-icon" aria-label={`Retake ${title(row)}`} title="Retake" onClick={() => access.open(row.section ? `test:sat:${test.mockId}:${row.section}` : `mock:sat:${test.mockId}`) && navigate(`/mock/sat/${test.mockId}?section=${row.section}&mode=practice`, { state: { from: '/sat/mocks' } })}><RotateCw size={22} /></button> : <button type="button" className="ss-icon" aria-label={`Analyze ${title(row)}`} title={previous ? 'Analyze' : 'Complete this test to view analysis'} disabled={!previous} onClick={() => previous && navigate(`/sat/results/${encodeURIComponent(previous.attemptId)}`, { state: { returnTo: '/sat/mocks' } })}><BarChart3 size={23} /></button>}{active && drafts.find(draft => draft.satId === test.id) && <DraftActions attempt={drafts.find(draft => draft.satId === test.id)!} />}</div>
          </div>
        </article>

  }
  return <main className="ss-page ss-library" data-revision={revision}>
    <SATCatalogHeader query={query} onQueryChange={setQuery} /><SATSectionTabs section="mocks" embedded />
    <section className="ss-catalog ss-glass" id="sat-test-panel" role="tabpanel" aria-labelledby="sat-tab-mocks">
      <div className="ss-catalog-heading"><div className="ss-catalog-copy"><span className="ss-heading-icon ss-glass"><Layers3 size={38} /></span><div><h2>Full Mock Exams</h2><p>Full practice for Reading &amp; Writing and Math together.</p></div></div>
        <div className="ss-statistics ss-glass"><Layers3 /><span><strong>{rows.length}</strong>Available</span><i /><CircleCheck /><span><strong>{completed}</strong>Completed</span><SATProgressRing total={rows.length} completed={completed} /></div>
      </div>
      <div className="ss-controls"><div className="ss-status ss-glass" aria-label="Test status">{filters.map(({ id, label, icon: Icon }) => <button type="button" key={id} className={status === id ? 'ss-dark' : ''} aria-pressed={status === id} onClick={() => setStatus(id)} title={id === 'new' ? 'Published in the last 30 days, using the catalog release date' : undefined}><Icon size={20} /><span>{label}</span><b>{base.filter(r => matches(r, id)).length}</b></button>)}</div>
        <button className="ss-icon ss-filter" aria-label="Additional filters" aria-expanded={extra} aria-controls="sat-extra-filters" onClick={() => setExtra(!extra)}><SlidersHorizontal size={23} /></button>
      </div>
      {extra && <div id="sat-extra-filters" className="ss-extra ss-glass"><label>Sort tests <select aria-label="Sort tests" value={sort} onChange={e => setSort(e.target.value)}><option value="newest">Newest</option><option value="title">Test number</option><option value="progress">In Progress</option></select></label><label>Difficulty <select aria-label="Difficulty" value={difficulty} onChange={e => setDifficulty(e.target.value)}><option value="all">All difficulties</option><option>Hard</option></select></label><label><input type="checkbox" checked={bookmarkedOnly} onChange={e => setBookmarkedOnly(e.target.checked)} /> Bookmarked tests only</label></div>}
      <ProgressiveCatalog items={ordered} resetKey={JSON.stringify([owner, query, status, sort, difficulty, bookmarkedOnly, ordered.map(row => row.key)])}>{shown => <>
      {shown.some(row => isDecemberPrediction(row.current)) && <section id="december-predictions" aria-label="December predictions" className="ss-glass mb-6 rounded-3xl p-4 sm:p-6">
        <div className="ss-catalog-heading"><div className="ss-catalog-copy"><span className="ss-heading-icon ss-dark"><Sparkles size={30} /></span><div><h2>December Predictions</h2><p>Three demanding SAT practice mocks with worked explanations.</p></div></div></div>
        <div className="ss-test-grid">{shown.filter(row => isDecemberPrediction(row.current)).map(renderCard)}</div>
      </section>}
      <div className="ss-test-grid">{shown.filter(row => !isDecemberPrediction(row.current)).map(renderCard)}</div>
      </>}</ProgressiveCatalog>{!visible.length && <div className="ss-empty">No tests match these filters.<button onClick={() => { setStatus('all'); setQuery(''); setDifficulty('all'); setBookmarkedOnly(false) }}>Clear filters</button></div>}
    </section>
  </main>
}
