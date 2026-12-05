import { useEffect, useMemo, useRef, useState } from 'react'
import { useCopy } from '@/i18n/interface'
import type { Section } from '@/types/ieltsTypes'
import type { ListeningTranscript } from '@/types/listeningTranscript'
import { loadListeningTranscript, transcriptHighlights } from '@/utils/listeningTranscript'
import { formatCorrectAnswer } from '@/utils/readingReview'
import { getQuestionSlotCount } from '@/utils/ieltsQuestionSlots'
import '@/styles/listening-transcript.css'

type Props = { section: Section; audioUrl?: string; focusedQuestionId?: string; onQuestionFocus?: (questionId: string) => void }

export default function ListeningTranscriptPane({ section, audioUrl, focusedQuestionId, onQuestionFocus }: Props) {
  const { c } = useCopy()
  const recordingSection = useMemo(() => audioUrl ? { ...section, audioUrl } : section, [section, audioUrl])
  const [loaded, setLoaded] = useState<{ sectionId: string; audioUrl: string | undefined; transcript: ListeningTranscript | null } | null>(null)
  const pane = useRef<HTMLElement>(null)
  useEffect(() => {
    let active = true
    void loadListeningTranscript(recordingSection).then(transcript => { if (active) setLoaded({ sectionId: recordingSection.id, audioUrl: recordingSection.audioUrl, transcript }) })
    return () => { active = false }
  }, [recordingSection])
  const current = loaded?.sectionId === section.id && loaded.audioUrl === recordingSection.audioUrl ? loaded : null
  const questions = new Map(section.questions.map(question => [question.id, question]))
  useEffect(() => {
    if (!focusedQuestionId) return
    const highlight = [...(pane.current?.querySelectorAll<HTMLElement>('[data-transcript-questions]') ?? [])]
      .find(element => element.dataset.transcriptQuestions?.split(' ').includes(focusedQuestionId))
    highlight?.scrollIntoView({ block: 'center' })
  }, [focusedQuestionId, current])

  return <aside ref={pane} className="listening-transcript reading-pane" aria-label={c('Listening transcript')}>
    <header className="listening-transcript-header">
      <h2>{c('Listening transcript')}</h2>
      <p>{section.partLabel} · {current?.transcript?.title ?? section.title}</p>
      <span>{c('Highlighted passages explain the correct answers.')}</span>
    </header>
    {!current ? <p className="listening-transcript-notice" role="status">{c('Loading transcript…')}</p>
      : !current.transcript ? <p className="listening-transcript-notice">{c('A verified transcript is not available for this recording yet.')}</p>
        : <>
          <div className="listening-transcript-turns">
            {current.transcript.turns.map((turn, index) => <section className="listening-transcript-turn" key={`${index}-${turn.speaker}`}>
              <h3>{turn.speaker}</h3>
              <p>{transcriptHighlights(turn.text, turn.evidence).map(segment => segment.questionIds.length
                ? <mark key={segment.start} data-transcript-questions={segment.questionIds.join(' ')} data-focused={segment.questionIds.includes(focusedQuestionId ?? '')}>{segment.text}</mark>
                : <span key={segment.start}>{segment.text}</span>)}</p>
              {turn.evidence.length > 0 && <div className="listening-transcript-evidence" aria-label={c('Answer evidence')}>
                {[...new Set(turn.evidence.flatMap(item => item.questionIds))].map(id => {
                  const question = questions.get(id)!
                  const numbers = Array.from({ length: getQuestionSlotCount(question) }, (_, offset) => question.number + offset)
                  const range = numbers.length === 1 ? String(numbers[0]) : `${numbers[0]}–${numbers[numbers.length - 1]}`
                  return <button key={id} type="button" aria-current={id === focusedQuestionId ? 'true' : undefined} onClick={() => onQuestionFocus?.(id)}>
                    <strong>{c(numbers.length === 1 ? 'Question {{value1}}' : 'Questions {{value1}}', { value1: range })}</strong>
                    <span>{formatCorrectAnswer(question.correctAnswer)}</span>
                  </button>
                })}
              </div>}
            </section>)}
          </div>
          <footer className="listening-transcript-source">{c('Source')}: {current.transcript.source.url
            ? <a href={current.transcript.source.url} target="_blank" rel="noreferrer">{current.transcript.source.label}</a>
            : current.transcript.source.label}</footer>
        </>}
  </aside>
}
