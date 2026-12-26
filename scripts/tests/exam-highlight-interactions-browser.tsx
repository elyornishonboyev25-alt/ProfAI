import React from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { MemoryRouter } from 'react-router-dom'
import '../../src/i18n'
import '../../src/styles/midnight-navy.css'
import SATTextHighlights from '../../src/components/sat/SATTextHighlights'
import IELTSReadingInterface from '../../src/components/IELTSReadingInterface'
import { resolveIeltsTestById } from '../../src/utils/ieltsTestCatalog'
import { textRange } from '../../src/utils/textRanges'
import type { HighlightStroke } from '../../src/features/sat/practiceTest4'

let root: Root | undefined
const wait = () => new Promise(resolve => setTimeout(resolve, 100))
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

export function mountExamHighlights(kind: 'sat' | 'ielts') {
  root?.unmount()
  root = createRoot(document.getElementById('root')!)
  localStorage.clear()
  if (kind === 'sat') {
    let strokes: HighlightStroke[] = []
    const render = () => flushSync(() => root!.render(<main id="highlight-workspace" style={{ background: '#f1f5fc', padding: 20, height: '100dvh', overflow: 'auto' }}>
      <h1 style={{ color: '#152236', font: '700 22px Arial', marginBottom: 20 }}>SAT · Reading and Writing</h1>
      <SATTextHighlights strokes={strokes} onChange={next => { strokes = next; render() }}>
        <article style={{ maxWidth: 720, font: '20px/1.8 Georgia', margin: 'auto' }}>
          <p data-sat-highlight-block="context">Careful observation helps researchers discover patterns. A repeated observation can reveal a useful connection between the evidence and an explanation. Highlight the evidence that supports the main idea.</p>
          <p data-sat-highlight-block="task" style={{ marginTop: 30 }}>Which finding provides the strongest support for this explanation?</p>
          <button type="button" style={{ marginTop: 30, padding: 16, border: '1px solid #152236', borderRadius: 12 }}><span data-sat-highlight-block="choice-A">Repeated observations provide reliable evidence.</span></button>
        </article>
      </SATTextHighlights>
    </main>))
    render()
  } else {
    const source = resolveIeltsTestById('ielts-reading-full-vol26')!
    const test = { ...source, sections: [source.sections[0]] }
    flushSync(() => root!.render(<MemoryRouter><IELTSReadingInterface test={test} launchPreset={{ mode: 'simulation' }}
      onComplete={() => { throw new Error('Highlighting must never submit the test') }} onExit={() => {}} /></MemoryRouter>))
  }
}

export async function exerciseExamHighlights(kind: 'sat' | 'ielts') {
  await wait()
  const block = document.querySelector<HTMLElement>(kind === 'sat' ? '[data-sat-highlight-block="context"]' : '#reading-passage-pane .ielts-reading-prose')!
  const tools = kind === 'sat' ? '[data-sat-highlight-menu]' : '[data-reading-selection-toolbar]'
  const marks = kind === 'sat' ? '[data-sat-highlight-id]' : '.ielts-highlight'
  check(block, `${kind}: passage is mounted`)
  const source = block.textContent
  const select = (start: number, end: number) => {
    const selection = window.getSelection()!
    selection.removeAllRanges()
    selection.addRange(textRange(block, start, end)!)
    document.dispatchEvent(new Event('selectionchange'))
  }
  block.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true, button: 0 }))
  block.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))
  select(10, 35)
  await wait()
  check(!document.querySelector(tools), `${kind}: tools stay closed while dragging`)
  document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, isPrimary: true, button: 0 }))
  document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
  await wait()
  const toolbar = document.querySelector<HTMLElement>(tools)!
  check(toolbar, `${kind}: releasing the selection shows tools`)
  if (document.fullscreenElement) check(document.fullscreenElement.contains(toolbar), `${kind}: tools belong to the actual fullscreen element`)
  const rect = toolbar.getBoundingClientRect()
  check(rect.left >= 7 && rect.top >= 7 && rect.right <= innerWidth - 7 && rect.bottom <= innerHeight - 7,
    `${kind}: tools stay inside ${innerWidth}x${innerHeight}: ${JSON.stringify(rect)}`)
  for (const button of toolbar.querySelectorAll('button')) check(button.getBoundingClientRect().height >= 44, `${kind}: comfortable touch targets`)
  const first = toolbar.querySelector<HTMLButtonElement>('button')!
  first.focus({ preventScroll: true })
  first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  check(document.activeElement !== first, `${kind}: arrow keys navigate toolbar controls`)
  first.click()
  await wait()
  check(document.querySelector(marks), `${kind}: selected text is highlighted`)
  check(!document.querySelector(tools), `${kind}: applying is immediate, without an exiting toolbar`)
  check(block.textContent === source, `${kind}: applying preserves source text`)
  // Keyboard/mobile selection handles can extend an existing range without a new pointerdown.
  select(15, 45)
  await wait()
  check(document.querySelector(tools), `${kind}: selection handles can extend across existing highlights`)
  document.querySelector<HTMLButtonElement>(`${tools} button`)!.click()
  await wait()
  check(block.textContent === source, `${kind}: overlapping highlights preserve source text`)
  window.getSelection()?.removeAllRanges()
  const mark = document.querySelector<HTMLElement>(marks)!
  mark.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await wait()
  const remove = document.querySelector<HTMLButtonElement>(kind === 'sat' ? '[data-sat-highlight-menu] button' : '[data-reading-mark-toolbar] button')!
  check(remove, `${kind}: a saved highlight opens removal tools`)
  if (document.fullscreenElement) check(document.fullscreenElement.contains(remove), `${kind}: removal works in fullscreen`)
  remove.click()
  await wait()
  check(block.textContent === source, `${kind}: removal preserves source text`)
  select(50, 70)
  await wait()
  check(document.querySelector(tools), `${kind}: tools reopen after removal`)
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await wait()
  check(!document.querySelector(tools), `${kind}: Escape dismisses tools`)
  select(50, 70)
  await wait()
  return 'PASS'
}

export function disposeExamHighlights() { root?.unmount(); root = undefined }

/** A scroll burst must share one layout pass and retain the native paint ranges. */
export async function checkHighlightScrollPerformance() {
  disposeExamHighlights()
  root = createRoot(document.getElementById('root')!)
  const sentence = 'Careful research supports the evidence. '
  const text = sentence.repeat(120)
  const strokes: HighlightStroke[] = Array.from({ length: 120 }, (_, index) => ({
    id: `stress-${index}`, color: 'rgba(56,189,248,0.40)', width: 0, points: [],
    textRange: { block: 'context', start: index * sentence.length, end: index * sentence.length + 16, text: sentence.slice(0, 16) },
  }))
  const render = () => flushSync(() => root!.render(<SATTextHighlights strokes={strokes}>
    <div data-sat-highlight-block="context" style={{ width: 600, height: 300, overflow: 'auto', font: '20px/1.8 Georgia' }}>{text}</div>
  </SATTextHighlights>))
  render()
  await wait()
  const savedPaint = new Map(window.CSS.highlights)
  check(savedPaint.size === strokes.length, 'All 120 highlights use native text ranges')
  let layoutReads = 0
  const original = Range.prototype.getClientRects
  Range.prototype.getClientRects = function () { layoutReads++; return original.call(this) }
  try {
    render()
    const block = document.querySelector<HTMLElement>('[data-sat-highlight-block]')!
    block.scrollTop = 100
    for (let index = 0; index < 90; index++) block.dispatchEvent(new Event('scroll'))
    await wait()
    check(layoutReads <= strokes.length * 4, `Scroll measurements are coalesced (${layoutReads} reads for 90 events)`)
    check([...savedPaint].every(([name, paint]) => window.CSS.highlights.get(name) === paint), 'Scrolling and parent rerenders retain native paint objects')
    return { highlights: strokes.length, scrollEvents: 90, layoutReads }
  } finally { Range.prototype.getClientRects = original; disposeExamHighlights() }
}
