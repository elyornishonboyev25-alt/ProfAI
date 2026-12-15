import type { IELTSTest, ListeningGroup, Question, Section } from '@/types/ieltsTypes'
import content from './cambridgeListeningPresentation.json'

type Presentation = {
  groups: ListeningGroup[]
  questions: Record<string, Pick<Question, 'text' | 'type' | 'instruction' | 'groupTitle' | 'options'>>
}

const sections = content as Record<string, Presentation>

function presentCambridgeListeningSection(section: Section): Section {
  const presentation = sections[section.id]
  if (!presentation || (section.groups === presentation.groups && !section.sourceQuestionsHtml)) return section
  return {
    ...section,
    sourceQuestionsHtml: undefined,
    groups: presentation.groups,
    questions: section.questions.map(question => ({ ...question, ...presentation.questions[question.id] })),
  }
}

/** Apply the current layout to cached papers without changing their keys or audio. */
export function presentCambridgeListeningTest(test: IELTSTest): IELTSTest {
  if (test.module !== 'Listening') return test
  const sections = test.sections.map(presentCambridgeListeningSection)
  return sections.some((section, index) => section !== test.sections[index]) ? { ...test, sections } : test
}
