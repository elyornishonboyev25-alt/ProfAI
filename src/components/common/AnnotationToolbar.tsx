import { useLayoutEffect, useRef, useState, type HTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import '@/styles/annotation-toolbar.css'

type Anchor = { left: number; right: number; top: number; bottom: number }

/** Keep text tools in the fullscreen top layer and inside the visible viewport. */
export default function AnnotationToolbar({ anchor, width, onClose, children, className = '', ...props }: {
  anchor: Anchor
  width?: number
  onClose: () => void
} & HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null)
  const [host, setHost] = useState<Element>(() => document.fullscreenElement ?? document.body)
  useLayoutEffect(() => {
    const sync = () => setHost(document.fullscreenElement ?? document.body)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const place = () => {
      const viewport = window.visualViewport
      const left = (viewport?.offsetLeft ?? 0) + 8
      const top = (viewport?.offsetTop ?? 0) + 8
      const right = left + (viewport?.width ?? window.innerWidth) - 16
      const bottom = top + (viewport?.height ?? window.innerHeight) - 16
      element.style.maxWidth = `${Math.max(0, right - left)}px`
      element.style.maxHeight = `${Math.max(0, bottom - top)}px`
      const box = element.getBoundingClientRect()
      element.style.left = `${Math.max(left, Math.min(right - box.width, (anchor.left + anchor.right - box.width) / 2))}px`
      const above = anchor.top - box.height - 8
      const y = above >= top ? above : anchor.bottom + 8
      element.style.top = `${Math.max(top, Math.min(bottom - box.height, y))}px`
    }
    place()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place)
    observer?.observe(element)
    window.addEventListener('resize', place)
    window.visualViewport?.addEventListener('resize', place)
    window.visualViewport?.addEventListener('scroll', place)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', place)
      window.visualViewport?.removeEventListener('resize', place)
      window.visualViewport?.removeEventListener('scroll', place)
    }
  }, [anchor.left, anchor.right, anchor.top, anchor.bottom, host, width])

  return createPortal(<div className="ielts-annotation-layer exam-annotation-layer">
    <div {...props} ref={ref} role="toolbar" className={`exam-annotation-toolbar ${className}`}
      style={{ ...props.style, width }} onMouseDown={event => event.preventDefault()}
      onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); onClose(); return }
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
        const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
        if (!buttons.length) return
        event.preventDefault()
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
          : (current + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length
        buttons[next].focus({ preventScroll: true })
      }}>
      {children}
    </div>
  </div>, host)
}
