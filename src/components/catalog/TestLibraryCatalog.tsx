import { lazy, Suspense } from 'react'
const DraftActions = lazy(() => import('@/components/tests/DraftActions'))
import LibraryPages from './LibraryPages'
import { useBillingText } from '@/features/billing/copy'
import CambridgeBookFilter from './CambridgeBookFilter'
import CatalogFilterMenu from './CatalogFilterMenu'
import { prepareIeltsRetake } from '@/utils/ieltsRetake'
import CatalogPracticeResults from './CatalogPracticeResults'
import '@/styles/full-mock-catalog.css'
import { useContext, useMemo, useState, type ComponentProps } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  BookOpenText,
  Bookmark,
  CheckCircle2,
  Mic2,
  PenLine,
  RotateCcw,
} from 'lucide-react'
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
import '@/styles/test-library-responsive.css'
import '@/styles/library-layout.css'

function normalizeSearch(value: string) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').replace(/[’‘'ʻ]/g, '')
    .replace(/[^\p{L}0-9]+/gu, ' ').trim()
}

type Props = ComponentProps<typeof CompactIeltsCatalog>
const icons = { listening: AudioLines, reading: BookOpenText, writing: PenLine, speaking: Mic2 }
type Status = 'all' | 'new' | 'completed' |  'free' | 'active'
const bookmarkKey = 'ielts-library-bookmarks-v1'

function readBookmarks(owner: string): string[] {
  try {
    const value: unknown = JSON.parse(accountStorageFor(owner).getItem(bookmarkKey) ?? '[]')
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

function PremiumCatalog({ search, resetSearch, ...props }: Props & { search: string; resetSearch: () => void }) {
  const { section, rows, onLaunch, headerExtra } = props
  const { c: uiCopy } = useCopy()
  const navigate = useNavigate()
  const location = useLocation()
  const access = useStudyAccessPrompt()
  const owner = useAuthStore((state) => state.user?.id ?? 'guest')
  const revision = useAccountDataRevision('catalog')
  const [bookmarkRevision, setBookmarkRevision] = useState(0)
  const bookmarks = useMemo(() => readBookmarks(owner), [owner, revision, bookmarkRevision])
  const savedAttempts = useMemo(() => getIeltsInProcessAttempts(owner), [owner, revision])
  const [sort, setSort] = useState('newest')
  const [status, setStatus] = useState<Status>('all')
  const [origin, setOrigin] = useState<'all' | 'cambridge' | 'real'>('all')
  const [cambridgeBook, setCambridgeBook] = useState(0)
  const [savedOnly, setSavedOnly] = useState(false)
  const Icon = icons[section]
  const text = useBillingText()
  const detailLabel = (value: string) => {
    const count = value.split(' ')[0]
    if (/^\d+ questions$/.test(value)) return text(value, count + ' ta savol', count + ' вопросов')
    if (/^\d+\+ words$/.test(value)) return text(value, count + ' ta so‘z', count + ' слов')
    switch (value) {
      case '3 passages': return text(value, '3 ta matn', '3 текста')
      case '3 parts': return text(value, '3 ta qism', '3 части')
      case '4 parts': return text(value, '4 ta qism', '4 части')
      case '2 tasks': return text(value, '2 ta topshiriq', '2 задания')
      default: return uiCopy(value)
    }
  }
  const labels = {
    all: text('All tests', 'Barcha testlar', 'Все тесты'),
    new: text('Not started', 'Boshlanmagan', 'Не начаты'),
    completed: uiCopy('Completed'),
    active: uiCopy('In Progress'),
    free: uiCopy('Free'),

  }
  const title = (row: CompactIeltsTestRow) =>
    row.cambridge && props.activeFilter === 'full'
      ? section[0].toUpperCase() + section.slice(1) + ' Test ' + row.cambridge.test
      : row.title.replace(' Full Test ', ' Test ')
  const source = (row: CompactIeltsTestRow) =>
    row.cambridge ? 'Cambridge ' + row.cambridge.book : row.id.startsWith('keeb-') ? 'Test ' + row.id.split('-').pop() : uiCopy(row.badge)
  const query = normalizeSearch(`${search} ${props.searchTerm}`)
  const words = query.split(' ')
  const matches = (value: string) => {
    const haystack = normalizeSearch(value)
    return words.every(word => /^\d+$/.test(word) ? haystack.split(' ').includes(word) : haystack.includes(word))
  }
  const resumeFor = (row: CompactIeltsTestRow) =>
    savedAttempts.find(
      (attempt) =>
        !attempt.mockId && attempt.pathname.endsWith(`/${row.id}`) && attempt.detail.toLowerCase() === section,
    )
  const matchesStatus = (row: CompactIeltsTestRow, filter: Status) => {
    if (filter === 'new')
      return (
        row.available &&
        !resumeFor(row) &&
        !row.completed &&
        !row.partial &&
        !row.practiceResults?.length &&
        !row.assessmentPending &&
        !row.progressLabel
      )

    if (filter === 'completed') return Boolean(row.completed || row.practiceResults?.length)
    if (filter === 'active') return Boolean(resumeFor(row))
    if (filter === 'free') return row.available && isFreeStudyResource(`test:${section}:${row.id}`)
    return true
  }
  const matchingRows = rows.filter(
    (row) =>
      (!query || matches([
        source(row), title(row), row.title, row.subtitle, row.badge, section, row.keywords,
        ...row.practice?.map(item => `${section === 'writing' ? 'Task' : 'Part'} ${item.part} ${item.label}`) ?? [],
      ].join(' '))) &&
      (!savedOnly || bookmarks.includes(`${section}:${row.id}`)),
  )
  const visible = matchingRows
    .filter(
      (row) =>
        matchesStatus(row, status) &&
        (origin === 'all' || (origin === 'cambridge') === Boolean(row.cambridge || /^Cambridge IELTS/.test(row.subtitle))) &&
        (!cambridgeBook || row.cambridge?.book === cambridgeBook),
    )
    .sort((a, b) =>
      sort === 'newest'
        ? b.number - a.number
        : sort === 'title'
          ? a.title.localeCompare(b.title, undefined, { numeric: true })
          : a.number - b.number,
    )
  const toggleBookmark = (id: string) => {
    const current = readBookmarks(owner)
    accountStorageFor(owner).setItem(
      bookmarkKey,
      JSON.stringify(current.includes(id) ? current.filter((value) => value !== id) : [...current, id]),
    )
    setBookmarkRevision((value) => value + 1)
  }
  const launch = (row: CompactIeltsTestRow, part?: number) => {
    if (!access.open(`test:${section}:${row.id}`)) return
    const saved = resumeFor(row)
    if (saved) {
      navigate(
        { pathname: saved.pathname, search: saved.search },
        {
          state: {
            ...((saved.state as object) ?? {}),
            resumeIntent: true,
            returnTo: `${location.pathname}${location.search}${location.hash}`,
          },
        },
      )
    } else {
      prepareIeltsRetake(section, row.id, owner)
      onLaunch(row, part)
    }
  }

  const reset = () => {
    setStatus('all')
    setOrigin('all')
    setCambridgeBook(0)
    setSavedOnly(false)
    setSort('newest')
    props.onSearchChange('')
    resetSearch()
    props.onResetFilters?.()
  }
  const mainStatuses: Status[] = ['all', 'new', 'completed']
  const advanced = !mainStatuses.includes(status)
  return (
    <section>
      <div className="il-controls">
        <div className="il-status">
          {mainStatuses.map((id) => (
            <button key={id} aria-pressed={status === id} onClick={() => setStatus(id)}>
              {labels[id]}
            </button>
          ))}
        </div>
        <div className="il-status il-origin">
          {(['all', 'cambridge', 'real'] as const).map(key =>
            <button key={key} aria-pressed={origin === key} onClick={() => { setOrigin(key); setCambridgeBook(0) }}>
              {key === 'all' ? text('All sources', 'Barcha manbalar', 'Все источники') : key === 'cambridge' ? 'Cambridge' : 'Real exam'}
            </button>)}
        </div>
        {headerExtra}
        <CatalogFilterMenu
          activeCount={
            Number(savedOnly) +
            Number(advanced) +
            (props.contentFilterCount ?? Number(props.activeFilter !== 'full'))
          }
          resultCount={visible.length}
          onReset={reset}
        >
          {props.contentFilters}
          <div className="catalog-filter-options">
            {props.filters && props.onFilterChange && (
              <label>
                {uiCopy('Practice content')}
                <select value={props.activeFilter} onChange={(e) => props.onFilterChange?.(e.target.value)}>
                  {props.filters.map((f) => (
                    <option key={f.value} value={f.value}>
                      {uiCopy(f.label)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {uiCopy('Test status')}
              <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
                {Object.entries(labels).map(([k, v]) => (
                  <option value={k} key={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="catalog-filter-checkbox">
              <input type="checkbox" checked={savedOnly} onChange={(e) => setSavedOnly(e.target.checked)} />
              {uiCopy('Bookmarked only')}
            </label>
          </div>
        </CatalogFilterMenu>
        <select
          className="il-sort"
          aria-label={uiCopy('Sort tests')}
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="newest">{text('Sort by: Newest first', 'Avval yangilari', 'Сначала новые')}</option>
          <option value="catalog">{uiCopy('Test number')}</option>
          <option value="title">{uiCopy('Title')}</option>
        </select>
      </div>
      {advanced && (
        <button className="il-tag" onClick={() => setStatus('all')}>
          {labels[status]} ×
        </button>
      )}
      {origin === 'cambridge' && (
        <CambridgeBookFilter rows={matchingRows} selectedBook={cambridgeBook} onSelect={setCambridgeBook} />
      )}
      <LibraryPages size={15}
        items={visible}
        key={JSON.stringify([
          owner,
          section,
          query,
          status,
          cambridgeBook,
          sort,
          savedOnly,
          props.activeFilter,
          visible.map((r) => r.id),
        ])}
      >
        {(shown) => (
          <div className="il-grid" aria-live="polite">
            {shown.map((row) => {
              const resume = resumeFor(row)
              const saved = bookmarks.includes(section + ':' + row.id)
              const score = row.result?.maximum === 9 ? row.result.score : row.band
              const analyze = Boolean(
                row.completed || row.partial || row.progressLabel || row.practiceResults?.length,
              )
              const details = row.detail?.split(' · ')
              const description = (section === 'listening' || section === 'reading' ? details?.reverse() : details)
                ?.map(detailLabel)
                .join(' · ')
              return (
                <article className="il-card" key={row.id}>
                  <div className="il-meta">
                    <span>{source(row)}</span>
                    {row.isNew && <span className="il-new">NEW</span>}
                    <StudyAccessChip resource={'test:' + section + ':' + row.id} />
                    <button
                      aria-label={uiCopy(saved ? 'Remove bookmark' : 'Bookmark test')}
                      aria-pressed={saved}
                      onClick={() => toggleBookmark(section + ':' + row.id)}
                    >
                      <Bookmark size={17} fill={saved ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <div className="il-name">
                    <h3>{title(row)}</h3>
                    <Icon aria-hidden />
                  </div>
                  <p>
                    {description || row.subtitle}
                    {row.durationMinutes ? ' · ' + row.durationMinutes + ' ' + uiCopy('min') : ''}
                  </p>
                  {section === 'writing' && description && !/^Cambridge IELTS/.test(row.subtitle) && (
                    <p>{row.subtitle}</p>
                  )}
                  {row.available && !!row.practice?.length && (
                    <div className="il-practice">
                      {row.practice.map(item => {
                        const prefix = section === 'writing' ? 'Task' : 'Part'
                        const label = `${prefix} ${item.part}`
                        const practiceRow = item.taskId ? { ...row, id: item.taskId } : row
                        const blocked = !item.taskId && !!resume
                        return (
                          <button key={item.part} type="button"
                            className={query && matches(label + ' ' + item.label) ? 'is-match' : undefined}
                            aria-label={[title(row), label, item.label].filter(Boolean).join(' · ')}
                            title={blocked ? uiCopy('Resume') : item.label || label}
                            onClick={() => launch(practiceRow, item.part)}>
                            <span>{label}</span>
                            {(item.label || section === 'reading') && <span>{item.label?.trim() || 'N/A'}</span>}
                            {blocked ? uiCopy('Resume') : <ArrowUpRight size={15} aria-hidden />}
                          </button>
                        )
                      })}
                    </div>
                  )}
                  {row.assessmentPending && <p>{uiCopy('Assessment pending')}</p>}
                  {resume && resume.total > 0 && (
                    <div className="il-meter">
                      {Array.from({ length: Math.min(40, resume.total) }, (_, i) => (
                        <i
                          key={i}
                          data-solid={
                            i < Math.round((resume.answered / resume.total) * Math.min(40, resume.total))
                          }
                        />
                      ))}
                    </div>
                  )}
                  {!resume && !row.completed && <CatalogPracticeResults results={row.practiceResults} />}
                  <div className="il-actions">
                    {resume ? (
                      <>
                        <b>{resume.total ? resume.answered + ' / ' + resume.total + (section==='listening'||section==='reading'?' '+text('questions','savol','вопросов'):'') : uiCopy('Saved progress')}</b>
                        <Suspense fallback={null}>
                          <DraftActions attempt={resume} />
                        </Suspense>
                      </>
                    ) : row.completed && score != null ? (
                      <strong title={row.result?.detail ?? row.scoreLabel}>
                        <CheckCircle2 />
                        {score.toFixed(1)}
                      </strong>
                    ) : (
                      row.scoreLabel && <b>{row.scoreLabel}</b>
                    )}
                    {row.completed && !resume ? (
                      <button
                        className="il-retake"
                        disabled={!row.available}
                        title={uiCopy('Retake')}
                        aria-label={uiCopy('Retake')}
                        onClick={() => launch(row)}
                      >
                        <RotateCcw size={18} />
                      </button>
                    ) : null}
                    {analyze && (
                      <button
                        className="il-outline"
                        aria-label={uiCopy('Analyze') + ' ' + row.title}
                        onClick={() =>
                          navigate('/ielts/analysis/' + section + '/' + encodeURIComponent(row.id), {
                            state: {
                              returnTo: location.pathname + location.search + location.hash,
                              testTitle: row.title,
                            },
                          })
                        }
                      >
                        {!resume && row.completed && uiCopy('Analyze')}
                        <ArrowUpRight />
                      </button>
                    )}
                    {(!row.completed || resume) && (
                      <button className="il-primary" disabled={!row.available} onClick={() => launch(row)}>
                        {!row.available
                          ? uiCopy('Coming soon')
                          : resume
                            ? text('Resume', 'Davom etish', 'Продолжить')
                            : text('Start test', 'Boshlash', 'Начать')}{' '}
                        <ArrowRight />
                      </button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </LibraryPages>
      {!visible.length && (
        <div className="il-empty" role="status">
          {uiCopy('No tests found.')}{' '}
          <button className="il-outline" onClick={reset}>
            {uiCopy('Reset filters')}
          </button>
        </div>
      )}
    </section>
  )
}
export default function TestLibraryCatalog(props: Props) {
  const library = useContext(TestLibraryContext)
  return library ? (
    <PremiumCatalog
      key={props.section}
      {...props}
      search={library.search}
      resetSearch={() => library.onSearchChange('')}
    />
  ) : (
    <CompactIeltsCatalog {...props} />
  )
}
