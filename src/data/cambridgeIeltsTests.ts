import type { CambridgeIeltsPair } from '@/utils/cambridgeIelts'
import papers from './cambridgeIeltsPapers.json'
import sources from './cambridgeIeltsSources.json'
import { presentCambridgeListeningSection } from './cambridgeListeningPresentation'

export const cambridgeIeltsPairs = (papers as CambridgeIeltsPair[]).map(({ reading, listening }) => ({
  reading,
  listening: {
    ...listening,
    paper: { ...listening.paper, sections: listening.paper.sections.map(presentCambridgeListeningSection) },
  },
}))
export const cambridgeReplacedTestIds = sources.replacedTestIds

export function findCambridgeIeltsSource(id: string) {
  for (const pair of cambridgeIeltsPairs) for (const skill of ['reading', 'listening'] as const) {
    if (pair[skill].paper.id === id) return pair[skill]
  }
  return null
}

export function findCambridgeIeltsTest(id: string) {
  return findCambridgeIeltsSource(id)?.paper ?? null
}
