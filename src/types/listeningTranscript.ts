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
  status: 'verified' | 'audio-derived'
  coverage?: 'excerpt'
  turns: {
    speaker?: string
    text: string
    startSeconds?: number
    endSeconds?: number
    evidence: TranscriptEvidence[]
  }[]
}
