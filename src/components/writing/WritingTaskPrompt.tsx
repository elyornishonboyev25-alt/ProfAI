import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Highlighter, NotebookPen, Trash2 } from 'lucide-react'
import type { WritingTask } from '@/data/writingTestData'
import AnnotationToolbar from '../common/AnnotationToolbar'
import { useCopy } from '@/i18n/interface'

export type PromptMark = { start: number; end: number; quote: string; note?: string }
export const PromptTools = createContext<{
  marks: PromptMark[]
  update: (marks: PromptMark[]) => void
  edit: (start: number) => void
} | null>(null)

export default function WritingTaskPrompt({ task }: { task: WritingTask }) {
  const { c } = useCopy()
  const tools = useContext(PromptTools)
  const root = useRef<HTMLElement>(null)
  const [selection, setSelection] = useState<{ mark: PromptMark; anchor: DOMRect; existing?: boolean }>()
  const marks = tools?.marks ?? []
  const essay = task.taskType === 'task2'
  const paragraphs = [
    essay && !/^Write about the following/i.test(task.promptLead ?? task.prompt) ? 'Write about the following topic:' : '',
    task.promptLead ?? task.prompt,
    task.promptQuestion,
    task.instructions?.replace(/\s*Write at least \d+ words\.?$/i, ''),
  ]
  useEffect(() => {
    const clear = () => setSelection(undefined)
    const outside = (event: Event) => {
      if (!(event.target as Element)?.closest?.('.exam-annotation-toolbar, .writing-prompt-card mark')) clear()
    }
    const capture = () => {
      const selected = window.getSelection()
      if (!root.current || !selected?.rangeCount || selected.isCollapsed) return
      const range = selected.getRangeAt(0)
      if (!root.current.contains(range.commonAncestorContainer) || !range.toString().trim()) return
      const before = document.createRange()
      before.selectNodeContents(root.current)
      before.setEnd(range.startContainer, range.startOffset)
      const start = before.toString().length
      const quote = range.toString()
      setSelection({ mark: { start, end: start + quote.length, quote }, anchor: range.getBoundingClientRect() })
    }
    document.addEventListener('selectionchange', capture)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('scroll', clear, true)
    return () => {
      document.removeEventListener('selectionchange', capture)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('scroll', clear, true)
    }
  }, [task.id])

  function apply(mode: 'highlight' | 'note' | 'remove') {
    if (!tools || !selection) return
    const { mark } = selection
    const next = marks.filter(m => m.end <= mark.start || m.start >= mark.end)
    if (mode !== 'remove') next.push(mode === 'note' ? { ...mark, note: mark.note ?? '' } : mark)
    tools.update(next.sort((a,b) => a.start - b.start))
    window.getSelection()?.removeAllRanges()
    setSelection(undefined)
    if (mode === 'note') tools.edit(mark.start)
  }

  function renderText(text: string, offset: number) {
    const pieces: ReactNode[] = []
    let cursor = 0
    for (const m of marks) {
      if (m.end <= offset || m.start >= offset + text.length) continue
      const start = Math.max(0, m.start - offset)
      const end = m.end - offset
      pieces.push(text.slice(cursor, start), <mark key={m.start} role="button" tabIndex={0}
        className={m.note === undefined ? 'ielts-highlight' : 'ielts-note'} title={m.note}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') e.currentTarget.click() }}
        onClick={e => { if (window.getSelection()?.isCollapsed) setSelection({ mark:m, anchor:e.currentTarget.getBoundingClientRect(), existing:true }) }}>
        {text.slice(start, end)}</mark>)
      cursor = end
    }
    return [...pieces, text.slice(cursor)]
  }
  return <article ref={root} className="writing-exam-card writing-prompt-card">
    {paragraphs.map((text, i) => text && <p key={i} className={i === 1 || i === 2 || !essay ? 'exam-statement' : ''}>
      {renderText(text, paragraphs.slice(0, i).join('').length)}</p>)}
    {selection && tools && <AnnotationToolbar className="ielts-text-tools flex" anchor={selection.anchor}
      aria-label={c('Text tools')} onClose={() => setSelection(undefined)}>
      {selection.existing
        ? <button type="button" onClick={() => apply('remove')}><Trash2/>{c('Remove')}</button>
        : <button type="button" onClick={() => apply('highlight')}><Highlighter/>{c('Highlight')}</button>}
      <button type="button" onClick={() => apply('note')}><NotebookPen/>{c('Note')}</button>
    </AnnotationToolbar>}
  </article>
}
