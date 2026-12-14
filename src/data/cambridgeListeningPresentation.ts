import type { ListeningGroup, Question, Section } from '@/types/ieltsTypes'
import content from './cambridgeListeningPresentation.json'

type Presentation = {
  groups: ListeningGroup[]
  questions: Record<string, Pick<Question, 'text' | 'type' | 'instruction' | 'groupTitle' | 'options'>>
}

const sections = content as Record<string, Presentation>

export function presentCambridgeListeningSection(section: Section): Section {
  const presentation = sections[section.id]
  if (!presentation || section.groups === presentation.groups) return section
  return {
    ...section,
    sourceQuestionsHtml: undefined,
    groups: presentation.groups,
    questions: section.questions.map(question => ({ ...question, ...presentation.questions[question.id] })),
  }
}
