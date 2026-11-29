import { getSATCatalogSectionResults } from '@/features/sat/catalogResults'
import SATSectionPracticeResults from '@/components/catalog/SATSectionPracticeResults'
import '@/styles/full-mock-catalog.css'
import { useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, Bookmark, Check, CircleCheck, Clock3, Ellipsis, Filter, Layers3, MessageSquareText, Play, RotateCw, SlidersHorizontal, Sparkles, Trophy, BookOpen } from 'lucide-react'
import SATSectionTabs from '@/components/sat/SATSectionTabs'
import { SATProgressRing } from '@/components/sat/SATStudio'
import SATCatalogHeader from '@/components/sat/SATCatalogHeader'
import { getSATReviewTests, getSATSectionTest, isSATSection, resolveSATTest, SAT_TEST_CATALOG } from '@/features/sat/catalog'
import { getSATSessionTest, satRunSearch } from '@/features/sat/sessionTest'
import { loadSATAttempt, loadSATAttemptHistory } from '@/features/sat/attemptStorage'
import { scoreSATModules } from '@/features/sat/practiceTest4'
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
  useAuthStore(s => s.user?.id)
  useAccountDataRevision()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<Status>('all')
  const [sort, setSort] = useState('newest')
  const [extra, setExtra] = useState(false)
  const [difficulty, setDifficulty] = useState('all')
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false)
  const [revision, setRevision] = useState(0)
  const [menu, setMenu] = useState<string | null>(null)
  if (isSATSection(section)) return <Navigate to={`/sat/mocks?section=${section}`} replace />
  if (section !== 'mocks') return <Navigate to="/sat/mocks" replace />
  const history = loadSATAttemptHistory().filter(h => h.attempt.status === 'submitted')
  const versions = getSATReviewTests()
  const rows = Object.values(SAT_TEST_CATALOG).map(current => {
    const test = getSATSessionTest(current.mockId)
    const attempt = loadSATAttempt(test.id)
    const result = attempt?.status === 'submitted' ? attempt : history.find(h => h.attempt.testId === current.id)?.attempt
    const previous = result ?? history.find(h => versions.some(v => v.id === h.attempt.testId && v.mockId === current.mockId && v.modules.length === 4))?.attempt
    const paper = previous ? versions.find(v => v.id === previous.testId) : undefined
    const report = paper && previous ? scoreSATModules(resolveSATTest(paper, previous).modules, previous.answers) : undefined
    // Catalog IDs embed the source release date. New means released within the last 30 days.
    const release = /\d{4}-\d{2}-\d{2}/.exec(current.id)?.[0]
    const publishedAt = release ? Date.parse(`${release}T00:00:00Z`) : 0
    const isNew = publishedAt > 0 && Date.now() >= publishedAt && Date.now() - publishedAt <= 30 * 86400000
    const bookmarked = accountStorage.getItem(`sat:bookmark:${current.mockId}`) === '1'
    return { sections: getSATCatalogSectionResults(current.mockId, history, versions), test, current, attempt, previous, paper, report, publishedAt, isNew, bookmarked, free: isFreeStudyResource(`mock:sat:${current.mockId}`), active: attempt?.status === 'active', completed: Boolean(previous) }
  })
  const matches = (row: typeof rows[number], filter: Status) => filter === 'all' || (filter === 'new' ? row.isNew : filter === 'free' ? row.free : filter === 'active' ? row.active : row.completed || row.sections.length > 0)
  const base = rows.filter(r => `${r.current.badge} Full Mock ${r.current.mockId} ${r.current.title}`.toLowerCase().includes(query.toLowerCase()) && (difficulty === 'all' || r.current.difficulty === difficulty) && (!bookmarkedOnly || r.bookmarked))
  const visible = base.filter(r => matches(r, status)).sort((a,b) => sort === 'title' ? a.test.mockId - b.test.mockId : sort === 'progress' ? Number(b.active) - Number(a.active) || a.test.mockId - b.test.mockId : b.publishedAt - a.publishedAt || a.test.mockId - b.test.mockId)
  const completed = rows.filter(r => r.completed).length
  const open = (row: typeof rows[number]) => {
    if (!row.active && row.previous) { navigate(`/sat/results/${encodeURIComponent(row.previous.attemptId)}`, { state: { returnTo: '/sat/mocks' } }); return }
    if (!access.open(`mock:sat:${row.test.mockId}`)) return
    if (row.active) navigate(`/sat/mock/${row.test.mockId}/run${satRunSearch(row.test)}`, { state: { resumeIntent: true, returnTo: '/sat/mocks' } })
    else navigate(`/mock/sat/${row.test.mockId}${preferredSection ? `?section=${preferredSection}` : ''}`, { state: { from: '/sat/mocks' } })
  }
  return <main className="ss-page ss-library" data-revision={revision}>
    <SATCatalogHeader query={query} onQueryChange={setQuery} /><SATSectionTabs section="mocks" embedded />
    <section className="ss-catalog ss-glass" id="sat-test-panel" role="tabpanel" aria-labelledby="sat-tab-mocks">
      <div className="ss-catalog-heading"><div className="ss-catalog-copy"><span className="ss-heading-icon ss-glass"><Layers3 size={38} /></span><div><h2>Full Mock Exams</h2><p>Complete adaptive practice for Reading &amp; Writing and Math together.</p></div></div>
        <div className="ss-statistics ss-glass"><Layers3 /><span><strong>{rows.length}</strong>Available</span><i /><CircleCheck /><span><strong>{completed}</strong>Completed</span><SATProgressRing total={rows.length} completed={completed} /></div>
      </div>
      <div className="ss-controls"><div className="ss-status ss-glass" aria-label="Test status">{filters.map(({ id, label, icon: Icon }) => <button type="button" key={id} className={status === id ? 'ss-dark' : ''} aria-pressed={status === id} onClick={() => setStatus(id)} title={id === 'new' ? 'Published in the last 30 days, using the catalog release date' : undefined}><Icon size={20} /><span>{label}</span><b>{base.filter(r => matches(r, id)).length}</b></button>)}</div>
        <button className="ss-icon ss-filter" aria-label="Additional filters" aria-expanded={extra} aria-controls="sat-extra-filters" onClick={() => setExtra(!extra)}><SlidersHorizontal size={23} /></button>
      </div>
      {extra && <div id="sat-extra-filters" className="ss-extra ss-glass"><label>Sort tests <select aria-label="Sort tests" value={sort} onChange={e => setSort(e.target.value)}><option value="newest">Newest</option><option value="title">Test number</option><option value="progress">In Progress</option></select></label><label>Difficulty <select aria-label="Difficulty" value={difficulty} onChange={e => setDifficulty(e.target.value)}><option value="all">All difficulties</option><option>Easy</option><option>Medium</option><option>Hard</option></select></label><label><input type="checkbox" checked={bookmarkedOnly} onChange={e => setBookmarkedOnly(e.target.checked)} /> Bookmarked tests only</label></div>}
      <div className="ss-test-grid">{visible.map((row) => {
        const { test, attempt, active, completed, previous, paper, report } = row
        const answered = Object.values(attempt?.answers ?? {}).filter(a => a.trim()).length
        const currentPaper = getSATSectionTest(test.mockId)
        const action = active ? 'Continue' : completed ? 'Review' : 'Open'
        return <article className="ss-test-card ss-glass" key={test.id}>
          <div className="ss-mountain" aria-hidden="true" style={{ backgroundImage: `url(/assets/sat-studio/mountains/mountain-${String((test.mockId - 1) % 48 + 1).padStart(2, '0')}.webp)` }} />
          <div className="ss-card-top"><span className={`ss-badge ${active ? 'is-active' : completed ? 'is-completed' : row.sections.length ? 'is-active' : row.free ? 'is-free' : access.allowed(`mock:sat:${test.mockId}`) ? 'is-included' : 'is-locked'}`}>{active ? <Play size={15} /> : completed ? <Check size={16} /> : <span className="ss-dot" />}{active ? 'In Progress' : completed ? 'Completed' : row.sections.length ? <UiText text="Section practice" /> : row.free ? 'Free' : access.allowed(`mock:sat:${test.mockId}`) ? 'Included' : 'IvyGoo Pro'}</span><button className="ss-bookmark" aria-label={`Bookmark Full Mock ${test.mockId}`} aria-pressed={row.bookmarked} onClick={() => { accountStorage.setItem(`sat:bookmark:${test.mockId}`, row.bookmarked ? '0' : '1'); setRevision(r => r + 1) }}><Bookmark fill={row.bookmarked ? 'currentColor' : 'none'} size={21} /></button></div>
          <div className="ss-card-body"><h3><Layers3 size={27} />Full Mock {test.mockId}</h3><div className="ss-card-access"><StudyAccessChip resource={`mock:sat:${test.mockId}`} /><i /><span>{test.difficulty}</span>{completed && <><i /><span><Check size={16} />Completed</span></>}</div><p className="ss-card-description">{currentPaper.badge}</p><div className="ss-card-metadata"><span><Clock3 size={18} />{Math.floor(test.totalDurationSeconds / 3600)}h {Math.round(test.totalDurationSeconds / 60) % 60}m</span><span><Layers3 size={18} />{test.questionCount} questions</span></div>
            <div className="ss-section-breakdown"><span><BookOpen size={16} /><UiText text="Reading & Writing" /></span><span><Layers3 size={16} /><UiText text="Math" /></span></div><div className="ss-card-performance">{report && paper ? <div className="ss-score"><span>{previous?.testId === currentPaper.id ? 'Estimated score' : 'Previous version score'}</span><strong>{report.midpoint}<small>/1600</small></strong><span>{report.correct}/{paper.questionCount} correct</span></div> : <p className="ss-no-result"><UiText text={row.sections.length ? 'No full mock result yet.' : 'No completed attempt yet.'} /></p>}
            <SATSectionPracticeResults results={row.sections} />
            {active && <div className="ss-progress"><span>Saved progress <b>{answered}/{test.questionCount}</b></span><progress max={test.questionCount} value={answered} /></div>}</div>
            <div className="ss-card-actions"><button className={`ss-action ${action === 'Open' ? 'ss-glass' : 'ss-dark'}`} onClick={() => open(row)}>{action === 'Review' ? <RotateCw size={24} /> : <Play size={24} />}<UiText text={action} /><ArrowRight size={23} /></button><div className="ss-card-more"><button className="ss-icon" aria-label={`More actions for Full Mock ${test.mockId}`} aria-expanded={menu === test.id} onClick={() => setMenu(menu === test.id ? null : test.id)}><Ellipsis /></button>{menu === test.id && <div className="ss-card-menu ss-glass"><button onClick={() => navigate(`/mock/sat/${test.mockId}?view=discussion`)}><MessageSquareText size={17} />Discussion</button>{previous && <button onClick={() => navigate(`/sat/results/${encodeURIComponent(previous.attemptId)}`, { state: { returnTo: '/sat/mocks' } })}>Review previous attempt</button>}<button onClick={() => navigate(`/mock/sat/${test.mockId}`)}><UiText text={completed ? 'Retake test' : 'Configure test'} /></button></div>}</div></div>
          </div>
        </article>
      })}</div>{!visible.length && <div className="ss-empty">No tests match these filters.<button onClick={() => { setStatus('all'); setQuery(''); setDifficulty('all'); setBookmarkedOnly(false) }}>Clear filters</button></div>}
    </section>
  </main>
}
