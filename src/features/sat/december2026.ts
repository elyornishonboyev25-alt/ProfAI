import content from '@/data/sat/december2026Questions.json'
import allocation from '@/data/sat/december2026Forms.json'
import type { SATModule, SATModuleId, SATQuestion } from './practiceTest4'
import type { SATTestDefinition } from './catalog'

const sources = new Map((content as SATQuestion[]).map(question => [question.sourceQuestionId!, question]))

/** Refresh presentation in saved papers without changing their questions or keys. */
export function refreshDecemberSATPresentation(test: SATTestDefinition): SATTestDefinition {
  if (!test.collection) return test
  return { ...test, modules: test.modules.map(module => ({ ...module, questions: module.questions.map(question => {
    const current = question.sourceQuestionId ? sources.get(question.sourceQuestionId) : undefined
    if (!current || current.correctAnswer !== question.correctAnswer || current.kind !== question.kind) return question
    if (current.choices.map(choice => choice.key).join() !== question.choices.map(choice => choice.key).join()) return question
    const refreshed = { ...question, prompt: current.prompt, sourceContent: current.sourceContent,
      choices: current.choices, explanation: current.explanation }
    if (current.visual) refreshed.visual = current.visual
    else delete refreshed.visual
    return refreshed
  }) })) }
}

function module(id: SATModuleId, ids: string[]): SATModule {
  const math = id.startsWith('math')
  return {
    id, section: math ? 'math' : 'reading-writing',
    title: `${math ? 'Math' : 'Reading and Writing'} · Module ${id.endsWith('1') ? 1 : 2}`,
    shortTitle: `${math ? 'Math' : 'R&W'} Module ${id.endsWith('1') ? 1 : 2}`,
    durationSeconds: (math ? 35 : 32) * 60,
    questions: ids.map((sourceId, index) => {
      const question = sources.get(sourceId)
      if (!question) throw new Error(`Missing December SAT source ${sourceId}`)
      return { ...question, id: `${id}-${index + 1}`, moduleId: id, number: index + 1 }
    }),
  }
}

/** Frozen fixed challenge forms; published source order is never changed in place. */
export const DECEMBER_SAT_TESTS: Record<number, SATTestDefinition> = Object.fromEntries(
  allocation.forms.map(form => [form.mockId, {
    mockId: form.mockId,
    id: `${form.collection}-${allocation.version}-${form.mockId}`,
    title: form.title, subtitle: 'Advanced practice · Worked explanations',
    badge: form.collection === 'december-prediction' ? 'December prediction · Independent practice' : 'SAT challenge practice',
    collection: form.collection as SATTestDefinition['collection'], difficulty: 'Hard',
    questionCount: 98, totalDurationSeconds: 134 * 60,
    modules: [module('rw1', form.rw1), module('rw2', form.rw2), module('math1', form.math1), module('math2', form.math2)],
  }]),
)
