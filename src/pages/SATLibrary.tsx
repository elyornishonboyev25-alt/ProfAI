import { useBillingText } from '@/features/billing/copy'
import DraftActions from '@/components/tests/DraftActions'
import { getInProcessAttempts } from '@/utils/inProcessAttempts'
import { isDecemberPrediction, satCatalogTitle } from '@/features/sat/decemberPrediction'
import { getSATCatalogEntries } from '@/features/sat/catalogEntries'
import { useMemo, useState, useEffect, useRef } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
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

import CrystalHeader from '@/components/dashboard/crystal/CrystalHeader'
import LibraryPages from '@/components/catalog/LibraryPages'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  CircleCheck,
  AudioLines,
  Search,
  RotateCw,
  SlidersHorizontal,
  BarChart3,
} from 'lucide-react'
import '@/components/catalog/library.css'
import '@/components/sat/library.css'
const filters = [
  { id: 'all', label: 'All Papers' },
  { id: 'new', label: 'New Tests' },
  { id: 'free', label: 'Free Tests' },
  { id: 'active', label: 'In Progress' },
  { id: 'completed', label: 'Completed' },
] as const
type Status = (typeof filters)[number]['id']

export default function SATLibrary() {
  const { section = 'mocks' } = useParams()
  const t = useBillingText()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const preferredSection = isSATSection(params.get('section')) ? params.get('section') : null
  const access = useStudyAccessPrompt()
  const owner = useAuthStore((s) => s.user?.id)
  const accountRevision = useAccountDataRevision('catalog')
  const searchInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchInput.current?.focus()
      }
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<Status>('all')
  const [sort, setSort] = useState('newest')
  const [extra, setExtra] = useState(false)
  const [difficulty, setDifficulty] = useState('all')
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false)
  const [revision, setRevision] = useState(0)
  // Scoring saved papers and reading attempt storage belongs to account changes,
  // not every search keystroke, filter toggle or popover interaction.
  const rows = useMemo(() => {
    const history = loadSATAttemptHistory().filter((h) => h.attempt.status === 'submitted')
    const versions = getSATReviewTests()
    return Object.values(SAT_TEST_CATALOG).flatMap((current) => {
      // Catalog IDs embed the source release date. New means released within the last 30 days.
      const release = /\d{4}-\d{2}-\d{2}/.exec(current.id)?.[0]
      const publishedAt = release ? Date.parse(`${release}T00:00:00Z`) : 0
      const isNew = publishedAt > 0 && Date.now() >= publishedAt && Date.now() - publishedAt <= 30 * 86400000
      const bookmarked = accountStorage.getItem(`sat:bookmark:${current.mockId}`) === '1'
      return getSATCatalogEntries(current.mockId, history, versions).map((entry) => ({
        ...entry,
        publishedAt,
        isNew,
        bookmarked,
        free: isFreeStudyResource(
          entry.section ? `test:sat:${current.mockId}:${entry.section}` : `mock:sat:${current.mockId}`,
        ),
      }))
    })
  }, [owner, accountRevision, revision])
  const drafts = useMemo(() => getInProcessAttempts('SAT', owner ?? 'guest'), [owner, accountRevision])
  if (isSATSection(section)) return <Navigate to={`/sat/mocks?section=${section}`} replace />
  if (section !== 'mocks') return <Navigate to="/sat/mocks" replace />
  const matches = (row: (typeof rows)[number], filter: Status) =>
    filter === 'all' ||
    (filter === 'new'
      ? row.isNew
      : filter === 'free'
        ? row.free
        : filter === 'active'
          ? row.active
          : row.completed)
  const title = (row: (typeof rows)[number]) =>
    row.current.collection
      ? satCatalogTitle(row.current, row.section)
      : satCatalogTitle(row.current, row.section).replace(/\d+$/, (n) => n.padStart(2, '0'))
  const base = rows.filter(
    (r) =>
      `${title(r)} ${satCatalogTitle(r.current, r.section)} ${r.current.title}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (difficulty === 'all' || r.current.difficulty === difficulty) &&
      (!bookmarkedOnly || r.bookmarked),
  )
  const visible = base
    .filter((r) => matches(r, status))
    .sort((a, b) =>
      sort === 'title'
        ? a.test.mockId - b.test.mockId
        : sort === 'progress'
          ? Number(b.active) - Number(a.active) || a.test.mockId - b.test.mockId
          : b.publishedAt - a.publishedAt || a.test.mockId - b.test.mockId,
    )
  const ordered =
    params.get('collection') === 'december-prediction'
      ? [
          ...visible.filter((row) => isDecemberPrediction(row.current)),
          ...visible.filter((row) => !isDecemberPrediction(row.current)),
        ]
      : visible
  const open = (row: (typeof rows)[number]) => {
    if (!row.active && row.previous) {
      navigate(`/sat/results/${encodeURIComponent(row.previous.attemptId)}`, { state: { returnTo: '/sat/mocks' } })
      return
    }
    if (!access.open(row.section ? `test:sat:${row.test.mockId}:${row.section}` : `mock:sat:${row.test.mockId}`))
      return
    if (row.active)
      navigate(`/sat/mock/${row.test.mockId}/run${satRunSearch(row.test, row.section)}`, {
        state: { resumeIntent: true, returnTo: '/sat/mocks' },
      })
    else
      navigate(
        `/mock/sat/${row.test.mockId}${row.section || preferredSection ? `?section=${row.section ?? preferredSection}` : ''}`,
        { state: { from: '/sat/mocks' } },
      )
  }
  const renderCard = (row: (typeof rows)[number]) => {
    const { test, current, previous, active, report, paper } = row
    const resource = row.section ? `test:sat:${test.mockId}:${row.section}` : `mock:sat:${test.mockId}`
    const answered = Object.values(row.attempt?.answers ?? {}).filter((a) => a.trim()).length
    const draft = active && drafts.find((d) => d.satId === test.id)
    return (
      <article
        className="il-card"
        key={row.key}
        data-sat-mock={test.mockId}
        data-sat-collection={current.collection}
        data-sat-section={row.section ?? 'full'}
      >
        <div className="il-meta">
          <span>Digital SAT</span>
          <StudyAccessChip resource={resource} />
          <button
            aria-label={`Bookmark ${title(row)}`}
            aria-pressed={row.bookmarked}
            onClick={() => {
              accountStorage.setItem(`sat:bookmark:${test.mockId}`, row.bookmarked ? '0' : '1')
              setRevision((r) => r + 1)
            }}
          >
            <Bookmark size={18} fill={row.bookmarked ? 'currentColor' : 'none'} />
          </button>
        </div>
        <div className="il-name">
          <h3>{title(row)}</h3>
          <AudioLines aria-hidden="true" />
        </div>
        <p>
          {test.questionCount} <UiText text="questions" /> ·{' '}
          {row.section ? t('1 section', '1 bo‘lim', '1 раздел') : t('2 sections', '2 bo‘lim', '2 раздела')} ·{' '}
          {Math.round(test.totalDurationSeconds / 60)} min
        </p>
        {active && (
          <div className="il-meter" aria-hidden="true">
            {Array.from({ length: 32 }, (_, i) => (
              <i key={i} data-solid={i < Math.round((answered / test.questionCount) * 32)} />
            ))}
          </div>
        )}
        {!active && previous && report && paper && (
          <small>
            {previous.testId === current.id ? 'Estimated score' : 'Previous version score'} · {report.correct}/
            {paper.questionCount} correct
          </small>
        )}
        <div className="il-actions">
          {active ? (
            <b>
              {answered} / {test.questionCount} <UiText text="questions" />
            </b>
          ) : (
            previous && (
              <strong aria-label={`${row.score} / ${row.maximum}`}>
                <CircleCheck />
                {row.score}
              </strong>
            )
          )}
          {draft && <DraftActions attempt={draft} />}
          {previous && active && (
            <button
              aria-label={`Analyze ${title(row)}`}
              onClick={() =>
                navigate('/sat/results/' + encodeURIComponent(previous.attemptId), {
                  state: { returnTo: '/sat/mocks' },
                })
              }
            >
              <BarChart3 size={18} />
            </button>
          )}
          {previous && !active && row.section && (
            <button
              className="il-retake"
              aria-label={`Retake ${title(row)}`}
              onClick={() =>
                access.open(resource) &&
                navigate(`/mock/sat/${test.mockId}?section=${row.section}&mode=practice`, {
                  state: { from: '/sat/mocks' },
                })
              }
            >
              <RotateCw size={18} />
            </button>
          )}
          <button className={!active && previous ? 'il-outline' : 'il-primary'} onClick={() => open(row)}>
            <UiText text={active ? 'Resume' : previous ? 'Analyze' : 'Start test'} />
            {!active && previous ? <ArrowUpRight /> : <ArrowRight />}
          </button>
        </div>
      </article>
    )
  }
  return (
    <div className="il-shell sat-library">
      <div className="ivyCrystal">
        <CrystalHeader library />
      </div>
      <div className="il-body">
        <div className="il-title">
          <h1>
            {t('SAT test library', 'SAT testlari', 'Тесты SAT')}
            <i className="sat-sticker" />
          </h1>
          <label>
            <Search />
            <input
              ref={searchInput}
              aria-keyshortcuts="Control+k Meta+k"
              type="search"
              placeholder={t('Search tests', 'Testlarni qidirish', 'Поиск тестов')}
              aria-label={t('Search tests', 'Testlarni qidirish', 'Поиск тестов')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <Link to="/profile">
            <UiText text="My Results" />
            <ArrowUpRight size={18} />
          </Link>
        </div>
        <nav className="sat-links" aria-label="SAT">
          {['Full Mocks', 'Question Bank', 'Hard Questions'].map((name, i) => (
            <Link
              key={name}
              to={['/sat/mocks', '/sat/question-bank', '/sat/hard-questions'][i]}
              aria-current={i === 0 ? 'page' : undefined}
            >
              <i className="sat-sticker" />
              <UiText text={name} />
            </Link>
          ))}
        </nav>
        <section id="sat-test-panel" aria-label="Full Mocks">
          <div className="il-controls">
            <div className="il-status">
              {filters.map(({ id, label }) => (
                <button key={id} aria-pressed={status === id} onClick={() => setStatus(id)}>
                  <UiText text={label} />
                </button>
              ))}
            </div>
            <button
              className="il-tag"
              aria-label="Additional filters"
              aria-expanded={extra}
              data-filtered={bookmarkedOnly || difficulty !== 'all'}
              aria-controls="sat-extra-filters"
              onClick={() => setExtra(!extra)}
            >
              <SlidersHorizontal size={19} />
            </button>
            <select
              className="il-sort"
              aria-label="Sort tests"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="newest">{t('Sort by: Newest first', 'Avval yangilari', 'Сначала новые')}</option>
              <option value="title">{t('Test number', 'Test raqami', 'Номер теста')}</option>
              <option value="progress">In Progress</option>
            </select>
          </div>
          {extra && (
            <div id="sat-extra-filters">
              <select
                className="il-sort"
                aria-label="Difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
              >
                <option value="all">All difficulties</option>
                <option>Hard</option>
              </select>
              <label>
                <input
                  type="checkbox"
                  checked={bookmarkedOnly}
                  onChange={(e) => setBookmarkedOnly(e.target.checked)}
                />{' '}
                Bookmarked tests only
              </label>
            </div>
          )}
          <div id="december-predictions">
            <LibraryPages
              items={ordered}
              key={JSON.stringify([
                owner,
                query,
                status,
                sort,
                difficulty,
                bookmarkedOnly,
                params.get('collection'),
              ])}
            >
              {(shown) => <div className="il-grid">{shown.map(renderCard)}</div>}
            </LibraryPages>
          </div>
          {!ordered.length && (
            <div className="il-empty">
              No tests match these filters.
              <button
                className="il-outline"
                onClick={() => {
                  setStatus('all')
                  setQuery('')
                  setDifficulty('all')
                  setBookmarkedOnly(false)
                }}
              >
                Clear filters
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
