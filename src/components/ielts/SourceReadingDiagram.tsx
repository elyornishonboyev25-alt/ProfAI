import type { ChangeEvent, ReactNode } from 'react'
import type { Question } from '@/types/ieltsTypes'
import { formatCorrectAnswer } from '@/utils/readingReview'
import outlines from '@/data/cambridge1ReadingDiagrams.json'
import '@/styles/cambridge-reading-diagrams.css'

type Diagram = {
  width: number; height: number; path: string; grayPath: string
  points: { number: number; x: number; y: number; width: number }[]
}
const diagrams: Record<string, Diagram> = outlines
const titles: Record<string, string> = {
  beehive: 'A beehive', corpus: 'Spoken Corpus and Language Activator',
  ribbon: 'Corning’s ribbon machine', iron: 'Moulex iron — pictures 1–4',
}

export function sourceReadingDiagramNumbers(key: string) {
  return diagrams[key]?.points.map(point => point.number)
}

type Props = {
  diagram: string
  questions: Question[]
  answers: Record<string, unknown>
  onAnswer: (id: string, value: string | string[]) => void
  onQuestionFocus?: (id: string) => void
  renderFlag?: (question: Question) => ReactNode
  review?: boolean
  showCorrectAnswers?: boolean
  reviewQuestions?: Map<string, { status: 'correct' | 'incorrect' | 'skipped'; correctAnswer: string | string[] }>
}

/** Source ink is traced to native SVG paths, including its original typography.
 * The displayed drawing contains no raster image, network asset or decoder.
 * Coordinates use a 900-unit canvas; only numbered answer gaps are cleared.
 */
export default function SourceReadingDiagram({ diagram: key, questions, answers, onAnswer, onQuestionFocus, renderFlag, review, showCorrectAnswers, reviewQuestions }: Props) {
  const diagram = diagrams[key]
  if (!diagram) return null
  const height = diagram.height / diagram.width * 900
  return <figure className="cambridge-reading-diagram" data-reading-diagram={key}>
    <div className="cambridge-reading-diagram-scroll" tabIndex={0} aria-label={`${titles[key]}. Scroll horizontally on small screens.`}>
      <div className="cambridge-reading-diagram-canvas" style={{ aspectRatio: `${diagram.width} / ${diagram.height}` }}>
        <svg viewBox={`0 0 ${diagram.width} ${diagram.height}`} xmlns="http://www.w3.org/2000/svg" role="img" aria-label={titles[key]}>
          <path d={diagram.grayPath} fill="#ccc" fillRule="evenodd" />
          <path d={diagram.path} fill="currentColor" fillRule="evenodd" />
        </svg>
        {diagram.points.map(point => {
          const question = questions.find(q => q.number === point.number)
          if (!question) return null
          const status = review && showCorrectAnswers ? reviewQuestions?.get(question.id)?.status : undefined
          const common = { id: `question-card-${question.id}`, 'aria-label': `Question ${question.number}: ${question.text}`, 'data-source-question': question.id,
            'data-review-status': status, disabled: review, value: String(answers[question.id] ?? ''),
            onFocus: () => onQuestionFocus?.(question.id), onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { if (!review) onAnswer(question.id, event.target.value) } }
          return <div key={question.id} className="cambridge-reading-diagram-answer" data-diagram-answer={question.number} data-source-row={question.id}
            style={{ left: `${point.x/9}%`, top: `${point.y/height*100}%`, width: `${point.width/9}%` }}>
            <label htmlFor={common.id}>{question.number}</label>
            {question.options ? <select {...common}><option value="">Choose</option>{question.options.map(option => <option key={option} value={option[0]}>{option}</option>)}</select> : <input {...common} type="text" autoComplete="off" spellCheck={false} />}
            {!review && renderFlag?.(question)}
          </div>
        })}
      </div>
    </div>
    {review && showCorrectAnswers && <figcaption className="cambridge-reading-diagram-feedback">
      {diagram.points.map(point => {
        const question = questions.find(q => q.number === point.number)
        return question ? <p key={question.id} data-source-feedback={question.id}><b>{question.number}</b> Correct: {formatCorrectAnswer(question.correctAnswer)}</p> : null
      })}
    </figcaption>}
  </figure>
}
