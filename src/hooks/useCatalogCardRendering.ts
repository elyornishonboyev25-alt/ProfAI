import { useEffect, type RefObject } from 'react'

const cards = '.tl-card, .ss-test-card'

/** Skip offscreen card contents only after recording their real dimensions. */
export function useCatalogCardRendering(anchor: RefObject<HTMLElement>) {
  useEffect(() => {
    const catalog = anchor.current?.closest<HTMLElement>('.tl-page, .ss-library')
    if (!catalog || typeof ResizeObserver === 'undefined' ||
      !CSS.supports('content-visibility', 'auto')) return

    const observed = new Set<HTMLElement>()
    const sizes = new WeakMap<HTMLElement, { width: number; height: number }>()
    let frame = 0

    const remember = (card: HTMLElement, width: number, height: number) => {
      if (width <= 0 || height <= 0) return
      sizes.set(card, { width, height })
      card.style.setProperty('--catalog-card-height', `${height}px`)
      card.setAttribute('data-catalog-sized', '')
    }

    const scheduleMeasurement = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        // Read every natural size before writing any containment styles.
        const measurements = [...observed].filter(card => !card.hasAttribute('data-catalog-sized')).map(card => {
          const style = getComputedStyle(card)
          const rect = card.getBoundingClientRect()
          return { card, width: rect.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth),
            height: rect.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - parseFloat(style.borderTopWidth) - parseFloat(style.borderBottomWidth) }
        })
        for (const { card, width, height } of measurements) remember(card, width, height)
      })
    }

    const resize = new ResizeObserver(entries => {
      for (const entry of entries) {
        const card = entry.target as HTMLElement
        const previous = sizes.get(card)
        const { width, height } = entry.contentRect
        if (previous && Math.abs(previous.width - width) > .5) {
          // A new column width must be laid out naturally before it is cached.
          card.removeAttribute('data-catalog-sized')
          sizes.delete(card)
          scheduleMeasurement()
        } else if (!previous || Math.abs(previous.height - height) > .5) {
          remember(card, width, height)
        }
      }
    })

    const sync = () => {
      for (const card of observed) {
        if (!catalog.contains(card)) {
          resize.unobserve(card)
          observed.delete(card)
        }
      }
      catalog.querySelectorAll<HTMLElement>(cards).forEach(card => {
        if (observed.has(card)) return
        observed.add(card)
        resize.observe(card)
      })
    }
    // Child-list changes cover lazy tabs, appended batches and filter results.
    // Attribute writes from measurement do not trigger this observer.
    const mutations = new MutationObserver(sync)
    mutations.observe(catalog, { childList: true, subtree: true })
    sync()

    return () => {
      mutations.disconnect()
      resize.disconnect()
      cancelAnimationFrame(frame)
      for (const card of observed) {
        card.removeAttribute('data-catalog-sized')
        card.style.removeProperty('--catalog-card-height')
      }
    }
  }, [anchor])
}
