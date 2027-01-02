import type { ReadingQuestionResult, Section } from '@/types/ieltsTypes'

import { optionDisplayText } from './readingPresentation'

export type ParsedParagraph = {
  label: string
  content: string
}

export function parseSectionParagraphs(section: Section): ParsedParagraph[] {
  if (section.paragraphs?.length) {
    return section.paragraphs.map((paragraph) => ({
      label: paragraph.label.toUpperCase(),
      content: paragraph.content.trim(),
    }))
  }

  // Imported papers store a flattened search field. Keep paragraphs from
  // the actual passage, including the source's separate A–H labels.
  if (section.sourcePassageHtml && /<p\b/i.test(section.sourcePassageHtml)) {
    const paragraphs = section.sourcePassageHtml.split(/<\/p>/i).flatMap((raw, i) => {
      const label = raw.match(/<p[^>]*>\s*<(?:b|strong)>([A-Z])<\/(?:b|strong)>/i)?.[1]
      const text = raw.replace(/<p[^>]*>\s*<(?:b|strong)>[A-Z]<\/(?:b|strong)>/i, '')
        .replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ')
        .replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim()
      return text ? [{ label: label || `TEXT-${i + 1}`, content: text }] : []
    })
    if (paragraphs.length) return paragraphs
  }

  const content = section.content?.trim() ?? ''
  if (!content) return []

  const bracketedParagraphs = Array.from(
    content.matchAll(
      /\[Paragraph\s+([A-Za-z0-9]+)\]\s*([\s\S]*?)(?=(?:\n\s*\[Paragraph\s+[A-Za-z0-9]+\]\s*)|$)/gi,
    ),
  )
  if (bracketedParagraphs.length) {
    return bracketedParagraphs.map((match) => ({
      label: match[1].toUpperCase(),
      content: match[2].trim(),
    }))
  }

  const letteredParagraphs = Array.from(
    content.matchAll(/(?:^|\n)\s*([A-Z])\.\s+([\s\S]*?)(?=(?:\n\s*[A-Z]\.\s+)|$)/g),
  )
  if (letteredParagraphs.length >= 2) {
    const introduction = content.slice(0, letteredParagraphs[0].index).trim()
    return [...(introduction ? [{ label: 'TEXT-1', content: introduction }] : []), ...letteredParagraphs.map((match) => ({
      label: match[1].toUpperCase(),
      content: match[2].trim(),
    }))]
  }

  const chunks = content.split(/\n\s*\n/).filter(text => text.trim())
  const inlineLabels = chunks.map(text => text.match(/^([A-Z])\s+([\s\S]+)$/))
  // An introduction beginning "A newborn..." is prose, not paragraph A.
  if (inlineLabels[0]?.[1] === 'A' && inlineLabels[1]?.[1] === 'A') inlineLabels[0] = null
  const labelled = inlineLabels.filter((match): match is RegExpMatchArray => Boolean(match))
  if (labelled.length >= 2 && labelled.every((match, index) => match[1] === String.fromCharCode(65 + index))) {
    const paragraphs: ParsedParagraph[] = []
    chunks.forEach((text, index) => {
      const match = inlineLabels[index]
      if (match) paragraphs.push({ label: match[1], content: match[2] })
      else if (paragraphs.length) paragraphs[paragraphs.length - 1].content += `\n\n${text}`
      else paragraphs.push({ label: 'TEXT-1', content: text })
    })
    return paragraphs
  }
  return chunks.map((text, index) => ({
    label: `TEXT-${index + 1}`, content: text,
  }))
}

export function firstQuestionNumber(displayNumber: string): number {
  const match = displayNumber.match(/\d+/)
  return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER
}

export function formatUserAnswer(answer: unknown, options?: string[]): string {
  if (answer === undefined || answer === null || answer === '') return 'N/A'
  if (Array.isArray(answer)) return answer.join(', ')
  if (typeof answer === 'number' && options?.[answer]) {
    const label = String.fromCharCode(65 + answer)
    return `${label}. ${optionDisplayText(options[answer], options)}`
  }
  return String(answer)
}

export function formatCorrectAnswer(answer: string | string[]): string {
  return Array.isArray(answer) ? answer.join(', ') : String(answer)
}

export function questionStatusBadge(status: ReadingQuestionResult['status']) {
  if (status === 'correct') {
    return {
      label: 'Correct',
      tone: 'border-emerald-300 bg-emerald-50 text-emerald-700',
    }
  }

  if (status === 'skipped') {
    return {
      label: 'Skipped',
      tone: 'border-slate-300 bg-slate-50 text-slate-600',
    }
  }

  return {
    label: 'Incorrect',
    tone: 'border-red-300 bg-red-50 text-red-700',
  }
}

export function questionCardTone(status: ReadingQuestionResult['status']) {
  if (status === 'incorrect') return 'border-red-300 bg-red-50/80'
  if (status === 'skipped') return 'border-slate-200 bg-white'
  return 'border-emerald-200 bg-emerald-50/75'
}

