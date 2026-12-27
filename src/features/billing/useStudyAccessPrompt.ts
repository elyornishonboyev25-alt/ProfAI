import { useAccountAccess } from './useAccountAccess'
import { canOpenStudyResource } from './studyResources'
import { useBillingStore } from './store'
import { useAuthStore } from '@/store/authStore'
export function useStudyAccessPrompt() {
  const access = useAccountAccess()
  const user = useAuthStore(s=>s.user?.id)
  const welcome = useBillingStore(s=>s.userId===user?s.wallet?.welcome:null)
  const allowed = (resource: string) => Boolean(access?.active) || (!welcome?.freeCompletedAt && (!welcome?.freeResource || welcome.freeResource===resource) && canOpenStudyResource(resource,false))
  const open = (resource: string) => {
    if (allowed(resource)) return true
    window.dispatchEvent(new CustomEvent('profai:premium-required', { detail: 'content' }))
    return false
  }
  return { allowed, open }
}
