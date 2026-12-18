import type { ListeningTranscript } from '@/types/listeningTranscript'
import type { Section } from '@/types/ieltsTypes'

const bank = new Map<string, Promise<ListeningTranscript | null>>()

/** Check quotes as offsets into the real text, never synthesize answer evidence. */
export function validListeningTranscript(value: unknown, section: Section): value is ListeningTranscript {
  if (!value || typeof value !== 'object') return false
  const transcript = value as ListeningTranscript
  if ((transcript.status !== 'verified' && transcript.status !== 'audio-derived') || transcript.sectionId !== section.id
    || (transcript.coverage !== undefined && (transcript.coverage !== 'excerpt' || transcript.status !== 'audio-derived'))
    || typeof transcript.audioUrl !== 'string' || !transcript.audioUrl.trim() || transcript.audioUrl !== section.audioUrl
    || !/^[a-f0-9]{64}$/.test(transcript.audioSha256) || typeof transcript.source?.label !== 'string'
    || !transcript.source.label.trim() || (transcript.source.url !== undefined && !/^https:\/\//.test(transcript.source.url))
    || !Array.isArray(transcript.turns) || !transcript.turns.length) return false
  const ids = new Set(section.questions.map(question => question.id))
  return transcript.turns.every((turn, index) => turn
    && (turn.speaker === undefined || typeof turn.speaker === 'string' && turn.speaker.trim())
    && typeof turn.text === 'string' && turn.text.trim() && Array.isArray(turn.evidence)
    && ((transcript.status === 'verified' && turn.startSeconds === undefined && turn.endSeconds === undefined)
      || (typeof turn.startSeconds === 'number' && Number.isFinite(turn.startSeconds) && turn.startSeconds >= 0
        && typeof turn.endSeconds === 'number' && Number.isFinite(turn.endSeconds) && turn.endSeconds > turn.startSeconds
        && turn.startSeconds >= (transcript.turns[index - 1]?.startSeconds ?? 0)))
    && turn.evidence.every(item => item && Number.isInteger(item.start) && Number.isInteger(item.end)
      && item.start >= 0 && item.end > item.start && item.end <= turn.text.length
      && item.quote === turn.text.slice(item.start, item.end)
      && Array.isArray(item.questionIds) && item.questionIds.length > 0
      && item.questionIds.every(id => ids.has(id))))
}

export async function loadListeningTranscript(section: Section): Promise<ListeningTranscript | null> {
  if (!/^[a-zA-Z0-9_-]+$/.test(section.id)) return null
  const cacheKey = `${section.id}:${section.audioUrl ?? ''}`
  let request = bank.get(cacheKey)
  if (!request) {
    request = fetch(`/transcripts/listening/${encodeURIComponent(section.id)}.json`)
      .then(response => response.ok ? response.json() : null)
      .then(value => validListeningTranscript(value, section) ? value : null)
      .catch(() => null)
    bank.set(cacheKey, request)
  }
  const transcript = await request
  return validListeningTranscript(transcript, section) ? transcript : null
}

export function transcriptHighlights(text: string, evidence: ListeningTranscript['turns'][number]['evidence']) {
  const cuts = [...new Set([0, text.length, ...evidence.flatMap(item => [item.start, item.end])])].sort((a, b) => a - b)
  return cuts.slice(0, -1).map((start, index) => {
    const end = cuts[index + 1]
    return { start, text: text.slice(start, end), questionIds: [...new Set(evidence
      .filter(item => item.start <= start && item.end >= end).flatMap(item => item.questionIds))] }
  })
}
