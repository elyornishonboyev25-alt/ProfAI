import { useAuthStore } from '@/store/authStore'
import { captureAnalyticsEvent } from '@/lib/analytics'
import { claimStoredGuestDiagnostic, peekGuestDiagnosticDestination, takeGuestDiagnosticDestination } from '@/lib/guestDiagnostic'
import type { EmailAuthSession } from '@/components/auth/EmailCodeForm'

export async function finishAccountAccess(payload: EmailAuthSession, redirectPath = '/dashboard', method = 'email_code', saveGoals?: () => Promise<void>) {
  try { sessionStorage.removeItem('ivygoo:email-code-challenge') } catch { /* Optional pending challenge. */ }
  useAuthStore.getState().setSession(payload)
  const diagnosticClaimed = await claimStoredGuestDiagnostic()
  if (saveGoals) {
    try { await saveGoals() }
    catch {
      // The welcome screen retries the account-bound draft and exposes any save error.
      window.location.replace('/welcome')
      return
    }
  }
  captureAnalyticsEvent(payload.isNewUser ? 'signup_completed' : 'login_completed', { method })
  if (diagnosticClaimed) captureAnalyticsEvent('diagnostic_claimed', { method })
  const destination = peekGuestDiagnosticDestination() ? takeGuestDiagnosticDestination(redirectPath) : redirectPath
  window.location.replace(destination)
}
