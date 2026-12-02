import assert from 'node:assert/strict'
import { act, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { useCatalogCardRendering } from '@/hooks/useCatalogCardRendering'

export async function run() {
  const observers: FakeResizeObserver[] = []
  class FakeResizeObserver {
    targets = new Set<Element>()
    constructor(private callback: ResizeObserverCallback) { observers.push(this) }
    observe(target: Element) { this.targets.add(target) }
    unobserve(target: Element) { this.targets.delete(target) }
    disconnect() { this.targets.clear() }
    measure(target: Element, width: number, height: number) {
      this.callback([{ target, contentRect: { width, height } } as ResizeObserverEntry], this as unknown as ResizeObserver)
    }
  }
  const originalResize = globalThis.ResizeObserver
  const originalMutation = globalThis.MutationObserver
  const originalCss = globalThis.CSS
  const originalBounds = HTMLElement.prototype.getBoundingClientRect
  globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver
  globalThis.MutationObserver = window.MutationObserver
  globalThis.CSS = { supports: () => true } as unknown as typeof CSS
  HTMLElement.prototype.getBoundingClientRect = () => ({ width: 240, height: 520 } as DOMRect)

  function Catalog({ count }: { count: number }) {
    const anchor = useRef<HTMLDivElement>(null)
    useCatalogCardRendering(anchor)
    return <main className="tl-page"><div ref={anchor} />{Array.from({ length: count }, (_, i) =>
      <article className="tl-card" key={i} style={{ padding: 10, border: '1px solid' }}>Saved results {i}</article>)}</main>
  }
  const root = createRoot(document.getElementById('root')!)
  try {
    await act(async () => root.render(<Catalog count={2} />))
    const observer = observers[0]
    const card = document.querySelector<HTMLElement>('.tl-card')!
    assert.equal(observer.targets.size, 2)
    assert.equal(card.hasAttribute('data-catalog-sized'), false, 'Never estimate the first render')
    observer.measure(card, 300, 412.5)
    assert.equal(card.style.getPropertyValue('--catalog-card-height'), '412.5px', 'Cache the real content-box height')
    assert.equal(card.hasAttribute('data-catalog-sized'), true)
    observer.measure(card, 300, 650)
    assert.equal(card.style.getPropertyValue('--catalog-card-height'), '650px', 'Saved result changes update the cache')
    observer.measure(card, 218, 650)
    assert.equal(card.hasAttribute('data-catalog-sized'), false, 'Column changes invalidate the old height')
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 40)) })
    assert.equal(card.style.getPropertyValue('--catalog-card-height'), '498px', 'Remeasure natural geometry including padding and border')
    await act(async () => root.render(<Catalog count={5} />))
    assert.equal(observer.targets.size, 5, 'New batches join the observer')
    await act(async () => root.render(<Catalog count={1} />))
    assert.equal(observer.targets.size, 1, 'Filtered cards release observers')
    observer.measure(card, 200, 498)
    await act(async () => root.unmount())
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 40)) })
    assert.equal(observer.targets.size, 0)
    assert.equal(card.hasAttribute('data-catalog-sized'), false, 'Navigation cleans measured state and pending frames')
    console.log('PASS: real card heights, result updates, responsive remeasurement, appended batches, filters and cleanup')
  } finally {
    globalThis.ResizeObserver = originalResize
    globalThis.MutationObserver = originalMutation
    globalThis.CSS = originalCss
    HTMLElement.prototype.getBoundingClientRect = originalBounds
  }
}
