import { useId } from 'react'
import type { WritingError } from '@/services/geminiAI'

export type WritingEdit = { start: number; end: number; error: WritingError }

export function locateWritingEdits(text: string, errors: WritingError[]): WritingEdit[] {
  const edits: WritingEdit[] = []
  for (const error of errors) {
    if (!error.original?.trim() || !error.corrected?.trim() || error.original === error.corrected) continue
    let start = text.indexOf(error.original)
    while (start >= 0 && edits.some(edit => start < edit.end && start + error.original.length > edit.start)) start = text.indexOf(error.original, start + 1)
    if (start >= 0) edits.push({ start, end: start + error.original.length, error })
  }
  return edits.sort((a, b) => a.start - b.start)
}

export default function WritingAnnotatedResponse({ text, edits, selected, onSelect, idPrefix }: {
  text: string; edits: WritingEdit[]; selected: number | null; onSelect: (index: number | null) => void; idPrefix: string
}) {
  const tooltipId = useId()
  let end = 0
  return <p className="assessment-annotated wr-annotated">{edits.map((edit, index) => {
    const before = text.slice(end, edit.start)
    end = edit.end
    return <span key={`${edit.start}-${edit.end}`}>{before}<span id={`${idPrefix}-edit-${index}`} className="assessment-edit wr-inline-edit" role="button" tabIndex={0}
      data-selected={selected === index || undefined} aria-pressed={selected === index} aria-controls={`${idPrefix}-correction-${index}`}
      aria-label={`${edit.error.original} → ${edit.error.corrected}. ${edit.error.explanation}`} title={edit.error.explanation}
      onFocus={() => onSelect(index)} onClick={() => onSelect(index)}
      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(selected === index ? null : index) } else if (event.key === 'Escape') { onSelect(null); event.currentTarget.blur() } }}
      aria-describedby={selected === index ? `${tooltipId}-${index}` : undefined}>
      <del>{edit.error.original}</del>{' '}<span className="wr-edit-arrow" aria-hidden="true">→</span>{' '}<ins>{edit.error.corrected}</ins><sup className="wr-edit-reference" aria-hidden="true">{index + 1}</sup>
      {selected === index && <span id={`${tooltipId}-${index}`} role="tooltip" className="writing-edit-reason wr-edit-tooltip">{edit.error.explanation}</span>}
    </span></span>
  })}{text.slice(end)}</p>
}
