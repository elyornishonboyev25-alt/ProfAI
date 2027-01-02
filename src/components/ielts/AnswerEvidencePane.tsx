import { useEffect, useMemo, useRef, type MouseEventHandler } from 'react'
import type { Question, Section } from '@/types/ieltsTypes'
import { sourceBlocks } from '@/utils/answerEvidence'
import { reviewSupport } from '@/utils/reviewSupport'

type Props = {
  section: Section
  question?: Question
  showAnswers: boolean
  showParagraphLabels?: boolean
  onClick?: MouseEventHandler<HTMLDivElement>
}

export default function AnswerEvidencePane({ section, question, showAnswers, showParagraphLabels, onClick }: Props) {
  const pane = useRef<HTMLDivElement>(null)
  // Stable text leaves keep personal notes intact when focus moves to another question.
  const body = useMemo(() => {
    const all = section.questions.flatMap(q => reviewSupport(section, q).ranges.map(range => ({
      ...range, id: q.id, number: q.number + (range.answerIndex ?? 0),
    })))
    return sourceBlocks(section).map((block, index) => {
      const ranges = all.filter(r => r.blockId === block.id)
      const boundaries = [...new Set([0, block.text.length, ...ranges.flatMap(r => [r.start, r.end])])].sort((a,b) => a-b)
      return <p key={block.id} className="review-paragraph">
        <b data-annotation-ignore="true">{showParagraphLabels !== false && block.label || index + 1}</b>{' '}
        {boundaries.slice(1).map((end, i) => {
          const start = boundaries[i]
          const hits = ranges.filter(r => r.start <= start && r.end >= end)
          const text = block.text.slice(start, end)
          if (!hits.length) return text
          const numbers = hits.filter(r => r.start === start && r.kind === 'answer').map(r => r.number)
          return <mark key={start} data-evidence-ids={hits.map(r => r.id).join(' ')}
            data-related={hits.every(r => r.kind === 'context')}>
            {!!numbers.length && <span data-question-number={[...new Set(numbers)].join(', ')} />}{text}</mark>
        })}
      </p>
    })
  }, [section, showParagraphLabels])
  useEffect(() => {
    const marks = Array.from(pane.current?.querySelectorAll<HTMLElement>('[data-evidence-ids]') ?? [])
    for (const mark of marks) delete mark.dataset.answerEvidence
    if (!showAnswers || !question) return
    const matches = marks.filter(mark => mark.dataset.evidenceIds?.split(' ').includes(question.id))
    for (const mark of matches) mark.dataset.answerEvidence = question.id
    matches[0]?.scrollIntoView?.({ block: 'center' })
  }, [question, showAnswers, body])
  return <div ref={pane} id="answer-evidence-pane" className="reading-pane reading-evidence-pane h-full overflow-y-auto p-5"
    data-reading-markable="1" data-show-evidence={showAnswers} onClick={onClick}>
    <h2 className="text-center font-bold mb-4">{section.title.replace(/^(?:Reading )?Passage \d+\s*:\s*/i, '')}</h2>
    {body}
  </div>
}
