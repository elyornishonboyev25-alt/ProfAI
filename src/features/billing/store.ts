import { create } from 'zustand'
import { apiClient } from '@/lib/apiClient'
import { useAuthStore } from '@/store/authStore'

export type BillingOrder = { id: string; plan: string; currency: 'UZS' | 'USD'; amountMinor: number; status: string; method: string; checkoutUrl: string | null; createdAt: string }
export type FeatureUsage = Record<import('./catalog').AccessFeature, { used: number; limit: number | null }>
export type WalletOverview = { canCreateClass: boolean; canJoinClass: boolean; tier?: import('./catalog').PlanTier; usage?: FeatureUsage;
  specialOffer?: { active: boolean };
  welcome?: { freeResource: string | null; freeCompletedAt: string | null } | null;
  voiceUsage?: { daily: { used: number; limit: number | null }; monthly: { used: number; limit: number | null }; activeUntil: string | null };
  access?: import('../../../backend/src/utils/accessEntitlement').AccessEntitlement;
  subscriptions: Array<{ audience: string; plan: string; expiresAt: string }>; orders: BillingOrder[] }
type BillingState = { userId: string | null; wallet: WalletOverview | null; loading: boolean; error: string; refresh: () => Promise<void> }
let pending: { userId: string; promise: Promise<void> } | null = null
export const useBillingStore = create<BillingState>((set, get) => ({ userId: null, wallet: null, loading: false, error: '',
  refresh: async () => {
    const userId = useAuthStore.getState().user?.id
    if (!userId) { set({ userId: null, wallet: null, loading: false, error: '' }); return }
    if (pending?.userId === userId) return pending.promise
    if (get().userId !== userId) set({ userId, wallet: null })
    set({ loading: true, error: '' })
    const promise = (async () => {
      try {
        const wallet = await apiClient.get<WalletOverview>('/billing/account')
        const currentUser = useAuthStore.getState().user
        if (currentUser?.id === userId) {
          set({ wallet, userId, loading: false, error: '' })
          if (wallet.access) {
            const premium = wallet.access.active && wallet.access.kind !== 'TRIAL'
            const premiumExpiresAt = wallet.access.kind === 'TRIAL' ? null : wallet.access.expiresAt
            // An unchanged background response must not replace the user and
            // force every route and catalog card to render again.
            if (JSON.stringify(currentUser.access) !== JSON.stringify(wallet.access) ||
              currentUser.premium !== premium || currentUser.premiumExpiresAt !== premiumExpiresAt ||
              currentUser.canJoinClass !== wallet.canJoinClass || currentUser.canCreateClass !== wallet.canCreateClass) {
              useAuthStore.setState({ user: { ...currentUser, access: wallet.access,
                premium, premiumExpiresAt, canJoinClass: wallet.canJoinClass, canCreateClass: wallet.canCreateClass } })
            }
          }
        }
      } catch (error) {
        if (useAuthStore.getState().user?.id === userId) set({ loading: false, error: error instanceof Error ? error.message : 'Could not load your plan.' })
      } finally { if (pending?.userId === userId) pending = null }
    })()
    pending = { userId, promise }; return promise
  },
}))
