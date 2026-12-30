import { lazy, Suspense } from 'react'
const DraftActions = lazy(() => import('@/components/tests/DraftActions'))
import CatalogFilterMenu from './CatalogFilterMenu'
import LibraryPages from './LibraryPages'
import { useContext, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Bookmark, BookOpen, Headphones, Mic2, PenLine } from 'lucide-react'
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
import {
  calculateFullMockOverallBand,
  FULL_MOCK_PROGRESS_EVENT,
  getFullMockCatalog,
  getFullMockResults,
  formatMockDuration,
} from '@/utils/ieltsMockCatalog'
import { TestLibraryContext } from './TestLibraryContext'
import '@/styles/library-layout.css'
import '@/styles/full-mock-catalog.css'
import { CAMBRIDGE_BOOKS } from '@/utils/cambridgeIelts'

const icons = { listening: Headphones, reading: BookOpen, writing: PenLine, speaking: Mic2 }
type Status = 'all' | 'new' | 'completed' | 'free' | 'active'
const bookmarkKey = 'ielts-full-mock-bookmarks-v1'

export default function IELTSFullMockCatalog() {
  const { c } = useCopy()
  const text = useBillingText()
  const navigate = useNavigate()
  const location = useLocation()
  const library = useContext(TestLibraryContext)
  const owner = useAuthStore((state) => state.user?.id ?? 'guest')
  const access = useStudyAccessPrompt()
  useAccountDataRevision('catalog')
  const [version, refresh] = useState(0)
  const [status, setStatus] = useState<Status>('all')
  const [query, setQuery] = useState('')
  const [savedOnly, setSavedOnly] = useState(false)
  const [collection, setCollection] = useState<'all' | 'cambridge' | 'independent'>('all')
  const [sort, setSort] = useState('newest')
  const [book, setBook] = useState(0)
  useEffect(() => {
    const update = () => refresh((value) => value + 1)
    window.addEventListener(FULL_MOCK_PROGRESS_EVENT, update)
    return () => window.removeEventListener(FULL_MOCK_PROGRESS_EVENT, update)
  }, [])
  const mocks = useMemo(() => getFullMockCatalog(), [])
  const history = getReadingAnalysisHistory(owner)
  const unfinished = getIeltsInProcessAttempts(owner)
  const bookmarks: string[] = (() => {
    try {
      const saved: unknown = JSON.parse(accountStorageFor(owner).getItem(bookmarkKey) ?? '[]')
      return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []
    } catch {
      return []
    }
  })()
  const rows = mocks.map((mock) => {
    const results = getFullMockResults(mock.id, owner)
    const completed = Object.keys(results).length === 4
    const active =
      !completed && (Object.keys(results).length > 0 || unfinished.some((item) => item.mockId === mock.id))
    const practice = mock.sections
      .filter((section) => section.key === 'listening' || section.key === 'reading')
      .flatMap((section) => {
        const testId = section.launchPath?.split('/').pop()
        return testId
          ? (
              objectiveCatalogResult(history, testId, section.key === 'listening' ? 4 : 3).practiceResults ?? []
            ).map((result) => ({ ...result, skillLabel: section.title }))
          : []
      })
    return {
      mock,
      results,
      completed,
      active,
      practice,
      overall: calculateFullMockOverallBand(results),
      free: isFreeStudyResource(`mock:ielts:${mock.id}`),
    }
  })
  const matches = (row: (typeof rows)[number], filter: Status) =>
    filter === 'all' ||
    (filter === 'completed'
      ? row.completed || row.practice.length > 0
      : filter === 'active'
        ? row.active
        : filter === 'free'
          ? row.free
          : !row.completed && !row.active && !row.practice.length)
  const search = (library?.search ?? query).trim().toLowerCase()
  const sourceLabel = (mock: (typeof mocks)[number]) =>
    mock.cambridge
      ? `Cambridge IELTS ${mock.cambridge.book} · ${c('Test')} ${mock.cambridge.test}`
      : text('Independent Academic mock', 'Mustaqil Academic mock', 'Отдельный Academic mock')
  const matching = rows.filter(
    (row) =>
      (!search ||
        `${row.mock.title} ${sourceLabel(row.mock)} IELTS Listening Reading Writing Speaking`
          .toLowerCase()
          .includes(search)) &&
      (!savedOnly || bookmarks.includes(row.mock.id)) &&
      (collection === 'all' || (collection === 'cambridge' ? !!row.mock.cambridge : !row.mock.cambridge)) &&
      (!book || row.mock.cambridge?.book === book),
  )

  const visible = matching
    .filter((row) => matches(row, status))
    .sort((a, b) =>
      sort === 'newest'
        ? (b.mock.cambridge?.book ?? 0) - (a.mock.cambridge?.book ?? 0) ||
          (a.mock.cambridge && b.mock.cambridge
            ? a.mock.cambridge.test - b.mock.cambridge.test
            : b.mock.index - a.mock.index)
        : a.mock.index - b.mock.index,
    )
  const open = (id: string, review = false) => {
    if (review || access.open(`mock:ielts:${id}`))
      navigate(`/mock/ielts/${id}`, {
        state: { from: (location.state as { from?: string } | null)?.from ?? 'ielts' },
      })
  }
  const reset = () => {
    library?.onSearchChange('')
    setQuery('')
    setStatus('all')
    setCollection('all')
    setBook(0)
    setSavedOnly(false)
    setSort('newest')
  }
  const labels = {
    all: text('All tests', 'Barcha testlar', 'Все тесты'),
    new: text('Not started', 'Boshlanmagan', 'Не начаты'),
    completed: c('Completed'),
    free: c('Free'),
    active: c('In Progress'),
  }
  return (
    <section data-revision={version}>
      <div className="il-controls">
        <div className="il-status">
          {(['all', 'new', 'completed'] as const).map((id) => (
            <button key={id} aria-pressed={status === id} onClick={() => setStatus(id)}>
              {labels[id]}
            </button>
          ))}
        </div>
        <CatalogFilterMenu
          resultCount={visible.length}
          activeCount={
            Number(savedOnly) + Number(collection !== 'all') + Number(status === 'free' || status === 'active')
          }
          onReset={reset}
        >
          <div className="catalog-filter-options">
            <label>
              {c('Test status')}
              <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
                {Object.entries(labels).map(([k, v]) => (
                  <option value={k} key={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {text('Collection', 'To‘plam', 'Коллекция')}
              <select
                value={collection}
                onChange={(e) => {
                  setCollection(e.target.value as typeof collection)
                  setBook(0)
                }}
              >
                <option value="all">{text('All mocks', 'Barcha mocklar', 'Все mock')}</option>
                <option value="cambridge">Cambridge</option>
                <option value="independent">{text('Independent', 'Mustaqil', 'Отдельные')}</option>
              </select>
            </label>
            {collection === 'cambridge' && (
              <label>
                {c('Cambridge books')}
                <select value={book} onChange={(e) => setBook(Number(e.target.value))}>
                  <option value={0}>{c('All books')}</option>
                  {CAMBRIDGE_BOOKS.map(({ book: n }) => (
                    <option value={n} key={n}>
                      Cambridge {n}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="catalog-filter-checkbox">
              <input type="checkbox" checked={savedOnly} onChange={(e) => setSavedOnly(e.target.checked)} />
              {c('Bookmarked only')}
            </label>
          </div>
        </CatalogFilterMenu>
        <select
          className="il-sort"
          aria-label={c('Sort tests')}
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="newest">{text('Sort by: Newest first', 'Avval yangilari', 'Сначала новые')}</option>
          <option value="catalog">{c('Test number')}</option>
        </select>
      </div>
      <LibraryPages
        items={visible}
        key={JSON.stringify([owner, search, status, savedOnly, collection, book, sort])}
      >
        {(shown) => (
          <div className="il-grid" aria-live="polite">
            {shown.map(({ mock, results, completed: done, active, practice, overall }) => {
              const saved = bookmarks.includes(mock.id)
              const draft = unfinished.find((item) => item.mockId === mock.id)
              return (
                <article className="il-card il-mock" key={mock.id} data-mock-id={mock.id}>
                  <div className="il-meta">
                    <span>{sourceLabel(mock)}</span>
                    <StudyAccessChip resource={'mock:ielts:' + mock.id} />
                    <button
                      aria-label={c(saved ? 'Remove bookmark' : 'Bookmark test')}
                      aria-pressed={saved}
                      onClick={() => {
                        accountStorageFor(owner).setItem(
                          bookmarkKey,
                          JSON.stringify(
                            saved ? bookmarks.filter((id) => id !== mock.id) : [...bookmarks, mock.id],
                          ),
                        )
                        refresh((v) => v + 1)
                      }}
                    >
                      <Bookmark size={17} fill={saved ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <div className="il-name">
                    <h3>
                      {c('Full Mock')} {mock.index}
                    </h3>
                  </div>
                  <p>
                    {formatMockDuration(mock.totalMinutes)} · {mock.readyCount}/4 {c('sections')}
                  </p>
                  <div className="il-skills">
                    {mock.sections.map((section) => {
                      const Icon = icons[section.key]
                      const r = results[section.key]
                      return (
                        <span key={section.key}>
                          <Icon size={16} />
                          {c(section.title)}{' '}
                          <b>
                            {r?.assessmentStatus === 'pending'
                              ? c('Assessment pending')
                              : (r?.band.toFixed(1) ?? '—')}
                          </b>
                        </span>
                      )
                    })}
                  </div>
                  <div className="il-actions">
                    {done ? (
                      <strong>{overall?.toFixed(1) ?? c('Assessment pending')}</strong>
                    ) : active ? (
                      <b>{Object.keys(results).length}/4</b>
                    ) : practice.length > 0 ? (
                      <b>{c('Practice results')}</b>
                    ) : null}
                    {active && draft && (
                      <Suspense fallback={null}>
                        <DraftActions attempt={draft} />
                      </Suspense>
                    )}
                    <button className={done ? 'il-outline' : 'il-primary'} onClick={() => open(mock.id, done)}>
                      {done
                        ? c('Analyze')
                        : active
                          ? text('Resume', 'Davom etish', 'Продолжить')
                          : mock.fullyReady
                            ? text('Start test', 'Boshlash', 'Начать')
                            : text('View sections', 'Bo‘limlarni ko‘rish', 'Посмотреть разделы')}
                      {done ? <ArrowUpRight /> : <ArrowRight />}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </LibraryPages>
      {!visible.length && (
        <div className="il-empty" role="status">
          <UiText text="No mocks found for this filter." />
          <button className="il-outline" onClick={reset}>
            {c('Reset filters')}
          </button>
        </div>
      )}
    </section>
  )
}
