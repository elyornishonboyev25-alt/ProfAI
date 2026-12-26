import { useLayoutEffect, type RefObject } from 'react'
import { accountStorageFor } from '@/utils/accountStorage'
import { resolveTextQuote } from '@/utils/textRanges'

type Mark = { start: number; end: number; text: string; type: 'highlight' | 'note'; group: string; note: string; prefix?: string; suffix?: string }

/** Store text coordinates, never HTML, so restored notes cannot inject markup. */
export function useReadingAnnotations(shell: RefObject<HTMLDivElement>, key: string, owner: string, active: boolean) {
  useLayoutEffect(() => {
    if (!active || !shell.current) return
    const storage = accountStorageFor(owner)
    const containers = Array.from(shell.current.querySelectorAll<HTMLElement>('[data-reading-markable="1"]'))
    let saved: Mark[][] = []
    try {
      const parsed: unknown = JSON.parse(storage.getItem(key) ?? '[]')
      saved = Array.isArray(parsed) ? parsed.map(marks => Array.isArray(marks) ? marks.filter((mark): mark is Mark =>
        mark && Number.isInteger(mark.start) && Number.isInteger(mark.end) && typeof mark.text === 'string' && mark.text.length > 0 &&
        (mark.type === 'highlight' || mark.type === 'note') && typeof mark.group === 'string' && typeof mark.note === 'string' &&
        (mark.prefix === undefined || typeof mark.prefix === 'string') && (mark.suffix === undefined || typeof mark.suffix === 'string')) : []) : []
    } catch { /* Optional annotations. */ }
    const unresolved: Mark[][] = containers.map(() => [])
    containers.forEach((container, index) => {
      if (container.querySelector('[data-reading-mark="1"]')) return
      for (const mark of saved[index] ?? []) {
        const range = resolveTextQuote(container, mark)
        if (!range) { unresolved[index].push(mark); continue }
        // Wrap each text fragment independently to preserve the React element tree.
        const walker = document.createTreeWalker(container, 4)
        const fragments: { node: Text; start: number; end: number }[] = []
        while (walker.nextNode()) {
          const node = walker.currentNode as Text
          if (node.parentElement?.closest('[data-annotation-ignore]')) continue
          if (!range.intersectsNode(node)) continue
          const start = node === range.startContainer ? range.startOffset : 0
          const end = node === range.endContainer ? range.endOffset : node.length
          if (end > start) fragments.push({ node, start, end })
        }
        for (const fragment of fragments) {
          const text = fragment.start ? fragment.node.splitText(fragment.start) : fragment.node
          if (fragment.end - fragment.start < text.length) text.splitText(fragment.end - fragment.start)
          const span = document.createElement('span')
          span.className = mark.type === 'note' ? 'ielts-note' : 'ielts-highlight ielts-highlight--primary'
          span.dataset.readingMark = '1'
          span.dataset.markType = mark.type
          span.dataset.markGroup = mark.group
          if (mark.type === 'note') { span.dataset.note = mark.note; span.title = `Note: ${mark.note}` }
          text.parentNode?.insertBefore(span, text)
          span.appendChild(text)
        }
      }
    })
    let scroll: { top: number; left: number }[] = []
    try { scroll = JSON.parse(storage.getItem(`${key}:scroll`) ?? '[]') } catch { /* Optional viewport cache. */ }
    containers.forEach((container, index) => {
      container.scrollTop = scroll[index]?.top ?? 0
      container.scrollLeft = scroll[index]?.left ?? 0
    })
    const saveScroll = () => {
      try { storage.setItem(`${key}:scroll`, JSON.stringify(containers.map(container => ({ top: container.scrollTop, left: container.scrollLeft })))) } catch { /* Keep the viewport usable. */ }
    }
    let scrollTimer: number | undefined
    const scheduleScroll = () => {
      window.clearTimeout(scrollTimer)
      scrollTimer = window.setTimeout(() => { saveScroll(); scrollTimer = undefined }, 200)
    }
    containers.forEach(container => container.addEventListener('scroll', scheduleScroll, { passive: true }))
    const save = () => {
      const marks = containers.map((container, index) => {
        const offsets = new Map<HTMLElement, { start: number; end: number }>()
        const walker = document.createTreeWalker(container, window.NodeFilter.SHOW_TEXT)
        const chunks: string[] = []
        let position = 0
        while (walker.nextNode()) {
          const leaf = walker.currentNode
          if (leaf.parentElement?.closest('[data-annotation-ignore]')) continue
          const content = leaf.textContent ?? ''
          chunks.push(content)
          let parent = leaf.parentElement
          while (parent && parent !== container) {
            if (parent.dataset.readingMark === '1') {
              const previous = offsets.get(parent)
              offsets.set(parent, { start: previous?.start ?? position, end: position + content.length })
            }
            parent = parent.parentElement
          }
          position += content.length
        }
        const text = chunks.join('')
        const visible = Array.from(offsets, ([node, offset]) => {
          return { ...offset, prefix: text.slice(Math.max(0, offset.start - 24), offset.start), suffix: text.slice(offset.end, offset.end + 24), text: text.slice(offset.start, offset.end), type: node.dataset.markType === 'note' ? 'note' : 'highlight', group: node.dataset.markGroup ?? '', note: node.dataset.note ?? '' }
        })
        return [...unresolved[index], ...visible]
      })
      try { storage.setItem(key, JSON.stringify(marks)) } catch { /* Keep marks visible. */ }
    }
    // Large passages can contain many marks. Keep storage/serialization out of
    // selection and paint, coalesce edits, and always flush before leaving.
    let saveTimer: number | undefined
    const scheduleSave = () => {
      window.clearTimeout(saveTimer)
      saveTimer = window.setTimeout(() => { saveTimer = undefined; save() }, 150)
    }
    const observer = new window.MutationObserver(scheduleSave)
    containers.forEach(container => observer.observe(container, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-note', 'data-mark-type'] }))
    const flush = () => {
      window.clearTimeout(saveTimer)
      saveTimer = undefined
      save()
      if (scrollTimer !== undefined) { window.clearTimeout(scrollTimer); saveScroll(); scrollTimer = undefined }
    }
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', flush)
    return () => {
      // Consume pending edits before switching to another section.
      if (observer.takeRecords().length || saveTimer !== undefined) {
        window.clearTimeout(saveTimer)
        save()
      }
      observer.disconnect()
      if (scrollTimer !== undefined) { window.clearTimeout(scrollTimer); saveScroll() }
      containers.forEach(container => container.removeEventListener('scroll', scheduleScroll))
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('beforeunload', flush)
    }
  }, [shell, key, owner, active])
}
