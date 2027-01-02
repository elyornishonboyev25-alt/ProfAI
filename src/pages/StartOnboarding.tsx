import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Journey, type SavedPlan } from '@/features/planner/Planner'
import { useAuthStore } from '@/store/authStore'
import { apiClient } from '@/lib/apiClient'

import '@/styles/launch.css'
import './welcome-setup.css'

type Exam = 'IELTS' | 'SAT' | 'BOTH'
type Goal = {
  plan?: SavedPlan
  exam: Exam | null
  ielts: number | null
  sat: number | null
  timeframe: string | null
}
const draftKey = 'ivygoo:welcome-plan:v1'
const initial: Goal = { exam: null, ielts: null, sat: null, timeframe: null }
function restored(): Goal {
  try {
    return {
      ...initial,
      ...JSON.parse(sessionStorage.getItem(draftKey) || '{}'),
    }
  } catch {
    return initial
  }
}
export function getWelcomeDraft() {
  return restored()
}
export function clearWelcomeDraft() {
  try {
    sessionStorage.removeItem(draftKey)
    sessionStorage.removeItem(`${draftKey}:step`)
    sessionStorage.removeItem(`${draftKey}:owner`)
  } catch {
    // Storage can be unavailable in private browsing.
  }
}
export function hasPendingWelcomeGoal(owner: string) {
  try {
    return sessionStorage.getItem(`${draftKey}:owner`) === owner
  } catch {
    return false
  }
}

export default function StartOnboarding() {
  const navigate = useNavigate(),
    location = useLocation(),
    user = useAuthStore((s) => s.user)
  const [goal, setGoal] = useState(restored)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const save = async (plan: SavedPlan) => {
    const nearest = plan.dates.filter((v): v is string => !!v).sort()[0]
    const days = Math.ceil((Date.parse(nearest) - Date.now()) / 86400000)
    const payload: Goal = {
      plan,
      exam: (['IELTS', 'SAT', 'BOTH'] as const)[plan.exam],
      ielts: plan.exam === 1 ? null : plan.band,
      sat: plan.exam === 0 ? null : plan.score,
      timeframe: days <= 30 ? 'MONTH' : days <= 90 ? 'QUARTER' : 'HALF_YEAR',
    }
    setGoal(payload)
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(payload))
    } catch {
      /* Optional restore */
    }
    if (!user) return
    setSaving(true)
    setError('')
    try {
      await apiClient.post('/billing/welcome/goals', payload)
      clearWelcomeDraft()
      navigate('/dashboard?view=plan', { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Please try again.')
    } finally {
      setSaving(false)
    }
  }
  const exam = ['IELTS', 'SAT', 'BOTH'].indexOf(location.state?.exam)
  const initial = location.state?.goals
  const draft = goal.plan
  const today = new Date()
  today.setHours(12, 0, 0, 0)
  const values = initial
    ? { ...initial, dates: initial.dates.map((n: number) => (n > 0 ? n : null)) }
    : draft
      ? {
          ...draft,
          dates: draft.dates.map(
            (d) =>
              (d && Math.max(0, Math.round((Date.parse(d + 'T12:00') - today.getTime()) / 86400000))) || null,
          ),
        }
      : {}
  return (
    <Journey
      user={!!user}
      initial={{ ...values, ...(exam >= 0 ? { exam } : {}) }}
      save={save}
      busy={saving}
      error={error}
    />
  )
}
