import type { IELTSTest, TestResult } from '../types/ieltsTypes'
import { readIeltsPaperSnapshot } from './ieltsPaperSnapshots'
import { archivedListeningFullTest3 } from '../data/listeningFullTest1'
import { fullReadingTest } from '../data/fullReadingTest'
import { fullReadingTest2 } from '../data/fullReadingTest2'
import { fullReadingTest3 } from '../data/fullReadingTest3'
import { fullReadingTest4 } from '../data/fullReadingTest4'
import { fullReadingTest5 } from '../data/fullReadingTest5'
import { fullReadingTest6 } from '../data/fullReadingTest6'
import { fullReadingTest7 } from '../data/fullReadingTest7'
import { fullReadingTest8 } from '../data/fullReadingTest8'
import { fullReadingTest9 } from '../data/fullReadingTest9'
import { fullReadingTest10 } from '../data/fullReadingTest10'
import { readingFullTests23to30 } from '../data/readingFullTests23to30'
import { cambridge1ReadingTests } from '../data/cambridge1ReadingTests'
import { withReadingCatalogTitle } from './ieltsTrackCatalog'
import { telegramReadingTests } from '../data/telegramIeltsPapers'
import { mockReadingTests } from '../data/ieltsReadingPassages'
import { mockListeningTests } from '../data/listeningPassages'
import { resolveGeneratedTestById } from './generatedIeltsTests'
import { readingEvidenceKeyConflicts } from '../data/readingAnswerEvidence'
import { cambridgeIeltsPairs } from '../data/cambridgeIeltsTests'
import { presentCambridgeListeningTest } from '../data/cambridgeListeningPresentation'

import { keebListening, keebReading } from '../data/keebPapers'

const CATALOG: IELTSTest[] = [
  ...cambridgeIeltsPairs.flatMap(pair => [pair.reading.paper, pair.listening.paper]),
  ...cambridge1ReadingTests,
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
  ...readingFullTests23to30,
  ...telegramReadingTests,
  ...keebReading,
  ...keebListening,
  ...mockReadingTests,
  ...mockListeningTests,
]

export function resolveIeltsTestById(testId: string, result?: Pick<TestResult, 'answers' | 'detailedBreakdown'>): IELTSTest | null {
  if (!testId) return null
  const normalized = testId.trim()
  // Withdrawn paper must not reopen through saved snapshots or legacy aliases.
  if (/^(?:ielts-listening-19|listening-full-19|listening-day-19)$/.test(normalized)) return null
  if (normalized === 'ielts-listening-3' && result && (
    Object.keys(result.answers ?? {}).some(id => /^lt3-q\d+$/.test(id))
    || result.detailedBreakdown?.activeSectionIds?.some(id => /^lt3-part[1-4]$/.test(id))
    || result.detailedBreakdown?.readingAnalysis?.sectionSummaries.some(section => /^lt3-part[1-4]$/.test(section.sectionId))
  )) return archivedListeningFullTest3
  const known = CATALOG.find((test) => test.id === normalized) ?? resolveGeneratedTestById(normalized)
  const repairVerifiedCorrections = (paper: IELTSTest): IELTSTest => {
    if (known && normalized.startsWith('keeb-')) {
      paper = { ...paper, title: known.title, sections: paper.sections.map(section =>
        known.sections.find(current => current.id === section.id) ?? section) }
    }
    if (paper.module === 'Listening' && known) {
      const presented = presentCambridgeListeningTest(paper)
      if (presented !== paper) return presented
      const sections = paper.sections.map(section => {
        const current = known.sections.find(item => item.id === section.id)
        if (!current) return section
        if ((section.id === 'tg-l31-part1' && section.sourceQuestionsHtml?.includes('102 Street, Northbridge'))
          || section.id === 'lt17-part2' || section.id === 'lt17-part4'
          || section.id === 'lt2-part2' || section.id === 'lt2-part3' || section.id === 'lt6-part4'
          || section.id === 'lt9-part1' || section.id === 'lt9-part3'
          || /^lt10-part[1-4]$/.test(section.id)
          || /^lt3-jan2026-part[134]$/.test(section.id)) return current
        return section
      })
      const repairedAudio = sections.some(section => /^lt10-part[1-4]$/.test(section.id))
        ? { continuousAudioUrl: known.continuousAudioUrl }
        : {}
      return sections.some((section, index) => section !== paper.sections[index]) ? { ...paper, ...repairedAudio, sections } : paper
    }
    if (paper.module !== 'Reading' || !known) return paper
    // Source repairs include restored prose, diagrams, question formats and
    // passage order. IDs are unchanged, so submitted answers remain untouched.
    // Refresh complete known papers in catalog order; preserve partial reviews.
    if (paper.sections.every(section => known.sections.some(current => current.id === section.id))) {
      const complete = paper.sections.length === known.sections.length
      return {
        ...paper,
        sections: complete ? known.sections : paper.sections.map(section => known.sections.find(current => current.id === section.id)!),
        totalQuestions: complete ? known.totalQuestions : paper.totalQuestions,
      }
    }
    let repaired = false
    const sections = paper.sections.map(section => {
      const current = known.sections.find(item => item.id === section.id)
      if (!current) return section
      if (!section.questions.some(question => {
        const correction = readingEvidenceKeyConflicts[question.id]
        return correction && question.correctAnswer === correction.storedAnswer
          && current.questions.some(item => item.id === question.id && item.correctAnswer === correction.sourceAnswer)
      })) {
        const questions = section.questions.map(question => {
          const prompt = current.questions.find(item => item.id === question.id)?.text
          if (prompt === undefined || prompt === question.text) return question
          repaired = true
          return { ...question, text: prompt }
        })
        return questions.some((question, index) => question !== section.questions[index]) ? { ...section, questions } : section
      }
      repaired = true
      // These specific archived sections contain verified source/key errors.
      // Use the repaired passage and options together; submitted answers stay intact.
      return current
    })
    return repaired ? { ...paper, sections } : paper
  }
  const snapshot = result?.detailedBreakdown?.paperSnapshot
  if (snapshot?.id === normalized && Array.isArray(snapshot.sections) && snapshot.sections.length) return withReadingCatalogTitle(repairVerifiedCorrections(snapshot))
  const stored = readIeltsPaperSnapshot(result?.detailedBreakdown?.paperSnapshotKey, normalized)
  if (stored) return withReadingCatalogTitle(repairVerifiedCorrections(stored))
  if (known) return withReadingCatalogTitle(known)
  const generated = resolveGeneratedTestById(normalized)
  return generated ? withReadingCatalogTitle(generated) : null
}

export function listKnownIeltsTests(): IELTSTest[] {
  return CATALOG
}


