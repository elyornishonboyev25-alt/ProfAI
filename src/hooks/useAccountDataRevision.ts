import { useEffect, useState } from 'react'
import { ACCOUNT_DATA_EVENT } from '@/utils/accountStorage'

/** Refresh saved-attempt views after local writes, cloud sync and other tabs. */
export function useAccountDataRevision(scope?: 'catalog') {
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = (event: Event) => {
      const key = event.type === 'storage'
        ? (event as StorageEvent).key
        : (event as CustomEvent<{ key?: string }>).detail?.key
      // The active-time heartbeat is saved every 15 seconds. It has no effect
      // on test scores, bookmarks or resumable attempts, so leave cards alone.
      if (scope === 'catalog' && key?.includes('smarttest-site-time-v1')) return
      clearTimeout(timer)
      timer = setTimeout(() => setRevision(value => value + 1), 50)
    }
    window.addEventListener(ACCOUNT_DATA_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      clearTimeout(timer)
      window.removeEventListener(ACCOUNT_DATA_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [scope])
  return revision
}
