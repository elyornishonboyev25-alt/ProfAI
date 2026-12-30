import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, RefreshCw } from 'lucide-react'
import LanguageSelector from '@/components/layout/LanguageSelector'
import { apiClient } from '@/lib/apiClient'
import { clearWelcomeDraft, getWelcomeDraft, hasPendingWelcomeGoal } from './StartOnboarding'
import { useAuthStore } from '@/store/authStore'
import { remainingOfferSeconds } from '@/features/billing/catalog'
import { useBillingText } from '@/features/billing/copy'
import './welcome-bonus.css'

const segments = [10, 20, 30, 15, 40, 50]
const duration = 3200
type Phase = 'loading' | 'failed' | 'ready' | 'spinning' | 'won' | 'claiming' | 'claimed'
type Welcome = { bonusClaimedAt: string | null; targetExam: string | null; serverNow: string }

export default function WelcomeBonus() {
  const t = useBillingText()
  const navigate = useNavigate()
  const owner = useAuthStore((s) => s.user?.id)
  const [phase, setPhase] = useState<Phase>('loading')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [expires, setExpires] = useState<number | null>(null)
  const won = phase === 'won' || phase === 'claimed' || phase === 'claiming'
  const spinning = phase === 'spinning'
  useEffect(() => {
    let live = true
    async function load() {
      const data = await apiClient.get<Welcome>('/billing/welcome')
      if (!live) return
      const goal = getWelcomeDraft()
      if (owner && hasPendingWelcomeGoal(owner) && goal.exam && goal.timeframe) {
        await apiClient.post('/billing/welcome/goals', goal)
        if (!live) return
        clearWelcomeDraft()
      } else if (!data.targetExam) {
        navigate('/welcome/setup', { replace: true })
        return
      }
      if (data.bonusClaimedAt) {
        const seconds = remainingOfferSeconds(data.bonusClaimedAt, Date.parse(data.serverNow))
        if (!seconds) {
          navigate('/premium', { replace: true })
          return
        }
        setExpires(Date.now() + seconds * 1000)
        setPhase('claimed')
      } else setPhase('ready')
    }
    void load().catch((e) => {
      if (live) {
        setError(e.message)
        setPhase('failed')
      }
    })
    return () => {
      live = false
    }
  }, [navigate, owner, retry])

  useEffect(() => {
    if (!expires) return
    const id = setTimeout(() => navigate('/premium', { replace: true }), Math.max(0, expires - Date.now()))
    return () => clearTimeout(id)
  }, [expires, navigate])

  useEffect(() => {
    if (!spinning) return
    const id = setTimeout(
      () => setPhase('won'),
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : duration,
    )
    return () => clearTimeout(id)
  }, [spinning])

  async function claim() {
    if (phase !== 'won' && phase !== 'claimed') return
    setError('')
    try {
      if (phase === 'won') {
        setPhase('claiming')
        const data = await apiClient.post<Pick<Welcome, 'bonusClaimedAt' | 'serverNow'>>(
          '/billing/welcome/claim',
          {},
        )
        if (!data.bonusClaimedAt || !remainingOfferSeconds(data.bonusClaimedAt, Date.parse(data.serverNow))) {
          navigate('/premium', { replace: true })
          return
        }
      } else if (expires && Date.now() >= expires) {
        navigate('/premium', { replace: true })
        return
      }
      const params = new URLSearchParams({ welcome: '1' })
      try {
        const plan = sessionStorage.getItem('ivygoo:welcome-selected-plan')
        if (plan) params.set('plan', plan)
        sessionStorage.removeItem('ivygoo:welcome-selected-plan')
      } catch {
        // Storage may be unavailable. The offer still applies without a preselected plan.
      }
      navigate('/premium?' + params)
    } catch (e) {
      setPhase('won')
      setError(
        e instanceof Error
          ? e.message
          : t('Unable to claim your bonus.', 'Bonusni olishda xatolik yuz berdi.', 'Не удалось получить бонус.'),
      )
    }
  }
  return (
    <div className="welcome-bonus">
      <header>
        <Link to="/" aria-label="IvyGoo" />
        <LanguageSelector />
      </header>
      <main>
        <div
          aria-hidden="true"
          className="bonus-wheel"
          data-turn={spinning ? 'moving' : won ? 'finished' : 'idle'}
          style={{ '--duration': duration + 'ms' } as React.CSSProperties}
        >
          <div className="bonus-face">
            {segments.map((amount, i) => (
              <span
                key={amount}
                style={{
                  transform:
                    'rotate(' + (i * 60 + 30) + 'deg) translateY(-2.52em) rotate(' + (-i * 60 - 30) + 'deg)',
                }}
              >
                <b>{amount}%</b>
              </span>
            ))}
          </div>
          <i className="bonus-hub" />
          <i className="bonus-pin" />
        </div>
        <section className="bonus-copy">
          <i className="bonus-gift" aria-hidden="true" />
          <div aria-live="polite">
            <h1>
              {won
                ? t('Your bonus is unlocked!', 'Bonusingiz ochildi!', 'Ваш бонус открыт!')
                : t('Unlock your welcome bonus', 'Xush kelibsiz bonusini oching', 'Откройте приветственный бонус')}
            </h1>
            {won ? (
              <>
                <strong>50% OFF</strong>
                {phase !== 'claimed' && (
                  <p>
                    {t(
                      'Claim to start your 10-minute offer.',
                      'Chegirmani olganingizdan keyin 10 daqiqa vaqtingiz bo‘ladi.',
                      'После получения скидка действует 10 минут.',
                    )}
                  </p>
                )}
              </>
            ) : (
              <p>
                {t(
                  'Spin to reveal your guaranteed 50% welcome offer.',
                  'Kafolatlangan 50% bonusni ochish uchun aylantiring.',
                  'Откройте гарантированный бонус 50%.',
                )}
              </p>
            )}
          </div>
          <button
            className="bonus-primary"
            disabled={spinning || phase === 'claiming' || phase === 'loading'}
            onClick={() => {
              if (phase === 'failed') {
                setError('')
                setPhase('loading')
                setRetry((n) => n + 1)
              } else if (phase === 'ready') setPhase('spinning')
              else if (won) void claim()
            }}
          >
            {won ? (
              <>
                {phase === 'claimed'
                  ? t('View my offer', 'Taklifni ko‘rish', 'Посмотреть предложение')
                  : t('Claim my discount', 'Chegirmani olish', 'Получить скидку')}
                <ArrowRight />
              </>
            ) : (
              <>
                <RefreshCw />
                {phase === 'failed'
                  ? t('Try again', 'Qayta urinish', 'Повторить')
                  : spinning
                    ? t('Unlocking…', 'Ochilmoqda…', 'Открываем…')
                    : t('Spin', 'Aylantirish', 'Крутить')}
              </>
            )}
          </button>
          {error && <p role="alert">{error}</p>}
          <Link className="bonus-free" to="/welcome/free">
            {t('Continue with a free test', 'Bepul test bilan davom etish', 'Продолжить с бесплатным тестом')}
          </Link>
        </section>
      </main>
    </div>
  )
}
