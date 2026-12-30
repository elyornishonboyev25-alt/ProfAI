import { useId, useLayoutEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { create } from 'zustand'

// Route-scoped leases survive a pending -> result transition without leaking
// the review shell into the next exam or remounting the active paper.
export const useWritingReviewShellStore = create<{ leases: Record<string, string> }>(() => ({ leases: {} }))

export function useWritingReviewShell(active = true, report = false) {
  const id = (report ? 'report:' : '') + useId()
  const { pathname } = useLocation()
  useLayoutEffect(() => {
    if (!active) return
    useWritingReviewShellStore.setState(state => ({ leases: { ...state.leases, [id]: pathname } }))
    return () => {
      useWritingReviewShellStore.setState(state => {
        const leases = { ...state.leases }
        delete leases[id]
        return { leases }
      })
    }
  }, [active, id, pathname])
}

export function useIsWritingReviewShell(pathname: string) {
  return useWritingReviewShellStore(state => Object.values(state.leases).includes(pathname))
}

export function useHasWritingReport(pathname: string) {
  return useWritingReviewShellStore(state => Object.entries(state.leases).some(([key, path]) => key.startsWith('report:') && path === pathname))
}
