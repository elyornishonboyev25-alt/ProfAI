import { useEffect, useRef, useState } from 'react'
import { Star, X } from 'lucide-react'
import { apiClient } from '@/lib/apiClient'
import { useAuthStore } from '@/store/authStore'
import { useBillingStore } from './store'
import { useBillingText } from './copy'
import { hasPremiumAccess } from '@/utils/premiumAccess'
import '@/styles/launch.css'

const completedEvent = 'ivygoo:exam-completed'
type Completion = { resource: string; title: string }
export function reportCompletedExam(resource: string, title: string) {
  const user=useAuthStore.getState().user
  if (typeof window === 'undefined' || !user) return
  const {wallet,userId}=useBillingStore.getState()
  if(userId===user.id && wallet?.welcome?.freeResource===resource) {
    useBillingStore.setState({wallet:{...wallet,welcome:{...wallet.welcome,freeCompletedAt:new Date().toISOString()}}})
  }
  window.dispatchEvent(new CustomEvent<Completion>(completedEvent, { detail: { resource, title } }))
}
export function permitExamRetake() {
  const user=useAuthStore.getState().user
  if(!user || hasPremiumAccess(user)) return true
  window.dispatchEvent(new CustomEvent('profai:premium-required',{detail:'content'}))
  return false
}
export default function ExperienceFeedback() {
  const user = useAuthStore((s) => s.user?.id),
    t = useBillingText()
  const [open, setOpen] = useState(false),
    [rating, setRating] = useState(0),
    [comment, setComment] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const focusable = () =>
      Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled), textarea') ?? [])
    focusable()[0]?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        return
      }
      if (event.key !== 'Tab') return
      const nodes = focusable(),
        first = nodes[0],
        last = nodes[nodes.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      previous?.focus()
    }
  }, [open])
  useEffect(() => {
    setOpen(false)
    setRating(0)
    setComment('')
    if (!user) return
    const key = `ivygoo:feedback-pending:${user}`
    let running = false,
      alive = true
    const send = async (completion: Completion) => {
      if (running) return
      running = true
      try {
        try {
          sessionStorage.setItem(key, JSON.stringify(completion))
        } catch {}
        const response = await apiClient.post<{ show: boolean }>(
          '/billing/welcome/feedback/prompt',
          completion
        )
        try {
          sessionStorage.removeItem(key)
        } catch {}
        void useBillingStore.getState().refresh()
        if (alive && response.show) setOpen(true)
      } catch {
        /* Retry the recorded completion on the next connection. */
      } finally {
        running = false
      }
    }
    const event = (e: Event) => void send((e as CustomEvent<Completion>).detail)
    const retry = () => {
      try {
        const pending = sessionStorage.getItem(key)
        if (pending) void send(JSON.parse(pending))
      } catch {}
    }
    window.addEventListener(completedEvent, event)
    window.addEventListener('online', retry)
    retry()
    return () => {
      alive = false
      window.removeEventListener(completedEvent, event)
      window.removeEventListener('online', retry)
    }
  }, [user])
  if (!open) return null
  async function submit() {
    setBusy(true)
    setError('')
    try {
      await apiClient.post('/billing/welcome/feedback', { rating, comment })
      setOpen(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your feedback.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="launch-feedback-overlay" role="presentation">
      <section
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="experience-rating-title"
        className="launch-rating-card"
      >
        <button className="launch-rating-close" aria-label="Close feedback" onClick={() => setOpen(false)}>
          <X size={21} />
        </button>
        <div className="launch-rating-symbol">
          <Star size={32} />
        </div>
        <h2 id="experience-rating-title">
          {t('How was your IvyGoo experience?', 'IvyGoo tajribangiz qanday bo‘ldi?', 'Как вам IvyGoo?')}
        </h2>
        <p>
          {t(
            'Your feedback helps us improve your preparation.',
            'Fikringiz platformani yaxshilashga yordam beradi.',
            'Ваш отзыв поможет нам улучшить платформу.'
          )}
        </p>
        <div className="launch-rating-stars" role="group" aria-label="Rate from 1 to 5 stars">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              aria-label={`${n} stars`}
              aria-pressed={rating === n}
              onClick={() => setRating(n)}
            >
              <Star
                size={36}
                fill={n <= rating ? '#edb94c' : 'none'}
                color={n <= rating ? '#c58a25' : '#8195ae'}
              />
            </button>
          ))}
        </div>
        <label className="launch-rating-comment">
          {t(
            'Anything we can improve? (optional)',
            'Nimani yaxshilashimiz mumkin? (ixtiyoriy)',
            'Что можно улучшить? (необязательно)'
          )}
          <textarea rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="launch-primary" disabled={!rating || busy} onClick={() => void submit()}>
          {t('Send feedback', 'Fikrni yuborish', 'Отправить отзыв')}
        </button>
        <button className="launch-flow-skip" onClick={() => setOpen(false)}>
          {t('Not now', 'Hozir emas', 'Не сейчас')}
        </button>
      </section>
    </div>
  )
}
