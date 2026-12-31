import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Journey, type SavedPlan } from '@/features/planner/Planner'
import EmailCodeForm, { type EmailAuthSession } from '@/components/auth/EmailCodeForm'
import GoogleAuthButton from '@/components/auth/GoogleAuthButton'
import { useAuthStore } from '@/store/authStore'
import { apiClient } from '@/lib/apiClient'
import { finishAccountAccess } from '@/lib/finishAccountAccess'

import { accountReturnPath } from '@/utils/accountAccess'
import '@/styles/launch.css'
import '@/styles/gmail-access.css'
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
      navigate(location.state?.editing ? '/dashboard' : '/welcome', { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Please try again.')
    } finally {
      setSaving(false)
    }
  }
  const finish = async (payload: EmailAuthSession, method = 'email_code') => {
    if (payload.isNewUser === false && (!goal.exam || !goal.timeframe)) {
      clearWelcomeDraft()
      await finishAccountAccess(payload, accountReturnPath(location.state?.from), method)
      return
    }
    try {
      sessionStorage.setItem(`${draftKey}:owner`, payload.user.id)
      const requested = new URLSearchParams(location.state?.from?.search ?? '').get('plan')
      if (requested && /^MAX_(?:1|3|12)$/.test(requested))
        sessionStorage.setItem('ivygoo:welcome-selected-plan', requested)
      else sessionStorage.removeItem('ivygoo:welcome-selected-plan')
    } catch {
      // Storage can be unavailable in private browsing.
    }
    const destination = payload.isNewUser === false ? accountReturnPath(location.state?.from) : '/welcome'
    await finishAccountAccess(payload, destination, method, async () => {
      await apiClient.post('/billing/welcome/goals', goal)
      clearWelcomeDraft()
    })
  }
  const google = async (idToken: string) => {
    const payload = await apiClient.post<EmailAuthSession>(
      '/auth/google',
      { idToken, allowCreate: true },
      { auth: false },
    )
    await finish(payload, 'google')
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
    >
      <EmailCodeForm intent="create-account" onAuthenticated={finish} />
      <div className="divider">or</div>
      <GoogleAuthButton mode="signup" onCredential={google} promptOnMount={false} />
    </Journey>
  )
}
