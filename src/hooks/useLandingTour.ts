import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'

/** CSS does the pinning; JS only updates when a scroll crosses a step boundary. */
export function useLandingTour(sectionRef: RefObject<HTMLElement>, count: number, scrollTo: (top: number) => void) {
  const reducedMotion = useReducedMotion()
  const [pinned, setPinned] = useState(() => !reducedMotion && window.matchMedia('(min-width: 901px) and (min-height: 760px)').matches)
  const [active, setActive] = useState(0)
  const geometry = useRef({ top: 0, distance: 0 })

  useEffect(() => {
    const media = window.matchMedia('(min-width: 901px) and (min-height: 760px)')
    const update = () => setPinned(media.matches && !reducedMotion)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [reducedMotion])

  useEffect(() => {
    const section = sectionRef.current
    const pin = section?.querySelector<HTMLElement>('.lx-pin')
    if (!pinned || !section || !pin) return
    let frame = 0
    let listening = false
    let current = -1
    const update = () => {
      frame = 0
      const { top, distance } = geometry.current
      const next = Math.max(0, Math.min(count - 1, Math.floor((window.scrollY - top) / Math.max(1, distance) * count)))
      if (next !== current) { current = next; setActive(next) }
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update) }
    const measure = () => {
      const overflow = Math.max(0, pin.offsetHeight - window.innerHeight)
      pin.style.setProperty('--lx-pin-offset', `${-overflow}px`)
      geometry.current = {
        top: section.getBoundingClientRect().top + window.scrollY + overflow,
        distance: Math.max(0, section.offsetHeight - pin.offsetHeight),
      }
      schedule()
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !listening) {
        listening = true
        measure()
        window.addEventListener('scroll', schedule, { passive: true })
      } else if (!entry.isIntersecting && listening) {
        listening = false
        window.removeEventListener('scroll', schedule)
      }
    })
    observer.observe(section)
    const resize = new ResizeObserver(measure)
    resize.observe(section)
    resize.observe(pin)
    window.addEventListener('resize', measure)
    measure()
    return () => {
      observer.disconnect()
      resize.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', measure)
      cancelAnimationFrame(frame)
    }
  }, [count, pinned, sectionRef])

  const select = useCallback((index: number) => {
    setActive(index)
    if (!pinned) return
    const { top, distance } = geometry.current
    // Aim inside the segment, away from rounding boundaries in either direction.
    scrollTo(top + distance * (index + .15) / count)
  }, [count, pinned, scrollTo])

  return { active, pinned, select }
}
