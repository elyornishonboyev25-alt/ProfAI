import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import ProgressiveCatalog, { CATALOG_BATCH_DELAY } from '@/components/catalog/ProgressiveCatalog'
import i18n from '@/i18n'

export async function run() {
  await i18n.changeLanguage('en')
  const originalObserver = globalThis.IntersectionObserver
  const originalHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')!
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { return this.matches('.tl-card') ? (this.dataset.card === '1' ? 700 : 340) : originalHeight.get!.call(this) } })
  const originalBounds = HTMLElement.prototype.getBoundingClientRect
  const originalScrollBy = window.scrollBy
  const originalMatchMedia = window.matchMedia
  const scrollCalls: ScrollToOptions[] = []
  window.scrollBy = ((options: ScrollToOptions) => { scrollCalls.push(options) }) as typeof window.scrollBy
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 200 })
  let boundsReads = 0
  HTMLElement.prototype.getBoundingClientRect = function () {
    boundsReads++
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
  let cardRenders = 0
  let cardBodyRenders = 0
  function CardBody({ value }: { value: number }) { cardBodyRenders++; return <>{value}</> }
  const cards = () => [...element.querySelectorAll('[data-card]')].map(card => Number(card.textContent))
  const wait = async () => act(async () => { await new Promise(resolve => setTimeout(resolve, CATALOG_BATCH_DELAY + 30)) })
  const render = async (key = 'all', values = items, columns = 3) => {
    await act(async () => root.render(<ProgressiveCatalog items={values} resetKey={key}>{shown => {
      cardRenders++
      return <div className="tl-grid" style={{ gridTemplateColumns: Array(columns).fill('280px').join(' ') }}>{shown.map(value => <article className="tl-card" data-card={value} key={value}><CardBody value={value} /></article>)}</div>
    }}</ProgressiveCatalog>))
  }
  const latestObserver = () => observers.filter(observer => observer.active).at(-1)!
  try {
    await render()
    assert.deepEqual(cards(), [1, 2, 3, 4, 5, 6], 'Desktop begins with exactly two grid rows')
    for (let i = 0; i < 50; i++) window.dispatchEvent(new window.WheelEvent('wheel', { deltaY: 10000, cancelable: true }))
    assert.equal(cards().length, 6, 'Wheel distance and event count do not reveal tests')
    const rendersBeforeScroll = cardRenders
    const bodiesBeforeBatch = cardBodyRenders
    const boundsBeforeScroll = boundsReads
    await act(async () => {
      for (let i = 0; i < 6; i++) {
        Object.defineProperty(window, 'scrollY', { configurable: true, value: i % 2 ? 200 : 0 })
        window.dispatchEvent(new Event('scroll'))
        await new Promise(resolve => setTimeout(resolve, 20))
      }
    })
    assert.equal(cardRenders, rendersBeforeScroll, 'Scrolling must never render the catalog card tree')
    assert.equal(boundsReads, boundsBeforeScroll, 'Wheel frames must not force catalog layout reads')
    await act(async () => { for (let i = 0; i < 30; i++) latestObserver().fire() })
    assert.equal(cardRenders, rendersBeforeScroll, 'Showing the loader reuses the existing card tree')
    assert.ok(CATALOG_BATCH_DELAY >= 2000 && CATALOG_BATCH_DELAY <= 3000, 'The requested loading duration is 2–3 seconds')
    assert.equal(element.querySelector('[data-catalog-stream]')?.getAttribute('aria-busy'), 'true')
    assert.match(element.querySelector('[role="status"]')?.textContent ?? '', /Loading tests/)
    assert.equal(element.querySelector('[data-catalog-skeleton]')?.getAttribute('aria-hidden'), 'true', 'Placeholder cards stay out of the accessibility tree')
    assert.equal((element.querySelector('.catalog-skeleton-card') as HTMLElement).style.height, '340px', 'Skeleton uses the last row layout height, without inheriting a tall first card or a scaled visual rectangle')
    assert.equal(element.querySelectorAll('.catalog-skeleton-card').length, 6, 'The next two desktop rows have skeleton placeholders')
    assert.equal(element.querySelectorAll('.catalog-stream-spinner').length, 1, 'Loading uses one compact spinner')
    assert.equal(element.querySelectorAll('.catalog-stream-dots, .catalog-stream-status small').length, 0, 'The old loading capsule and counter are removed')
    assert.equal(cards().length, 6, 'The loader appears before the next rows')
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 1000)) })
    assert.equal(cards().length, 6, 'The loader stays visible beyond the first second')
    await wait()
    assert.deepEqual(cards(), items.slice(0, 12), 'An observer storm schedules just one two-row batch')
    assert.equal(element.querySelector('[data-catalog-skeleton]'), null, 'Real tests replace their placeholders')
    assert.equal(cardBodyRenders, bodiesBeforeBatch + 6, 'Appending a batch renders only the new cards')
    const bodiesBeforeRefresh = cardBodyRenders
    await render()
    assert.equal(cardBodyRenders, bodiesBeforeRefresh + 12, 'A refreshed renderer still updates existing cards and callbacks')
    await render('last-batch', items.slice(0, 7))
    await act(async () => latestObserver().fire())
    assert.equal(element.querySelectorAll('.catalog-skeleton-card').length, 1, 'The final partial batch reserves only the remaining test')
    await render('search', [31, 32, 33])
    await wait()
    assert.deepEqual(cards(), [31, 32, 33], 'A pending old batch cannot populate a new search')
    assert.equal(element.querySelector('[data-catalog-stream]')?.getAttribute('aria-busy'), 'false')
    assert.equal(element.querySelector('[data-catalog-skeleton]'), null, 'A new search removes stale placeholders immediately')
    await render()
    assert.equal(cards().length, 6, 'Returning to a prior filter starts a fresh window')
    await render('resize-pending')
    await act(async () => latestObserver().fire())
    await render('resize-pending', items, 1)
    await act(async () => window.dispatchEvent(new Event('resize')))
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)) })
    assert.equal(element.querySelectorAll('.catalog-skeleton-card').length, 2, 'Resizing a pending load updates the reserved rows')
    await wait()
    assert.deepEqual(cards(), [1, 2, 3, 4], 'A pending desktop batch finishes as two mobile rows after resize')
    await render('mobile', items, 1)
    await act(async () => window.dispatchEvent(new Event('resize')))
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)) })
    assert.deepEqual(cards(), [1, 2], 'The measured single-column layout begins with two cards')
    const button = element.querySelector<HTMLButtonElement>('[data-catalog-sentinel] button')!
    await act(async () => button.click())
    assert.equal(element.querySelectorAll('.catalog-skeleton-card').length, 2, 'Mobile placeholders follow the one-column layout')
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
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', originalHeight)
    HTMLElement.prototype.getBoundingClientRect = originalBounds
    window.scrollBy = originalScrollBy
    window.matchMedia = originalMatchMedia
  }
}
