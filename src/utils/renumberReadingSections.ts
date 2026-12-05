import type { Section } from '@/types/ieltsTypes'

/** Preserve answer IDs when moving complete source passages into exam order. */
export function renumberReadingSections(sections: Section[]): Section[] {
  let next = 1
  return sections.map((section, index) => {
    const passage = index + 1
    const numbers = new Map<number, number>()
    for (const question of section.questions) {
      const slots = Array.isArray(question.correctAnswer) ? question.correctAnswer.length : 1
      for (let offset = 0; offset < slots; offset++) numbers.set(question.number + offset, next + offset)
      next += slots
    }
    const references = (text: string | undefined) => text?.replace(
      /\b(Questions?|boxes?)\s+(\d+)(?:\s*([-–—]|and)\s*(\d+))?/gi,
      (match, label: string, first: string, separator?: string, last?: string) => {
        const start = numbers.get(Number(first))
        const end = last ? numbers.get(Number(last)) : undefined
        return start === undefined || (last && end === undefined) ? match
          : `${label} ${start}${last ? `${separator === 'and' ? ' and ' : separator}${end}` : ''}`
      },
    ).replace(/\b(Reading\s+)?Passage\s+\d+\b/gi, (_, prefix: string | undefined) => `${prefix ?? ''}Passage ${passage}`)
    return {
      ...section,
      title: section.title.replace(/Passage\s+\d+/i, `Passage ${passage}`),
      questions: section.questions.map(question => ({
        ...question,
        number: numbers.get(question.number)!,
        groupTitle: references(question.groupTitle),
        instruction: references(question.instruction),
        text: references(question.text)!,
      })),
    }
  })
}
