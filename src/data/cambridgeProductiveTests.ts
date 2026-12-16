import papers from './cambridgeProductivePapers.json'
import type { WritingFullTest, WritingTask } from './writingTestData'
import type { SpeakingFullMockEntry } from '@/utils/ieltsSpeakingCatalog'
import { CAMBRIDGE_TEST_COUNT, getCambridgeTestNumber, type CambridgeCoordinate } from '@/utils/cambridgeIelts'

/** Transcribed from the supplied Academic PDFs; image assets are lossless source crops. */
export const cambridgeProductivePapers = papers

export const cambridgeWritingTests: WritingFullTest[] = papers.map(paper => {
  const index = getCambridgeTestNumber(paper)
  const id = `cambridge-${paper.book}-test-${paper.test}-writing`
  const title = `Writing Full Test ${index}`
  const label = `Cambridge IELTS ${paper.book} · Test ${paper.test}`
  const source: WritingTask['source'] = {
    publisher: 'Cambridge University Press', url: 'https://www.cambridge.org/elt/ielts/',
    material: `${label} · Academic · ${paper.source.filename}`, checkedOn: '2026-12-17',
  }
  return {
    id, index, title, cambridge: { book: paper.book, test: paper.test }, available: true,
    tasks: [
      {
        id: `${id}-task-1`, day: null, fullTestIndex: index, taskType: 'task1', title,
        subtitle: `${label} · Task 1`, promptLead: paper.writing.task1.lead,
        instructions: paper.writing.task1.instructions,
        prompt: `${paper.writing.task1.lead}\n\n${paper.writing.task1.instructions}`,
        durationMinutes: 20, suggestedWordCount: { min: 150, max: 180 }, maxWordCount: 500,
        imageUrl: paper.writing.task1.imageUrl, imageAlt: paper.writing.task1.lead,
        visualContext: paper.writing.task1.visualContext, source, available: true,
      },
      {
        id: `${id}-task-2`, day: null, fullTestIndex: index, taskType: 'task2', title,
        subtitle: `${label} · Task 2`, promptLead: paper.writing.task2.lead,
        promptQuestion: paper.writing.task2.question, instructions: paper.writing.task2.instructions,
        prompt: `${paper.writing.task2.lead}\n\n${paper.writing.task2.question}\n\n${paper.writing.task2.instructions}`,
        durationMinutes: 40, suggestedWordCount: { min: 250, max: 280 }, maxWordCount: 800,
        source, available: true,
      },
    ],
  }
})

export const cambridgeSpeakingTests: SpeakingFullMockEntry[] = papers.map(paper => {
  const index = getCambridgeTestNumber(paper)
  const id = `cambridge-${paper.book}-test-${paper.test}-speaking`
  const speaking = paper.speaking
  return {
    id, index, title: `Speaking Full Test ${index}`,
    subtitle: `Cambridge IELTS ${paper.book} · Test ${paper.test}`,
    cambridge: { book: paper.book, test: paper.test }, durationMinutes: 14, available: true, premiumOnly: false,
    source: { url: 'https://www.cambridge.org/elt/ielts/', sha256: paper.source.sha256,
      pages: paper.source.speakingPages ?? [paper.source.speakingPage], selection: `${paper.source.filename} · complete Parts 1–3` },
    parts: {
      part1: { id: `${id}-part-1`, icon: 'book', topic: speaking.part1.topic,
        questions: speaking.part1.questions.map(q => ({ q, sample: '' })) },
      part2: { id: `${id}-part-2`, title: speaking.part2.title, bullets: speaking.part2.bullets,
        followUp: '', sample: '', theme: speaking.part3.map(group => group.topic).join(' · ') },
      part3: { id: `${id}-part-3`, theme: speaking.part3.map(group => group.topic).join(' · '),
        questions: speaking.part3.flatMap(group => group.questions.map(q => ({ q, sample: '' }))) },
    },
  }
})

/** Display numbering follows Reading/Listening; stored IDs and legacy mock positions stay stable. */
export function orderProductiveLibrary<T extends { index: number; cambridge?: CambridgeCoordinate }>(tests: T[]) {
  const cambridge = tests.filter(test => test.cambridge).sort((a, b) => getCambridgeTestNumber(a.cambridge!) - getCambridgeTestNumber(b.cambridge!))
  const legacy = tests.filter(test => !test.cambridge)
  return [
    ...cambridge.map(test => ({ test, number: getCambridgeTestNumber(test.cambridge!), coverNumber: (getCambridgeTestNumber(test.cambridge!) - 1) % 30 + 1 })),
    ...legacy.map((test, offset) => ({ test, number: CAMBRIDGE_TEST_COUNT + offset + 1, coverNumber: test.index })),
  ]
}
