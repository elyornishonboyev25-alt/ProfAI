import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import CatalogScrollControls from './CatalogScrollControls'
import CatalogSkeleton from './CatalogSkeleton'
import { stableCatalogCards } from './StableCatalogCards'
import { useTranslation } from 'react-i18next'
import '@/styles/progressive-catalog.css'

export const CATALOG_BATCH_DELAY = 2500

const copy = {
  en: { loading: 'Loading tests…', more: 'Load more tests', up: 'Scroll up', down: 'Scroll down' },
  uz: { loading: 'Testlar yuklanmoqda…', more: 'Yana testlarni ochish', up: 'Yuqoriga siljish', down: 'Pastga siljish' },
  ru: { loading: 'Загрузка тестов…', more: 'Показать ещё тесты', up: 'Прокрутить вверх', down: 'Прокрутить вниз' },
}

/** Two measured grid rows per batch, with one pending batch at a time. */
export default function ProgressiveCatalog<T>({ items, resetKey, children }: {
  items: readonly T[]
  resetKey: string
  children: (visible: T[]) => ReactNode
}) {
  const { i18n } = useTranslation()
  const language = (i18n.resolvedLanguage ?? i18n.language).slice(0, 2)
  const text = copy[language === 'uz' || language === 'ru' ? language : 'en']
  const root = useRef<HTMLDivElement>(null)
  const sentinel = useRef<HTMLDivElement>(null)
  const currentKey = useRef(resetKey)
  currentKey.current = resetKey
  const pending = useRef(false)
  const timer = useRef<number | undefined>()
  const [columns, setColumns] = useState(() => typeof window === 'undefined' || window.innerWidth >= 768 ? 3 : 1)
  const [cardHeight, setCardHeight] = useState(340)
  const batch = columns * 2
  const batchRef = useRef(batch)
  batchRef.current = batch
  const [page, setPage] = useState({ key: resetKey, limit: batch, expanded: false })
  const [loadingKey, setLoadingKey] = useState<string | null>(null)
  const limit = Math.min(items.length, page.key === resetKey && page.expanded ? Math.max(batch, page.limit) : batch)
  const more = limit < items.length
  const loading = loadingKey === resetKey
  const revision = useMemo(() => ({ children, items, resetKey }), [children, items, resetKey])
  const renderedItems = useMemo(() => stableCatalogCards(children(items.slice(0, limit)), revision), [children, items, limit, revision])

  useLayoutEffect(() => {
    let frame = 0
    const measure = () => {
      const grids = root.current?.querySelectorAll<HTMLElement>('.tl-grid, .ss-test-grid, .test-card-grid, .exam-catalog-grid')
      // The final grid/row represents the next batch. A featured card or a long
      // historical result near the top must not size every placeholder.
      const grid = grids && Array.from(grids).reverse().find(item => item.children.length > 0)
      if (!grid) return
      const tracks = getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).filter(Boolean)
      if (tracks.length && tracks.every(track => /^\d+(?:\.\d+)?px$/.test(track))) setColumns(tracks.length)
      const cards = Array.from(grid.querySelectorAll<HTMLElement>('.tl-card, .ss-test-card, .test-card, .exam-catalog-card'))
      const heights = cards.slice(-Math.max(1, tracks.length)).map(card => card.offsetHeight).filter(height => height > 0).sort((a, b) => a - b)
      // Layout pixels exclude hover transforms and CSS zoom; using a visual
      // rectangle here applies the scale again to the skeleton.
      const height = heights[Math.floor(heights.length / 2)]
      if (height && height > 0) setCardHeight(previous => Math.abs(previous - height) > .5 ? height : previous)
    }
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure) }
    measure()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null
    if (root.current) observer?.observe(root.current)
    window.addEventListener('resize', schedule, { passive: true })
    return () => { observer?.disconnect(); cancelAnimationFrame(frame); window.removeEventListener('resize', schedule) }
  }, [renderedItems])

  useEffect(() => {
    setPage({ key: resetKey, limit: batch, expanded: false })
    setLoadingKey(null)
    return () => {
      window.clearTimeout(timer.current)
      pending.current = false
    }
  }, [resetKey])

  const loadMore = useCallback(() => {
    if (!more || pending.current) return
    const key = resetKey
    pending.current = true
    setLoadingKey(key)
    timer.current = window.setTimeout(() => {
      pending.current = false
      if (currentKey.current !== key) return
      const size = batchRef.current
      setPage(previous => ({ key, expanded: true, limit: Math.min(items.length, Math.max(size, previous.key === key && previous.expanded ? previous.limit : size) + size) }))
      setLoadingKey(null)
    }, CATALOG_BATCH_DELAY)
  }, [more, resetKey, items.length, batch])

  useEffect(() => {
    if (!more || !sentinel.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) loadMore()
    }, { rootMargin: '0px 0px 96px 0px', threshold: 0.01 })
    observer.observe(sentinel.current)
    return () => observer.disconnect()
  }, [loadMore, more, limit])

  return <div className="catalog-stream" ref={root} data-catalog-stream data-catalog-visible={limit} aria-busy={loading}>
    {renderedItems}
    {loading && <CatalogSkeleton count={Math.min(batch, items.length - limit)} columns={columns} height={cardHeight} />}
    {items.length > batch && <div className="catalog-stream-footer" ref={sentinel} data-catalog-sentinel>
      <div className="catalog-stream-status" role="status" aria-live="polite">
        {loading ? <><span className="catalog-stream-spinner" aria-hidden="true" /><span className="catalog-stream-sr-only">{text.loading}</span></>
          : more ? <button type="button" onClick={loadMore}>{text.more}</button> : null}
      </div>
    </div>}
    <CatalogScrollControls container={root} more={more} up={text.up} down={text.down} />
  </div>
}
