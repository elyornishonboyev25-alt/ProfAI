import { useEffect, useState } from 'react'
import { apiClient } from '@/lib/apiClient'
import { useAuthStore } from '@/store/authStore'
import { StudyHome, type HomeProfile, type PlanView } from './Planner'

export default function DailyPlan(profile: HomeProfile) {
  const owner = useAuthStore((s) => s.user?.id)
  const [day, D] = useState(0)
  const [revision, refresh] = useState(0)
  const [result, set] = useState<{ day: number; owner: string; data: PlanView | null }>()
  const retry = () => refresh((n) => n + 1)
  useEffect(() => {
    if (!owner) return
    let cancelled = false
    apiClient
      .get<PlanView>('/billing/welcome/plan?day=' + day)
      .then((data) => {
        if (!cancelled) set({ owner, day, data })
      })
      .catch(() => {
        if (!cancelled) set({ owner, day, data: null })
      })
    const next = new Date()
    next.setHours(24, 0, 1, 0)
    const timer = setTimeout(() => {
      D(0)
      retry()
    }, next.getTime() - Date.now())
    window.addEventListener('focus', retry)
    return () => {
      cancelled = true
      clearTimeout(timer)
      window.removeEventListener('focus', retry)
    }
  }, [day, owner, revision])
  if (!owner) return null
  const current = result?.owner === owner ? result : undefined
  return (
    <StudyHome
      {...profile}
      data={current?.data}
      loading={current?.day !== day}
      day={day}
      D={D}
      retry={retry}
    />
  )
}
