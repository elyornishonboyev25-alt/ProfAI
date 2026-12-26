import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import { useCopy } from '@/i18n/interface'
import '@/styles/writing-catalog.css'

type Props = { children: ReactNode; activeCount?: number; resultCount: number; onReset?: () => void }

export default function CatalogFilterMenu({ children, activeCount = 0, resultCount, onReset }: Props) {
  const { c } = useCopy()
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({ left: 0, top: 0, maxHeight: 560 })
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const id = useId()
  const close = useCallback(() => { setOpen(false); trigger.current?.focus({ preventScroll: true }) }, [])

  useLayoutEffect(() => {
    if (!open) return
    const align = () => {
      const rect = trigger.current?.getBoundingClientRect()
      if (!rect) return
      const width = Math.min(360, window.innerWidth - 24)
      const top = Math.max(12, Math.min(rect.bottom + 8, window.innerHeight - 400))
      setPosition({ left: Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12)), top, maxHeight: window.innerHeight - top - 16 })
    }
    align()
    panel.current?.querySelector<HTMLElement>('.writing-mode-switch [aria-pressed="true"]')?.focus({ preventScroll: true })
    window.addEventListener('resize', align)
    window.addEventListener('scroll', align, true)
    return () => { window.removeEventListener('resize', align); window.removeEventListener('scroll', align, true) }
  }, [open, close])

  useEffect(() => {
    if (!open) return
    const inside = (target: EventTarget | null) => target instanceof Node && (panel.current?.contains(target) || trigger.current?.contains(target))
    const pointer = (event: PointerEvent) => { if (!inside(event.target)) setOpen(false) }
    const focus = (event: FocusEvent) => { if (!inside(event.target)) setOpen(false) }
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close() }
    }
    document.addEventListener('pointerdown', pointer)
    document.addEventListener('focusin', focus)
    document.addEventListener('keydown', keyboard)
    return () => {
      document.removeEventListener('pointerdown', pointer)
      document.removeEventListener('focusin', focus)
      document.removeEventListener('keydown', keyboard)
    }
  }, [open, close])

  return <div className="catalog-filter-control">
    <button ref={trigger} type="button" className="catalog-filter-trigger" aria-label={c('Filter tests')} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined} data-active={activeCount > 0} onClick={() => setOpen(value => !value)}>
      <SlidersHorizontal size={16} aria-hidden="true" /><span>{c('Filter')}</span>
      {activeCount > 0 && <b>{activeCount}</b>}<ChevronDown size={13} className="catalog-filter-chevron" aria-hidden="true" />
    </button>
    {open && createPortal(<div ref={panel} id={id} className="catalog-filter-popover" role="dialog" aria-label={c('Filters')} style={position}>
      <header className="catalog-filter-heading"><strong>{c('Filters')}</strong>
        {onReset && <button className="catalog-filter-reset" type="button" onClick={onReset}>{c('Reset filters')}</button>}
        <button className="catalog-filter-close" type="button" aria-label={c('Close filters')} onClick={close}><X size={17} aria-hidden="true" /></button>
      </header>
      <div className="catalog-filter-body">{children}</div>
      <footer className="catalog-filter-footer"><span role="status">{c('{{value1}} tests', { value1: String(resultCount) })}</span><button type="button" onClick={close}>{c('Done')}</button></footer>
    </div>, document.body)}
  </div>
}
