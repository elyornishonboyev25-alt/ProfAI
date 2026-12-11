import { useEffect, useRef, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDown, ArrowUp } from 'lucide-react'

/** Scroll events update only this tiny control, never the catalog's React tree. */
export default function CatalogScrollControls({ container, more, up, down }: {
  container: RefObject<HTMLDivElement>; more: boolean; up: string; down: string
}) {
  const nav = useRef<HTMLElement>(null)
  const upButton = useRef<HTMLButtonElement>(null)
  const downButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const element = container.current
    if (!element) return
    let frame = 0
    let measureNext = true
    let top = 0
    let bottom = 0
    const update = () => {
      frame = 0
      const y = window.scrollY
      if (measureNext) {
        const bounds = element.getBoundingClientRect()
        top = bounds.top + y
        bottom = bounds.bottom + y
        measureNext = false
      }
      const viewport = window.innerHeight
      const hidden = !(y > 80 && top - y < viewport * .65 && bottom - y > viewport * .2)
      const upDisabled = y <= 0
      const downDisabled = !more && bottom - y <= viewport + 2
      if (nav.current && nav.current.hidden !== hidden) nav.current.hidden = hidden
      if (upButton.current && upButton.current.disabled !== upDisabled) upButton.current.disabled = upDisabled
      if (downButton.current && downButton.current.disabled !== downDisabled) downButton.current.disabled = downDisabled
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update) }
    const measure = () => { measureNext = true; schedule() }
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(element)
    if (element.parentElement) observer?.observe(element.parentElement)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', measure, { passive: true })
    update()
    return () => {
      observer?.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', measure)
    }
  }, [container, more])

  const scroll = (direction: number) => window.scrollBy({
    top: direction * window.innerHeight * .72,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  })
  return createPortal(<nav ref={nav} hidden className="catalog-scroll-controls" aria-label={`${up} / ${down}`} data-catalog-scroll-controls>
    <button ref={upButton} type="button" aria-label={up} title={up} onClick={() => scroll(-1)}><ArrowUp size={18} /></button>
    <span aria-hidden="true" />
    <button ref={downButton} type="button" aria-label={down} title={down} onClick={() => scroll(1)}><ArrowDown size={18} /></button>
  </nav>, document.body)
}
