export type TranscriptEvidence = {
  start: number
  end: number
  quote: string
  questionIds: string[]
}

export type ListeningTranscript = {
  sectionId: string
  title: string
  audioSha256: string
  audioUrl: string
  source: { label: string; url?: string }
  /** Only checked transcripts belong in the public review bank. */
  status: 'verified'
  turns: {
    speaker: string
    text: string
    evidence: TranscriptEvidence[]
  }[]
}
