import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import '@/styles/progressive-catalog.css'

export const CATALOG_BATCH_DELAY = 320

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
  const batch = columns * 2
  const [page, setPage] = useState({ key: resetKey, limit: batch, expanded: false })
  const [loadingKey, setLoadingKey] = useState<string | null>(null)
  const limit = Math.min(items.length, page.key === resetKey && page.expanded ? Math.max(batch, page.limit) : batch)
  const more = limit < items.length
  const loading = loadingKey === resetKey
  const [controls, setControls] = useState({ visible: false, up: false, down: false })

  useLayoutEffect(() => {
    let frame = 0
    const measure = () => {
      const grid = root.current?.querySelector<HTMLElement>('.tl-grid, .ss-test-grid, .test-card-grid, .exam-catalog-grid')
      if (!grid) return
      const tracks = getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).filter(Boolean)
      if (tracks.length && tracks.every(track => /^\d+(?:\.\d+)?px$/.test(track))) setColumns(tracks.length)
    }
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure) }
    measure()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null
    if (root.current) observer?.observe(root.current)
    window.addEventListener('resize', schedule, { passive: true })
    return () => { observer?.disconnect(); cancelAnimationFrame(frame); window.removeEventListener('resize', schedule) }
  }, [])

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
      setPage(previous => ({ key, expanded: true, limit: Math.min(items.length, Math.max(batch, previous.key === key && previous.expanded ? previous.limit : batch) + batch) }))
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

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const rect = root.current?.getBoundingClientRect()
      if (!rect) return
      const next = {
        visible: window.scrollY > 80 && rect.top < window.innerHeight * .65 && rect.bottom > window.innerHeight * .2,
        up: window.scrollY > 0,
        down: more || rect.bottom > window.innerHeight + 2,
      }
      setControls(previous => previous.visible === next.visible && previous.up === next.up && previous.down === next.down ? previous : next)
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update) }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule, { passive: true })
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule) }
  }, [limit, more, resetKey])

  const scroll = (direction: number) => {
    window.scrollBy({ top: direction * window.innerHeight * .72, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  return <div className="catalog-stream" ref={root} data-catalog-stream data-catalog-visible={limit} aria-busy={loading}>
    {children(items.slice(0, limit))}
    {items.length > batch && <div className="catalog-stream-footer" ref={sentinel} data-catalog-sentinel>
      <div className="catalog-stream-status" role="status" aria-live="polite">
        {loading ? <><span className="catalog-stream-dots" aria-hidden="true"><i /><i /><i /></span><span>{text.loading}</span></>
          : more ? <button type="button" onClick={loadMore}>{text.more}</button> : null}
        <small>{limit} / {items.length}</small>
      </div>
    </div>}
    {controls.visible && createPortal(<nav className="catalog-scroll-controls" aria-label={`${text.up} / ${text.down}`} data-catalog-scroll-controls>
      <button type="button" aria-label={text.up} title={text.up} disabled={!controls.up} onClick={() => scroll(-1)}><ArrowUp size={18} /></button>
      <span aria-hidden="true" />
      <button type="button" aria-label={text.down} title={text.down} disabled={!controls.down} onClick={() => scroll(1)}><ArrowDown size={18} /></button>
    </nav>, document.body)}
  </div>
}
