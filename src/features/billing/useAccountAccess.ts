import { useEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAuthStore } from '@/store/authStore'
import { useBillingStore } from './store'
import type { AccessEntitlement } from '../../../backend/src/utils/accessEntitlement'

export function currentAccess(access: AccessEntitlement | undefined, now = Date.now()): AccessEntitlement | null {
  if (!access) return null
  const end = access.expiresAt ? new Date(access.expiresAt).getTime() : null
  return { ...access, active: access.active && (end === null || end > now),
    daysRemaining: access.kind === 'TRIAL' && end !== null ? Math.max(0, Math.ceil((end - now) / 86400000)) : access.daysRemaining }
}
export function useAccountAccess() {
  const owner = useAuthStore(state => state.user?.id)
  const fallback = useAuthStore(useShallow(state => state.user?.access))
  const walletAccess = useBillingStore(useShallow(state => state.userId === owner ? state.wallet?.access : undefined))
  const refresh = useBillingStore(state => state.refresh)
  const access = walletAccess ?? fallback
  const latestAccess = useRef(access)
  latestAccess.current = access
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!owner) return
    void refresh()
    const timer = window.setInterval(() => {
      const at = Date.now()
      setNow(previous => {
        const before = currentAccess(latestAccess.current, previous)
        const after = currentAccess(latestAccess.current, at)
        return before?.active === after?.active && before?.daysRemaining === after?.daysRemaining ? previous : at
      })
      void refresh()
    }, 60000)
    return () => window.clearInterval(timer)
  }, [owner, refresh])
  useEffect(() => {
    if (!access?.active || !access.expiresAt) return
    const remaining = new Date(access.expiresAt).getTime() - Date.now()
    if (!Number.isFinite(remaining)) return
    const timer = window.setTimeout(() => { setNow(Date.now()); void refresh() }, Math.max(0, Math.min(remaining + 1, 2147483647)))
    return () => window.clearTimeout(timer)
  }, [access?.active, access?.expiresAt, refresh])
  return currentAccess(access, now)
}
