import { useEffect, useLayoutEffect, type RefObject } from 'react'

const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

/** Fit an unusually wide formula without clipping it or adding nested scrollers. */
export function useSATMathLayout(ref: RefObject<HTMLDivElement | null>, content: string) {
  useBrowserLayoutEffect(() => {
    const root = ref.current
    if (!root || !root.querySelector('math') || typeof ResizeObserver === 'undefined') return
    let frame = 0
    let disposed = false
    const fit = () => {
      if (disposed) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const width = root.clientWidth
        if (!width) return
        root.querySelectorAll<MathMLElement>('math').forEach(math => {
          math.style.removeProperty('font-size')
          const natural = Math.max(math.scrollWidth, math.getBoundingClientRect().width)
          if (natural > width - 2) {
            const size = parseFloat(getComputedStyle(math).fontSize)
            math.style.fontSize = `${size * (width - 2) / natural}px`
          }
        })
      })
    }
    const observer = new ResizeObserver(fit)
    observer.observe(root)
    void document.fonts?.ready.then(fit)
    fit()
    return () => { disposed = true; observer.disconnect(); cancelAnimationFrame(frame) }
  }, [ref, content])
}
