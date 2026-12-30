import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Search, Layers, Play, Headphones, Mic, Repeat } from 'lucide-react'
import { useCopy } from '@/i18n/interface'
import { useBillingText } from '@/features/billing/copy'
import './podcast-home.css'
import './shadow-lab.css'
import ShadowingPlayer from '@/components/shadowing/ShadowingPlayer'
import { LibraryPagination, LIBRARY_PAGE_SIZE } from '@/components/learning/LibraryControls'
import { filterMedia, guidedShadowing, SHADOWING_CATALOG } from '@/data/educationalMedia'
import { getShadowingVideo, type ShadowingVideoDetail } from '@/services/shadowing'
import { formatClock } from '@/lib/youtube'
import '@/styles/educational-library.css'
import AccessGate from '@/features/billing/AccessGate'

const categories = [...new Set(SHADOWING_CATALOG.map((item) => item.category))]
export default function ShadowingLab() {
  const t = useBillingText()
  const [topics, setTopics] = useState(false)
  const { c } = useCopy()
  const [params, setParams] = useSearchParams()
  const plannedVideo = params.get('video')
  const [query, setQuery] = useState('')
  const [level, setLevel] = useState('All')
  const [category, setCategory] = useState('All')
  const [page, setPage] = useState(1)
  const [active, setActive] = useState<ShadowingVideoDetail | null>(null)
  const [loadingCaptions, setLoadingCaptions] = useState(false)
  const requestRef = useRef<AbortController | null>(null)
  const filtered = useMemo(
    () => filterMedia(SHADOWING_CATALOG, (item) => item, query, level, category),
    [query, level, category],
  )
  useEffect(() => setPage(1), [query, level, category])
  const openVideo = useCallback(async (id: string) => {
    const item = SHADOWING_CATALOG.find((video) => video.youtubeId === id)
    if (!item) return
    requestRef.current?.abort()
    const controller = new AbortController()
    requestRef.current = controller
    window.scrollTo?.(0, 0)
    setActive((current) => (current?.youtubeId === id ? current : guidedShadowing(item)))
    setLoadingCaptions(true)
    try {
      const video = await getShadowingVideo(id, controller.signal)
      if (!controller.signal.aborted && (video.captions?.length || video.segments.length)) setActive(video)
    } catch {
      /* Preview stays available; speech sections require real timed captions. */
    } finally {
      if (!controller.signal.aborted) setLoadingCaptions(false)
    }
  }, [])
  useEffect(() => {
    if (plannedVideo) void openVideo(plannedVideo)
  }, [plannedVideo, openVideo])
  useEffect(() => () => requestRef.current?.abort(), [])
  const closeVideo = () => {
    requestRef.current?.abort()
    setLoadingCaptions(false)
    setActive(null)
    if (plannedVideo)
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          next.delete('video')
          return next
        },
        { replace: true },
      )
  }
  const visiblePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / LIBRARY_PAGE_SIZE)))
  if (active)
    return (
      <div className="workspace-page learning-page shadowing-studio">
        {loadingCaptions && (
          <p className="learning-caption-status" role="status">
            {c('Checking for a synced transcript')}
          </p>
        )}
        {!loadingCaptions && !active.captions?.length && !active.segments.length && (
          <div className="mb-4">
            <button
              type="button"
              className="learning-secondary"
              onClick={() => void openVideo(active.youtubeId)}
            >
              {c('Retry captions')}
            </button>
          </div>
        )}
        <AccessGate
          key={active.youtubeId}
          feature="shadowing"
          resource={`shadowing:${active.youtubeId}`}
          onCancel={closeVideo}
          onUnlocked={() => void openVideo(active.youtubeId)}
        >
          <ShadowingPlayer key={active.youtubeId} video={active} onBack={closeVideo} />
        </AccessGate>
      </div>
    )
  const [featured, ...more] = filtered.slice(
    (visiblePage - 1) * LIBRARY_PAGE_SIZE,
    visiblePage * LIBRARY_PAGE_SIZE,
  )
  const first = featured === SHADOWING_CATALOG[0]
  const search = t('Search lessons', 'Dars qidirish', 'Поиск уроков')
  function art(item: typeof featured) {
    const index = SHADOWING_CATALOG.indexOf(item)
    return (
      <span className="lab-art" aria-hidden="true">
        {index < 3 ? (
          <i className={['film', 'speech', 'award'][index]} />
        ) : (
          <img
            src={item.thumbnailUrl}
            loading="lazy"
            alt=""
            onError={(e) => {
              e.currentTarget.hidden = true
            }}
          />
        )}
      </span>
    )
  }
  return (
    <div className="lab-library bg-white">
      <div className="pod-home lab-home">
        <header>
          <Link to="/academic-skills">
            <ArrowLeft />
            {t('Back to Academic Skills', 'Academic Skills’ga qaytish', 'Назад к Academic Skills')}
          </Link>
          <h1>{c('Shadowing Lab')}</h1>
          <p>
            {SHADOWING_CATALOG.length}{' '}
            {t(
              'lessons to practise pronunciation and rhythm.',
              'darsda talaffuz va nutq ritmini mashq qiling.',
              'уроков для тренировки произношения и ритма.',
            )}
          </p>
          <i className="lab-mic" />
        </header>
        <div className="pod-tabs">
          <label>
            <Search />
            <input
              type="search"
              placeholder={search}
              aria-label={search}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {['All', 'A2', 'B1', 'B2', 'C1'].map((value) => (
            <button key={value} aria-pressed={level === value} onClick={() => setLevel(value)}>
              {value === 'All' ? t('All', 'Barchasi', 'Все') : value}
            </button>
          ))}
          <button aria-expanded={topics} aria-pressed={category !== 'All'} onClick={() => setTopics(!topics)}>
            <Layers />
            {category === 'All' ? c('Topics') : c(category)}
          </button>
        </div>
        {topics && (
          <div className="pod-tabs lab-topics">
            {['All', ...categories].map((value) => (
              <button
                key={value}
                aria-pressed={category === value}
                onClick={() => {
                  setCategory(value)
                  setTopics(false)
                }}
              >
                {c(value === 'All' ? 'All topics' : value)}
              </button>
            ))}
          </div>
        )}
        {featured && (
          <>
            <section className="pod-feature">
              {art(featured)}
              <div>
                <strong>{t('Featured lesson', 'Tanlangan dars', 'Урок дня')}</strong>
                <h2>{first ? 'What Makes a Good Director' : featured.title}</h2>
                <p>
                  {first ? 'Morgan Freeman' : featured.source} · {featured.cefr} ·{' '}
                  {formatClock(featured.durationSec)}
                </p>
                <div className="lab-steps">
                  <span>
                    <Headphones />
                    {t('Listen', 'Tinglang', 'Слушайте')}
                  </span>
                  <span>
                    <Repeat />
                    {t('Repeat', 'Takrorlang', 'Повторите')}
                  </span>
                  <span>
                    <Mic />
                    {t('Record', 'Yozing', 'Запишите')}
                  </span>
                  <button className="lab-start" onClick={() => void openVideo(featured.youtubeId)}>
                    <Play fill="currentColor" />
                    {c('Start shadowing')}
                  </button>
                </div>
              </div>
            </section>
            {!!more.length && (
              <h2 id="podcast-library">{t('More lessons', 'Boshqa darslar', 'Другие уроки')}</h2>
            )}
            <div className="pod-rows">
              {more.map((item) => (
                <button
                  key={item.youtubeId}
                  className="pod-episode-row"
                  onClick={() => void openVideo(item.youtubeId)}
                >
                  {art(item)}
                  <span>{item.title}</span>
                  <span className="pod-blue">
                    <Play />
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
        <div className="lab-total">
          {filtered.length} / {SHADOWING_CATALOG.length} {c('lessons')}
        </div>
        {!filtered.length && (
          <div className="learning-empty">
            <p>
              {c('No matching lessons')}
              {query ? `: “${query}”` : ''}
            </p>
            <button
              type="button"
              className="learning-secondary"
              onClick={() => {
                setQuery('')
                setLevel('All')
                setCategory('All')
              }}
            >
              {c('Reset filters')}
            </button>
          </div>
        )}
        <LibraryPagination page={visiblePage} total={filtered.length} onPage={setPage} />
      </div>
    </div>
  )
}
