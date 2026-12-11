import type { CambridgeIeltsPair } from '@/utils/cambridgeIelts'

// Only complete, source-checked Reading + Listening pairs belong here.
// No book content has been supplied for this collection yet.
export const cambridgeIeltsPairs: readonly CambridgeIeltsPair[] = []

export function findCambridgeIeltsTest(id: string) {
  for (const pair of cambridgeIeltsPairs) {
    if (pair.reading.paper.id === id) return pair.reading.paper
    if (pair.listening.paper.id === id) return pair.listening.paper
  }
  return null
}
