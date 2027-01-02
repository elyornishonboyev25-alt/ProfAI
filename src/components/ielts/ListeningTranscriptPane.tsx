import { useReadingAnnotations } from '@/hooks/useReadingAnnotations'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useCopy } from '@/i18n/interface'
import type { Section } from '@/types/ieltsTypes'
import type { ListeningTranscript } from '@/types/listeningTranscript'
import { loadListeningTranscript, transcriptHighlights } from '@/utils/listeningTranscript'
import { formatCorrectAnswer } from '@/utils/readingReview'
import { getQuestionSlotCount } from '@/utils/ieltsQuestionSlots'
import '@/styles/listening-transcript.css'

type Props = {
  annotationKey?: string
  owner?: string
  onMarkClick?: React.MouseEventHandler<HTMLDivElement>
  section: Section
  audioUrl?: string
  focusedQuestionId?: string
  onQuestionFocus?: (questionId: string) => void
  playbackSeconds?: number
  onSeek?: (seconds: number) => void
}

function timestamp(seconds: number) {
  const whole = Math.floor(seconds)
  return [Math.floor(whole / 60), whole % 60].map(value => String(value).padStart(2, '0')).join(':')
}

export default function ListeningTranscriptPane({ annotationKey, owner, onMarkClick, section, audioUrl, focusedQuestionId, onQuestionFocus, playbackSeconds, onSeek }: Props) {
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
  const annotationRoot = useRef<HTMLDivElement>(null)
  useReadingAnnotations(annotationRoot, annotationKey ?? '', owner ?? 'guest', Boolean(current?.transcript && annotationKey))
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
      {current?.transcript?.status === 'audio-derived'
        ? <span>{c('Transcribed from the recording. Select a timestamp to listen from there.')}</span>
        : current?.transcript && <span>{c('Highlighted passages explain the correct answers.')}</span>}
      {current?.transcript?.coverage === 'excerpt' && <p className="listening-transcript-notice">
        {c('The source recording cuts off during this part. This transcript covers the available audio.')}
      </p>}
    </header>
    {!current ? <p className="listening-transcript-notice" role="status">{c('Loading transcript…')}</p>
      : !current.transcript ? <p className="listening-transcript-notice">{c('A verified transcript is not available for this recording yet.')}</p>
        : <>
          <div ref={annotationRoot}><div className="listening-transcript-turns" data-reading-markable="1" onClick={onMarkClick}>
            {current.transcript.turns.map((turn, index) => <section className="listening-transcript-turn" key={index}
              data-playing={playbackSeconds !== undefined && turn.startSeconds !== undefined && turn.endSeconds !== undefined
                && playbackSeconds >= turn.startSeconds && playbackSeconds < turn.endSeconds}>
              {(turn.speaker || turn.startSeconds !== undefined) && <div className="listening-transcript-turn-header">
                {turn.startSeconds !== undefined && onSeek && <button type="button" className="listening-transcript-time"
                  aria-label={c('Play from {{value1}}', { value1: timestamp(turn.startSeconds) })}
                  onClick={() => onSeek(turn.startSeconds!)}>{timestamp(turn.startSeconds)}</button>}
                {turn.speaker && <h3>{turn.speaker}</h3>}
              </div>}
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
          </div><footer className="listening-transcript-source">{c('Source')}: {current.transcript.source.url
            ? <a href={current.transcript.source.url} target="_blank" rel="noreferrer">{current.transcript.source.label}</a>
            : current.transcript.source.label}</footer>
        </>}
  </aside>
}
