import { useLayoutEffect, useRef } from 'react'

/** Persist committed changes and flush the latest edit on browser lifecycle exits. */
export function useSessionCheckpoint(save: () => void) {
  const latest = useRef(save)
  useLayoutEffect(() => { latest.current = save; save() }, [save])
  useLayoutEffect(() => {
    const flush = () => latest.current()
    const hidden = () => { if (document.hidden) flush() }
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', flush)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      flush()
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('beforeunload', flush)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [])
}
