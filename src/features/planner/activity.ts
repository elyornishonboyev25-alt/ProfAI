import { useToastStore } from '@/store/toastStore'
import { useEffect, useRef } from 'react'
import { apiClient } from '@/lib/apiClient'
import { useAuthStore } from '@/store/authStore'
import { useAccountAccess } from '@/features/billing/useAccountAccess'

export function studyEvent(
  resource: string,
  kind: 'test' | 'pulse' | 'ended' | 'words',
  details: Record<string, unknown> = {},
) {
  if (!resource || !useAuthStore.getState().user) return
  const owner = useAuthStore.getState().user?.id
  const post = () =>
    apiClient.post<{ done?: boolean; tracked: boolean }>('/billing/welcome/activity', {
      resource,
      kind,
      ...details,
    })
  return post()
    .catch(async () => {
      if (kind === 'pulse') return
      await new Promise((resolve) => setTimeout(resolve, 1300))
      if (useAuthStore.getState().user?.id === owner)
        return post().catch(() => {
          useToastStore
            .getState()
            .pushToast({
              type: 'error',
              title: 'Study progress could not sync',
              message: 'Check your connection and return to your plan.',
            })
        })
    })
    .then((status) => {
      if (status?.tracked && status.done && kind !== 'test' && useAuthStore.getState().user?.id === owner) {
        useToastStore
          .getState()
          .pushToast({
            type: 'success',
            title: 'Activity complete',
            message: 'Your study plan is up to date.',
          })
      }
      return status
    })
}

// Only active, visible study surfaces send heartbeats. The server owns elapsed time.
export function useStudyActivity(resource: string, enabled = true, position?: () => number | undefined) {
  const timer = useRef(position)
  timer.current = position
  const access = useAccountAccess()
  useEffect(() => {
    if (!resource || !enabled || !access?.active) return
    let stopped = false,
      pending = false
    const tick = async () => {
      if (stopped || pending || document.hidden || !document.hasFocus()) return
      pending = true
      const result = await studyEvent(resource, 'pulse', {
        position: timer.current?.(),
        reading: window.location.pathname.startsWith('/articles/'),
      })
      pending = false
      if (result?.done || result?.tracked === false) stopped = true
    }
    void tick()
    const id = setInterval(tick, 10000)
    window.addEventListener('focus', tick)
    return () => {
      stopped = true
      clearInterval(id)
      window.removeEventListener('focus', tick)
    }
  }, [resource, enabled, access?.active])
}
