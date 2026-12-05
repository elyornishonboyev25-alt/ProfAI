import { fullReadingTest } from '@/data/fullReadingTest'
import { hasIncompleteListeningRecording } from '@/data/listeningContentIntegrity'
import { fullReadingTest2 } from '@/data/fullReadingTest2'
import { fullReadingTest3 } from '@/data/fullReadingTest3'
import { fullReadingTest4 } from '@/data/fullReadingTest4'
import { fullReadingTest5 } from '@/data/fullReadingTest5'
import { fullReadingTest6 } from '@/data/fullReadingTest6'
import { fullReadingTest7 } from '@/data/fullReadingTest7'
import { fullReadingTest8 } from '@/data/fullReadingTest8'
import { fullReadingTest9 } from '@/data/fullReadingTest9'
import { fullReadingTest10 } from '@/data/fullReadingTest10'
import { readingDaySections } from '@/data/readingDaySections'
import { readingMockDayTests } from '@/data/readingMockDayTests'
import { mockListeningTests } from '@/data/listeningPassages'
import type { IELTSTest, Section } from '@/types/ieltsTypes'
import { READING_ROADMAP_FULL_TEST_DAYS } from '@/utils/ieltsTrackCatalog'

export type GeneratedIeltsTrack = 'reading' | 'listening'
const MOCK_READING_DAYS = new Set([10, 20, 30])

function cloneSection(section: Section): Section {
  return {
    ...section,
    paragraphs: section.paragraphs ? section.paragraphs.map((item) => ({ ...item })) : undefined,
    questions: section.questions.map((question) => ({
      ...question,
      options: question.options ? [...question.options] : undefined,
      correctAnswer: Array.isArray(question.correctAnswer) ? [...question.correctAnswer] : question.correctAnswer,
    })),
  }
}

function getQuestionSlotCount(section: Section): number {
  return section.questions.reduce(
    (total, question) => total + (Array.isArray(question.correctAnswer) ? Math.max(1, question.correctAnswer.length) : 1),
    0,
  )
}

export function buildReadingDayTest(day: number): IELTSTest {
  const normalizedDay = Math.max(1, day)
  const isMockDay = MOCK_READING_DAYS.has(normalizedDay)
  if (isMockDay) {
    const mock = readingMockDayTests[normalizedDay as 10 | 20 | 30]
    if (mock) return { ...mock, sections: mock.sections.map((section) => cloneSection(section)) }
  }
  const seededDaySection = readingDaySections[normalizedDay]
  const section = seededDaySection
    ? cloneSection(seededDaySection)
    : cloneSection(fullReadingTest.sections[(normalizedDay - 1) % fullReadingTest.sections.length])
  const totalQuestions = getQuestionSlotCount(section)

  return {
    ...fullReadingTest,
    id: `reading-day-${normalizedDay}`,
    title: isMockDay ? `IELTS Reading Full Test ${normalizedDay}` : `IELTS Reading Passage Set ${normalizedDay}`,
    duration: 20,
    sections: [section],
    totalQuestions,
  }
}

export function buildReadingFullTest(index: number): IELTSTest {
  const readingRotation = [
    fullReadingTest,
    fullReadingTest2,
    fullReadingTest3,
    fullReadingTest4,
    fullReadingTest5,
    fullReadingTest6,
    fullReadingTest7,
    fullReadingTest8,
    fullReadingTest9,
    fullReadingTest10,
  ]
  const base = readingRotation[(Math.max(1, index) - 1) % readingRotation.length]
  return {
    ...base,
    id: `reading-full-${index}`,
    title: `IELTS Reading Full Test ${index}`,
    sections: base.sections.map((section) => cloneSection(section)),
  }
}

function cleanReadingSectionTitle(title: string, passageNumber: number): string {
  const topic = title
    .replace(/^IELTS\s+Reading\s+/i, '')
    .replace(/^Day\s+\d+\s*/i, '')
    .replace(/^Passage\s+\d+\s*:?\s*/i, '')
    .trim()
  return topic ? `Passage ${passageNumber}: ${topic}` : `Passage ${passageNumber}`
}

export function buildReadingRoadmapFullTest(index: number): IELTSTest | null {
  const days = READING_ROADMAP_FULL_TEST_DAYS[index - 1]
  if (!days) return null

  let nextQuestionNumber = 1
  const sections = days
    .flatMap((day) => buildReadingDayTest(day).sections)
    .map((section, sectionIndex) => {
      const cloned = cloneSection(section)
      const numberMap = new Map<number, number>()
      for (const question of cloned.questions) {
        const slots = Array.isArray(question.correctAnswer) ? question.correctAnswer.length : 1
        for (let offset = 0; offset < slots; offset++) numberMap.set(question.number + offset, nextQuestionNumber + offset)
        question.number = nextQuestionNumber
        nextQuestionNumber += slots
      }
      const renumberReferences = (text: string | undefined) => text?.replace(
        /\b(Questions?|boxes?)\s+(\d+)(?:\s*([–-]|and)\s*(\d+))?/gi,
        (match, label: string, start: string, separator?: string, end?: string) => {
          const first = numberMap.get(Number(start))
          const last = end ? numberMap.get(Number(end)) : undefined
          if (first === undefined || (end && last === undefined)) return match
          return `${label} ${first}${end ? `${separator === 'and' ? ' and ' : separator}${last}` : ''}`
        },
      )
      for (const question of cloned.questions) {
        question.groupTitle = renumberReferences(question.groupTitle)
        question.instruction = renumberReferences(question.instruction)
      }
      return { ...cloned, premiumQuestionGroups: true, title: cleanReadingSectionTitle(section.title, sectionIndex + 1) }
    })

  return {
    ...fullReadingTest,
    id: `reading-roadmap-full-${index}`,
    title: `IELTS Reading Full Test ${index}`,
    duration: 60,
    sections,
    totalQuestions: sections.reduce((total, section) => total + getQuestionSlotCount(section), 0),
  }
}

export function buildListeningDayTest(day: number): IELTSTest | null {
  if (hasIncompleteListeningRecording(`ielts-listening-${day}`)) return null
  const seed = mockListeningTests.find(test => test.id === `ielts-listening-${day}`)
  if (!seed) return null
  const sectionIndex = (Math.max(1, day) - 1) % Math.min(3, seed.sections.length)
  const section = cloneSection(seed.sections[sectionIndex])

  return {
    ...seed,
    id: `listening-day-${day}`,
    title: `IELTS Listening Full Test ${day}`,
    duration: 20,
    sections: [section],
    totalQuestions: section.questions.length,
  }
}

export function buildListeningFullTest(index: number): IELTSTest | null {
  if (hasIncompleteListeningRecording(`ielts-listening-${index}`)) return null
  const base = mockListeningTests.find(test => test.id === `ielts-listening-${index}`)
  if (!base) return null
  return {
    ...base,
    id: `listening-full-${index}`,
    title: `IELTS Listening Full Test ${index}`,
    sections: base.sections.map((section) => cloneSection(section)),
  }
}

export function resolveGeneratedTrackTest(type: GeneratedIeltsTrack, id: string): IELTSTest | null {
  const roadmapFullMatch = id.match(/^reading-roadmap-full-(\d{1,2})$/)
  if (type === 'reading' && roadmapFullMatch) {
    return buildReadingRoadmapFullTest(Number(roadmapFullMatch[1]))
  }

  const dayMatch = id.match(/^(reading|listening)-day-(\d{1,2})$/)
  if (dayMatch) {
    const day = Number(dayMatch[2])
    if (day >= 1 && day <= 30) {
      if (type === 'listening' && day === 19) return null
      return type === 'reading' ? buildReadingDayTest(day) : buildListeningDayTest(day)
    }
  }

  const fullMatch = id.match(/^(reading|listening)-full-(\d{1,2})$/)
  if (fullMatch) {
    const index = Number(fullMatch[2])
    if (index >= 1 && index <= 20) {
      return type === 'reading' ? buildReadingFullTest(index) : buildListeningFullTest(index)
    }
  }

  return null
}

export function resolveGeneratedTestById(testId: string): IELTSTest | null {
  if (!testId) return null
  if (testId.startsWith('reading-')) {
    return resolveGeneratedTrackTest('reading', testId)
  }
  if (testId.startsWith('listening-')) {
    return resolveGeneratedTrackTest('listening', testId)
  }
  return null
}



