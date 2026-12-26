import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import AnnotationToolbar from '@/components/common/AnnotationToolbar'
import { Highlighter, Trash2 } from 'lucide-react'
import { textRange, textClientRects, clipTextRange, textOffsets } from '@/utils/textRanges'
import type { HighlightStroke } from '@/features/sat/practiceTest4'

const COLORS = [
  { name: 'amber', color: 'rgba(251,191,36,0.45)', ink: '#f59e0b' },
  { name: 'emerald', color: 'rgba(52,211,153,0.40)', ink: '#10b981' },
  { name: 'sky', color: 'rgba(56,189,248,0.40)', ink: '#0ea5e9' },
  { name: 'pink', color: 'rgba(244,114,182,0.40)', ink: '#9d174d' },
]
type Segment = NonNullable<HighlightStroke['textRange']>
type Menu = { x: number; y: number; segments?: Segment[]; id?: string }
type Rectangle = { id: string; color: string; left: number; top: number; width: number; height: number }

/** Offsets refer to text nodes, so formatting and repeated words retain their exact positions. */
export function rangeForHighlight(block: HTMLElement, segment: Segment): Range | null {
  const range = textRange(block, segment.start, segment.end)
  return range?.toString() === segment.text ? range : null
}

export default function SATTextHighlights({ children, strokes, onChange, enabled = true }: {
  children: ReactNode; strokes: HighlightStroke[]; onChange?: (strokes: HighlightStroke[]) => void; enabled?: boolean
}) {
  const { c: uiCopy } = useCopy()
  const rootRef = useRef<HTMLDivElement>(null)
  const highlightNamespace = `sat-text-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`
  const nativePaint = typeof window !== 'undefined' && typeof window.CSS?.highlights !== 'undefined' && typeof window.Highlight === 'function'
  const [menu, setMenu] = useState<Menu | null>(null)
  const [rectangles, setRectangles] = useState<Rectangle[]>([])
  const pointerSelecting = useRef(false)
  const callbacks = useRef({ strokes, onChange })
  callbacks.current = { strokes, onChange }
  const canEdit = enabled && typeof onChange === 'function'

  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return
    // Let the browser paint the actual text fragments. Absolute backgrounds can
    // cover adjacent lines when the browser's text metrics or zoom changes.
    const stylesheet = nativePaint ? document.createElement('style') : null
    if (stylesheet) document.head.appendChild(stylesheet)
    const registeredNames = new Set<string>()
    const clearNativeHighlights = () => {
      for (const name of registeredNames) window.CSS.highlights.delete(name)
      registeredNames.clear()
    }
    // Resolve each saved range once. Scrolling only updates hit areas, never
    // deletes/recreates browser highlights or reparses the stylesheet.
    const blocks = new Map(Array.from(root.querySelectorAll<HTMLElement>('[data-sat-highlight-block]'))
      .map(block => [block.dataset.satHighlightBlock!, block]))
    const resolved = strokes.flatMap((stroke, index) => {
      const block = stroke.textRange && blocks.get(stroke.textRange.block)
      return block && stroke.textRange && rangeForHighlight(block, stroke.textRange)
        ? [{ stroke, block, segment: stroke.textRange, index }] : []
    })
    const visible = resolved.map(({ stroke, block, segment, index }) => {
      let intervals = [{ start: segment.start, end: segment.end }]
      for (const later of resolved) {
        if (later.index <= index || later.block !== block) continue
        intervals = intervals.flatMap(part => {
          if (later.segment.end <= part.start || later.segment.start >= part.end) return [part]
          return [
            ...(later.segment.start > part.start ? [{ start: part.start, end: later.segment.start }] : []),
            ...(later.segment.end < part.end ? [{ start: later.segment.end, end: part.end }] : []),
          ]
        })
        if (!intervals.length) break
      }
      return { stroke, block, index, ranges: intervals.flatMap(part => {
        const range = textRange(block, part.start, part.end)
        return range ? [range] : []
      }) }
    })
    const rules: string[] = []
    for (const { stroke, index, ranges } of visible) {
      if (!nativePaint || !ranges.length || !window.CSS.supports('color', stroke.color)) continue
      const name = `${highlightNamespace}-${index}`
      window.CSS.highlights.set(name, new window.Highlight(...ranges))
      registeredNames.add(name)
      rules.push(`::highlight(${name}) { background-color: ${stroke.color}; }`)
    }
    if (stylesheet) stylesheet.textContent = rules.join('\n')
    let frame = 0
    let disposed = false
    const measure = () => {
      frame = 0
      if (disposed) return
      const bounds = root.getBoundingClientRect()
      const scaleX = bounds.width / root.offsetWidth || 1
      const scaleY = bounds.height / root.offsetHeight || 1
      const next: Rectangle[] = []
      const seen = new Set<string>()
      for (const { stroke, block, ranges } of visible) {
        const rects = ranges.flatMap(range => textClientRects(block, range, !nativePaint))
        for (const rect of rects) {
          if (!rect.width || !rect.height) continue
          const box = { id: stroke.id, color: stroke.color,
            left: (rect.left - bounds.left) / scaleX, top: (rect.top - bounds.top) / scaleY,
            width: rect.width / scaleX, height: rect.height / scaleY }
          // Ranges across inline formatting can report both an element and its text.
          const key = `${box.id}:${box.left}:${box.top}:${box.width}:${box.height}`
          if (!seen.has(key)) { seen.add(key); next.push(box) }
        }
      }
      setRectangles(previous => previous.length === next.length && previous.every((rect, index) =>
        Object.keys(rect).every(key => rect[key as keyof Rectangle] === next[index][key as keyof Rectangle])) ? previous : next)
    }
    const scheduleMeasure = () => { if (!frame) frame = window.requestAnimationFrame(measure) }
    measure()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleMeasure) : null
    observer?.observe(root)
    for (const block of blocks.values()) observer?.observe(block)
    root.addEventListener('load', scheduleMeasure, true)
    window.addEventListener('resize', scheduleMeasure)
    root.addEventListener('scroll', scheduleMeasure, { capture: true, passive: true })
    document.fonts?.ready.then(() => { if (!disposed) scheduleMeasure() })
    return () => { disposed = true; window.cancelAnimationFrame(frame); clearNativeHighlights(); stylesheet?.remove(); root.removeEventListener('scroll', scheduleMeasure, true); observer?.disconnect(); root.removeEventListener('load', scheduleMeasure, true); window.removeEventListener('resize', scheduleMeasure) }
  }, [strokes, highlightNamespace, nativePaint])

  useLayoutEffect(() => {
    if (!canEdit) return
    let timeout = 0
    const capture = () => {
      timeout = 0
      if (pointerSelecting.current) return
      if (document.activeElement?.closest('[data-sat-highlight-menu]')) return
      const selection = window.getSelection()
      const root = rootRef.current
      if (!root || !selection?.rangeCount || selection.isCollapsed) { setMenu(current => current?.id ? current : null); return }
      const range = selection.getRangeAt(0)
      if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) { setMenu(null); return }
      const segments: Segment[] = []
      for (const block of root.querySelectorAll<HTMLElement>('[data-sat-highlight-block]')) {
        if (!range.intersectsNode(block)) continue
        const clip = clipTextRange(block, range)
        if (!clip) continue
        const text = clip.toString()
        if (!text.trim()) continue
        segments.push({ block: block.dataset.satHighlightBlock!, ...textOffsets(block, clip), text })
      }
      if (!segments.length) { setMenu(null); return }
      const rect = Array.from(range.getClientRects()).find(rect => rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight) ?? range.getBoundingClientRect()
      setMenu({ segments, x: rect.left + rect.width / 2, y: rect.top })
    }
    const onUp = (event: Event) => {
      if ((event.target instanceof Element ? event.target : null)?.closest('[data-sat-highlight-menu], [data-sat-highlight-id]')) return
      pointerSelecting.current = false
      window.clearTimeout(timeout)
      timeout = window.setTimeout(capture, 0)
    }
    const onDown = (event: Event) => {
      if ((event.target instanceof Element ? event.target : null)?.closest('[data-sat-highlight-menu], [data-sat-highlight-id]')) return
      pointerSelecting.current = Boolean(event.target instanceof Node && rootRef.current?.contains(event.target))
      window.clearTimeout(timeout)
      timeout = 0
      setMenu(null)
    }
    const close = () => { window.clearTimeout(timeout); timeout = 0; setMenu(null) }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    const onSelection = () => { if (!pointerSelecting.current && !timeout) timeout = window.setTimeout(capture, 60) }
    const cancelPointer = () => { pointerSelecting.current = false }
    document.addEventListener('mouseup', onUp)
    document.addEventListener('touchend', onUp)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    document.addEventListener('selectionchange', onSelection)
    document.addEventListener('pointercancel', cancelPointer)
    document.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    document.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timeout)
      document.removeEventListener('mouseup', onUp); document.removeEventListener('touchend', onUp)
      document.removeEventListener('mousedown', onDown); document.removeEventListener('touchstart', onDown)
      document.removeEventListener('selectionchange', onSelection); document.removeEventListener('pointercancel', cancelPointer); document.removeEventListener('scroll', close, true)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', close)
    }
  }, [canEdit])

  return <div ref={rootRef} className="sat-text-highlight-surface relative min-h-full min-w-0" onClickCapture={event => {
    if (!(event.target instanceof Element) || event.target.closest('[data-sat-highlight-id], [data-sat-highlight-tools], [data-sat-highlight-menu]')) return
    if (!enabled || !onChange || window.getSelection()?.toString()) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const scaleX = bounds.width / event.currentTarget.offsetWidth || 1
    const scaleY = bounds.height / event.currentTarget.offsetHeight || 1
    const x = (event.clientX - bounds.left) / scaleX
    const y = (event.clientY - bounds.top) / scaleY
    const hit = [...rectangles].reverse().find(rect => x >= rect.left && x <= rect.left + rect.width && y >= rect.top && y <= rect.top + rect.height)
    if (hit) { event.stopPropagation(); setMenu({ id: hit.id, x: Math.min(window.innerWidth - 110, Math.max(110, event.clientX)), y: Math.max(48, event.clientY - 8) }) }
  }}>
    {children}
    <div className="pointer-events-none absolute inset-0 z-30" aria-label={uiCopy("Saved text highlights")}>
      {rectangles.map((rect, index) => <span key={`${rect.id}-${index}`} data-sat-highlight-id={rect.id}
        role={enabled && onChange ? 'button' : undefined} tabIndex={enabled && onChange ? 0 : undefined}
        aria-label={uiCopy("Manage highlight")} className={enabled && onChange ? 'cursor-text' : ''}
        style={{ position: 'absolute', left: rect.left, top: rect.top, width: rect.width, height: rect.height, background: nativePaint ? 'transparent' : rect.color, borderRadius: 2 }}
        onClick={event => { event.stopPropagation(); if (enabled && onChange) { const bounds = event.currentTarget.getBoundingClientRect(); setMenu({ id: rect.id, x: Math.min(window.innerWidth - 110, Math.max(110, bounds.left + bounds.width / 2)), y: Math.max(48, bounds.top - 8) }) } }}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.currentTarget.click() } }} />)}
    </div>
    {canEdit && menu && <AnnotationToolbar data-sat-highlight-menu aria-label={uiCopy("Text highlight tools")}
      anchor={{ left: menu.x, right: menu.x, top: menu.y, bottom: menu.y + 20 }} onClose={() => setMenu(null)}
      className="flex items-center gap-1">
      {menu.segments ? COLORS.map(color => <button type="button" key={color.name} aria-label={uiCopy("Highlight {{value1}}", { value1: String(color.name) })}
        title={uiCopy("Highlight {{value1}}", { value1: String(color.name) })}
        className="annotation-color" style={{ background: color.color }}
        onClick={() => {
          const current = callbacks.current
          current.onChange?.([...current.strokes.filter(stroke => !menu.segments!.some(segment => stroke.textRange?.block === segment.block && stroke.textRange.start === segment.start && stroke.textRange.end === segment.end)), ...menu.segments!.map(textRange => ({ id: crypto.randomUUID(), color: color.color, width: 0, points: [], textRange }))])
          setMenu(null); window.getSelection()?.removeAllRanges()
        }}><Highlighter className="h-3.5 w-3.5" style={{ color: color.ink }} /></button>) :
        <button type="button" className="annotation-remove"
          onClick={() => { const current = callbacks.current; current.onChange?.(current.strokes.filter(stroke => stroke.id !== menu.id)); setMenu(null) }}><Trash2 className="h-4 w-4" /> <UiText text={"Remove highlight"} /></button>}
    </AnnotationToolbar>}
  </div>
}
