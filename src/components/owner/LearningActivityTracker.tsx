import { useEffect } from 'react'
import { useInRouterContext, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { accountStorageFor } from '@/utils/accountStorage'
import { isDeviceIdle } from '@/lib/deviceActivity'
import { learningCategory, LEARNER_ACTIVITY_PREFIX, type LearningVisit } from '@/utils/learnerActivity'

// Store only learning metadata in the existing account sync queue. No prompts,
// answers, URL queries or credentials are collected by this tracker.
export default function LearningActivityTracker({ enabled }: { enabled: boolean }) {
  const inRouter = useInRouterContext()
  return inRouter ? <RouteLearningActivityTracker enabled={enabled} /> : null
}

function RouteLearningActivityTracker({ enabled }: { enabled: boolean }) {
  const owner = useAuthStore(state => state.user?.id)
  const { pathname } = useLocation()
  useEffect(() => {
    const category = learningCategory(pathname)
    if (!enabled || !owner || !category) return
    const storage = accountStorageFor(owner)
    let lastTick = Date.now()
    let wasActive = false
    let visit: LearningVisit | undefined
    let visitDay: string | undefined
    let podcast: { playing: boolean; title: string; id: string } | undefined
    const active = () => !document.hidden && (category === 'podcast' ? Boolean(podcast?.playing) : document.hasFocus() && !isDeviceIdle())
    const save = () => {
      const now = Date.now()
      const elapsed = Math.min(20, Math.max(0, (now - lastTick) / 1000))
      lastTick = now
      if (wasActive && useAuthStore.getState().user?.id === owner && elapsed > 0) {
        const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now))
        if (!visit || visitDay !== day) {
          visitDay = day
          visit = { id: crypto.randomUUID(), category, title: podcast?.title ?? document.querySelector('main h1, article h1, h1')?.textContent?.trim().slice(0, 200) ?? pathname,
            path: pathname, startedAt: new Date(now - elapsed * 1000).toISOString(), updatedAt: new Date(now).toISOString(), durationSec: 0, timing: category === 'podcast' ? 'playback' : 'page' }
        }
        visit.updatedAt = new Date(now).toISOString()
        visit.durationSec = Math.round((visit.durationSec + elapsed) * 10) / 10
        try {
          const key = LEARNER_ACTIVITY_PREFIX + day.slice(0, 7)
          const entries = JSON.parse(storage.getItem(key) ?? '{}')
          entries[visit.id] = visit
          storage.setItem(key, JSON.stringify(entries))
        } catch { /* Recording must never interrupt a learning session. */ }
      }
      wasActive = active()
    }
    const playback = (event: Event) => {
      save()
      const next = (event as CustomEvent).detail as typeof podcast
      if (next?.id !== podcast?.id) visit = undefined
      podcast = next
      wasActive = active()
    }
    const visibility = () => { save(); wasActive = active() }
    wasActive = active()
    const timer = window.setInterval(save, 15_000)
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('focus', visibility)
    window.addEventListener('blur', visibility)
    window.addEventListener('pagehide', save)
    window.addEventListener('profai:podcast-playback', playback)
    return () => {
      save()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('focus', visibility)
      window.removeEventListener('blur', visibility)
      window.removeEventListener('pagehide', save)
      window.removeEventListener('profai:podcast-playback', playback)
    }
  }, [enabled, owner, pathname])
  return null
}
