import { LockKeyhole, Check } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { useBillingStore } from './store'
import { useBillingText } from './copy'
import { isFreeStudyResource } from './studyResources'
import './premium-experience.css'
export default function StudyAccessChip({ resource }: { resource: string }) {
  const owner = useAuthStore(s => s.user?.id)
  const fallbackPaid = useAuthStore(s => Boolean(s.user?.access?.active && (!s.user.access.expiresAt || Date.parse(s.user.access.expiresAt) > Date.now())))
  const paid = useBillingStore(s => {
    const access = s.userId === owner ? s.wallet?.access : undefined
    return access ? Boolean(access.active && (!access.expiresAt || Date.parse(access.expiresAt) > Date.now())) : fallbackPaid
  })
  const free = useBillingStore(s => {
    const welcome = s.userId === owner ? s.wallet?.welcome : null
    return isFreeStudyResource(resource) && !welcome?.freeCompletedAt && (!welcome?.freeResource || welcome.freeResource === resource)
  })
  const text = useBillingText()
  return <span className={`study-access-chip ${free ? 'is-free' : paid ? 'is-included' : 'is-locked'}`}>{!free && !paid ? <LockKeyhole size={11} aria-hidden="true" /> : <Check size={11} aria-hidden="true" />}{free ? text('Free', 'Bepul', 'Бесплатно') : paid ? text('Included', 'Tarifda bor', 'Включено') : 'IvyGoo Premium'}</span>
}
