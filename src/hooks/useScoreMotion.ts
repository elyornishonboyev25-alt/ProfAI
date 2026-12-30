import { useLayoutEffect, useRef } from 'react'

// Keep the live score exact. Only the presentation moves between values.
export function useScoreMotion() {
  const root = useRef<HTMLElement>(null)
  const previous = useRef(new WeakMap<HTMLElement, number>())
  const running = useRef(new WeakMap<HTMLElement, Animation>())
  useLayoutEffect(() => {
    if (!root.current || typeof window.matchMedia !== 'function') return
    const reduced =
      document.documentElement.dataset.effects === 'reduced' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const fields =
      'output, input[inputmode="numeric"], .calc-total strong, .calc-breakdown dd, .listen-counts strong'
    root.current.querySelectorAll<HTMLElement>(fields).forEach((node) => {
      const next = parseFloat(node instanceof HTMLInputElement ? node.value : (node.textContent ?? ''))
      const last = previous.current.get(node)
      previous.current.set(node, next)
      if (last === next) return
      running.current.get(node)?.cancel()
      if (last === undefined || !Number.isFinite(next) || reduced || !node.animate) return
      const dy = node instanceof HTMLInputElement ? 3 : 7
      running.current.set(
        node,
        node.animate(
          [
            { transform: 'translateY(' + (next < last ? -dy : dy) + 'px)', opacity: 0.5 },
            { transform: 'translateY(0)', opacity: 1 },
          ],
          { duration: 210, easing: 'cubic-bezier(.2,.8,.25,1)' },
        ),
      )
    })
  })
  return root
}
