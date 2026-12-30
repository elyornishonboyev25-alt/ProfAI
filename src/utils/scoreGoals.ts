type Goals = {
  targetIeltsScore?: number | null
  targetSatScore?: number | null
  targetScore?: string | null
  targetExam?: string | null
}

// Older profiles used one text field, sometimes containing both exam names.
export function resolveScoreGoals(...sources: (Goals | null | undefined)[]) {
  let ieltsTarget: number | undefined
  let satTarget: number | undefined
  for (const source of sources) {
    if (!source) continue
    const text = source.targetScore?.trim().replace(/(\d),(\d)(?!\d)/g, '$1.$2') ?? ''
    const single = /^\d+(?:\.\d+)?$/.test(text) ? Number(text) : undefined
    const band =
      source.targetIeltsScore ??
      Number(
        text.match(/\bIELTS\s*:?\s*(\d(?:\.\d+)?)\b/i)?.[1] ??
          (source.targetExam !== 'SAT' ? single : undefined),
      )
    const score =
      source.targetSatScore ??
      Number(
        text.match(/\bSAT\s*:?\s*(\d{3,4})\b/i)?.[1] ?? (source.targetExam !== 'IELTS' ? single : undefined),
      )
    if (band > 0 && band <= 9 && Number.isInteger(band * 2)) ieltsTarget ??= band
    if (score >= 400 && score <= 1600 && score % 10 === 0) satTarget ??= score
  }
  return { ieltsTarget, satTarget }
}
