import content from './cambridgeReadingPresentation.json'
import type { Question, Section } from '@/types/ieltsTypes'

type ReadingPresentation = {
  title: string
  html: string
  questions: Record<string, Pick<Question, 'text' | 'type'> & Partial<Pick<Question, 'options' | 'instruction' | 'groupTitle' | 'answerParts'>>>
}

const sections = content.sections as Record<string, ReadingPresentation>
export const getCambridgeReadingPresentation = (sectionId: string) => sections[sectionId] ?? null

const normalizeHeading = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

function passageCopy(text: string, title: string) {
  const blocks = text.split(/\n\s*\n/).filter(Boolean)
  const first = blocks[0] ?? ''
  const heading = normalizeHeading(title)
  if (normalizeHeading(first) === heading) blocks.shift()
  else if (heading.length > 10 && normalizeHeading(first).startsWith(heading)) {
    // Some PDFs put a title and its short subtitle in the same text block.
    let prefix = ''
    let end = 0
    for (const character of first) {
      prefix += normalizeHeading(character)
      end += character.length
      if (prefix === heading) break
    }
    blocks[0] = first.slice(end).replace(/^[\s:’”"']+/, '')
  }
  const joined: string[] = []
  for (const block of blocks) {
    const previous = joined[joined.length - 1]
    if (previous && /^[a-z]/.test(block) && !/[.!?:][’”"']?$/.test(previous)) {
      joined[joined.length - 1] += `${previous.endsWith('-') ? '' : ' '}${block}`
    } else joined.push(block)
  }
  return joined.join('\n\n')
}

/** Stable section/question IDs also upgrade the presentation of saved attempts. */
export function presentCambridgeReadingSection(section: Section): Section {
  const presentation = getCambridgeReadingPresentation(section.id)
  if (!presentation) return section
  const number = /-part(\d)$/.exec(section.id)?.[1]
  return {
    ...section,
    title: `Passage ${number}: ${presentation.title}`,
    sourceQuestionsHtml: presentation.html,
    ...(section.content ? { content: passageCopy(section.content, presentation.title) } : {}),
    ...(section.paragraphs ? { paragraphs: section.paragraphs.map((paragraph, index) =>
      index === 0 && !paragraph.label ? { ...paragraph, content: passageCopy(paragraph.content, presentation.title) } : paragraph
    ).filter(paragraph => paragraph.content.trim()) } : {}),
    questions: section.questions.map(question => ({ ...question, ...presentation.questions[question.id] })),
  }
}
