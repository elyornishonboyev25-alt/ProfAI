import { accountStorageFor } from './accountStorage'

/** Clear only a completed runner checkpoint. Analysis history and drafts stay separate. */
export function prepareIeltsRetake(section: string, testId: string, owner: string) {
  const storage = accountStorageFor(owner)
  const keys = section === 'writing' ? [`profai:writing:draft:${owner}:${testId}:session`]
    : section === 'speaking' ? [`profai:speaking:examiner:test:${testId}`]
    : []
  for (const key of keys) {
    try {
      const saved = JSON.parse(storage.getItem(key) ?? 'null')
      const completed = section === 'writing'
        ? saved?.phase === 'submitted' && (saved.evaluation || Object.keys(saved.answers ?? {}).length > 0 && Object.keys(saved.answers).every(id => saved.evaluations?.[id]))
        : saved?.phase === 'result' && saved.evaluation?.source === 'ai'
      if (!completed) continue
      storage.removeItem(key)
      storage.removeItem(`${key}:paper`)
      storage.removeItem(`${key}:notes`)
      if (section === 'writing') storage.removeItem(key.slice(0, -8))
    } catch { /* Preserve unreadable checkpoints for recovery. */ }
  }
}
