import { useAuthStore } from '@/store/authStore'
import { hasPremiumAccess } from '@/utils/premiumAccess'
import { useBillingStore } from './store'

// Catalog validators must not import the feedback UI or its stylesheet.
export const completedEvent = 'ivygoo:exam-completed'
export type Completion = { resource: string; title: string }

export function reportCompletedExam(resource: string, title: string) {
  const user = useAuthStore.getState().user
  if (typeof window === 'undefined' || !user) return
  const { wallet, userId } = useBillingStore.getState()
  if (userId === user.id && wallet?.welcome?.freeResource === resource) {
    useBillingStore.setState({
      wallet: { ...wallet, welcome: { ...wallet.welcome, freeCompletedAt: new Date().toISOString() } },
    })
  }
  window.dispatchEvent(new CustomEvent<Completion>(completedEvent, { detail: { resource, title } }))
}

export function permitExamRetake() {
  const user = useAuthStore.getState().user
  if (!user || hasPremiumAccess(user)) return true
  window.dispatchEvent(new CustomEvent('profai:premium-required', { detail: 'content' }))
  return false
}
