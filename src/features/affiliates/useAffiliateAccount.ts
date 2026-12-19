import { useEffect, useState } from 'react'
import { apiClient } from '@/lib/apiClient'
import { useAuthStore } from '@/store/authStore'

export type PartnerSummary = { currency: string; earned: number; paid: number; pending: number; sales: number; ownEarned?: number; bonusEarned?: number }
export type AffiliatePartner = { id: string; email: string; code: string; active: boolean }
export type PartnerEligibility = { qualifiedBuyers: number; requiredBuyers: number; unlocked: boolean; payoutReady: boolean; canWithdraw: boolean }
export type AffiliateAccountData = { partner: AffiliatePartner | null; summary?: PartnerSummary[]; referrals?: number; payoutReady?: boolean; eligibility?: PartnerEligibility; invitedPartners?: number }

export function useAffiliateAccount() {
  const userId = useAuthStore(state => state.user?.id)
  const [state, setState] = useState<{ userId?: string; data: AffiliateAccountData | null; failed: boolean; fetchedAt?: number }>({ data: null, failed: false })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!userId) return
    let alive = true, pending = false
    const refresh = async () => {
      if (pending) return
      pending = true
      try {
        const data = await apiClient.get<AffiliateAccountData>('/billing/affiliates/me')
        if (alive) setState({ userId, data, failed: false, fetchedAt: Date.now() })
      } catch { if (alive) setState({ userId, data: null, failed: true }) }
      finally { pending = false }
    }
    const visibleRefresh = () => { if (!document.hidden) void refresh() }
    void refresh()
    const timer = window.setInterval(visibleRefresh, 30000)
    window.addEventListener('focus', visibleRefresh)
    window.addEventListener('online', visibleRefresh)
    document.addEventListener('visibilitychange', visibleRefresh)
    return () => {
      alive = false
      window.clearInterval(timer)
      window.removeEventListener('focus', visibleRefresh)
      window.removeEventListener('online', visibleRefresh)
      document.removeEventListener('visibilitychange', visibleRefresh)
    }
  }, [userId, revision])
  return { revision: state.fetchedAt ?? 0, data: state.userId === userId ? state.data : null,
    failed: state.userId === userId && state.failed, refresh: () => setRevision(value => value + 1) }
}
