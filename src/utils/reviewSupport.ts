import type { Question, Section } from '@/types/ieltsTypes'
import { resolveAnswerEvidence } from './answerEvidence'

type Support = ReturnType<typeof resolveAnswerEvidence> & { quote?: string; paragraph?: string; related?: boolean }
const cache = new WeakMap<Section, Map<string, Support>>()

// Context is only a search aid. It never changes grading or becomes an answer citation.
function terms(text: string) {
  return new Set((text.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter(word =>
    !/^(this|that|they|with|which|what|from|have|than|when|about|were|their|there|other|some|would|could|should|where|been|more|most|people|paragraph|section|statement|information)$/.test(word)))
}

export function reviewSupport(section: Section, question: Question): Support {
  let entries = cache.get(section)
  if (!entries) cache.set(section, entries = new Map())
  const saved = entries.get(question.id)
  if (saved) return saved
  const result: Support = resolveAnswerEvidence(section, question)
  const first = result.ranges[0]
  if (first) {
    const block = result.blocks.find(item => item.id === first.blockId)!
    result.paragraph = block.label || String(result.blocks.indexOf(block) + 1)
    const start = Math.max(block.text.lastIndexOf('. ', first.start), block.text.lastIndexOf('? ', first.start))
    const end = block.text.indexOf('. ', Math.max(first.start, first.end - 1))
    result.quote = block.text.slice(start < 0 ? 0 : start + 2, end < 0 ? undefined : end + 1).trim()
  } else if (result.state === 'unavailable') {
    const keywords = terms(question.text)
    const candidates = result.blocks.flatMap((block, index) => block.text.split(/(?<=[.!?])\s+/).map(sentence => ({
      sentence, block, index, score: [...terms(sentence)].filter(word => keywords.has(word)).length,
    }))).sort((a,b) => b.score - a.score)
    const best = candidates[0]
    if (best && best.score >= 2 && best.score > (candidates[1]?.score ?? 0)) {
      result.related = true
      result.quote = best.sentence
      result.paragraph = best.block.label || String(best.index + 1)
      const start = best.block.text.indexOf(best.sentence)
      result.ranges = [{ blockId: best.block.id, start, end: start + best.sentence.length, kind: 'context' }]
    }
  }
  entries.set(question.id, result)
  return result
}
