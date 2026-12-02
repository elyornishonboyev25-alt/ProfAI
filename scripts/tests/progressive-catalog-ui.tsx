import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import ProgressiveCatalog, { CATALOG_BATCH_DELAY } from '@/components/catalog/ProgressiveCatalog'
import i18n from '@/i18n'

export async function run() {
  await i18n.changeLanguage('en')
  const originalObserver = globalThis.IntersectionObserver
  const originalBounds = HTMLElement.prototype.getBoundingClientRect
  const originalScrollBy = window.scrollBy
  const originalMatchMedia = window.matchMedia
  const scrollCalls: ScrollToOptions[] = []
  window.scrollBy = ((options: ScrollToOptions) => { scrollCalls.push(options) }) as typeof window.scrollBy
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 200 })
  HTMLElement.prototype.getBoundingClientRect = function () {
    return { x: 0, y: 100, top: 100, left: 0, right: 900, bottom: 2100, width: 900, height: 2000, toJSON() {} }
  }
  const observers: FakeObserver[] = []
  class FakeObserver {
    active = true
    constructor(private callback: IntersectionObserverCallback) { observers.push(this) }
    observe() {}
    unobserve() {}
    disconnect() { this.active = false }
    fire() { this.callback([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver) }
  }
  globalThis.IntersectionObserver = FakeObserver as unknown as typeof IntersectionObserver
  const element = document.getElementById('root')!
  const root = createRoot(element)
  const items = Array.from({ length: 40 }, (_, i) => i + 1)
  const cards = () => [...element.querySelectorAll('[data-card]')].map(card => Number(card.textContent))
  const wait = async () => act(async () => { await new Promise(resolve => setTimeout(resolve, CATALOG_BATCH_DELAY + 30)) })
  const render = async (key = 'all', values = items, columns = 3) => {
    await act(async () => root.render(<ProgressiveCatalog items={values} resetKey={key}>{shown => <div className="tl-grid" style={{ gridTemplateColumns: Array(columns).fill('280px').join(' ') }}>{shown.map(value => <article data-card key={value}>{value}</article>)}</div>}</ProgressiveCatalog>))
  }
  const latestObserver = () => observers.filter(observer => observer.active).at(-1)!
  try {
    await render()
    assert.deepEqual(cards(), [1, 2, 3, 4, 5, 6], 'Desktop begins with exactly two grid rows')
    for (let i = 0; i < 50; i++) window.dispatchEvent(new window.WheelEvent('wheel', { deltaY: 10000, cancelable: true }))
    assert.equal(cards().length, 6, 'Wheel distance and event count do not reveal tests')
    await act(async () => { for (let i = 0; i < 30; i++) latestObserver().fire() })
    assert.equal(element.querySelector('[data-catalog-stream]')?.getAttribute('aria-busy'), 'true')
    assert.match(element.querySelector('[role="status"]')?.textContent ?? '', /Loading tests/)
    assert.equal(cards().length, 6, 'The loader appears before the next rows')
    await wait()
    assert.deepEqual(cards(), items.slice(0, 12), 'An observer storm schedules just one two-row batch')
    await act(async () => latestObserver().fire())
    await render('search', [31, 32, 33])
    await wait()
    assert.deepEqual(cards(), [31, 32, 33], 'A pending old batch cannot populate a new search')
    assert.equal(element.querySelector('[data-catalog-stream]')?.getAttribute('aria-busy'), 'false')
    await render()
    assert.equal(cards().length, 6, 'Returning to a prior filter starts a fresh window')
    await render('mobile', items, 1)
    await act(async () => window.dispatchEvent(new Event('resize')))
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)) })
    assert.deepEqual(cards(), [1, 2], 'The measured single-column layout begins with two cards')
    const button = element.querySelector<HTMLButtonElement>('[data-catalog-sentinel] button')!
    await act(async () => button.click())
    await wait()
    assert.deepEqual(cards(), [1, 2, 3, 4], 'The keyboard-accessible fallback adds two mobile rows')
    const up = document.querySelector<HTMLButtonElement>('[aria-label="Scroll up"]')!
    const down = document.querySelector<HTMLButtonElement>('[aria-label="Scroll down"]')!
    await act(async () => { up.click(); down.click() })
    assert.ok(scrollCalls[0].top! < 0 && scrollCalls[1].top! > 0)
    assert.equal(scrollCalls[0].behavior, 'auto', 'Reduced motion disables animated scrolling')
    window.matchMedia = ((query: string) => ({ ...originalMatchMedia(query), matches: false })) as typeof window.matchMedia
    await act(async () => down.click())
    assert.equal(scrollCalls.at(-1)?.behavior, 'smooth', 'Default controls animate scrolling in either direction')
    await act(async () => latestObserver().fire())
    await act(async () => root.unmount())
    await wait()
    assert.equal(observers.filter(observer => observer.active).length, 0, 'Navigation disconnects all observers and pending work')
    console.log('PASS: two measured rows, bounded loading under rapid scrolling, search cancellation, mobile batches, accessible scroll controls, reduced motion and cleanup')
  } finally {
    globalThis.IntersectionObserver = originalObserver
    HTMLElement.prototype.getBoundingClientRect = originalBounds
    window.scrollBy = originalScrollBy
    window.matchMedia = originalMatchMedia
  }
}
