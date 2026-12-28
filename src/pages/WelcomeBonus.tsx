import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Gift, Sparkles } from 'lucide-react'
import { BrandLogo } from '@/components/brand/BrandLogo'
import { apiClient } from '@/lib/apiClient'
import { clearWelcomeDraft, getWelcomeDraft, hasPendingWelcomeGoal } from './StartOnboarding'
import { useAuthStore } from '@/store/authStore'
import { remainingOfferSeconds } from '@/features/billing/catalog'
import { useBillingText } from '@/features/billing/copy'
import '@/styles/launch.css'

const SEGMENTS = ['10%', '20%', '30%', '15%', '40%', '50%']
export default function WelcomeBonus() {
  const t = useBillingText(),
    navigate = useNavigate()
  const [spinning, setSpinning] = useState(false),
    [won, setWon] = useState(false),
    [claimed, setClaimed] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  useEffect(() => {
    let live = true
    void apiClient
      .get<{ bonusClaimedAt: string | null; targetExam: string | null; serverNow: string }>('/billing/welcome')
      .then(async (data) => {
        if (!live) return
        if (data.bonusClaimedAt) {
          setClaimed(true)
          setWon(true)
        }
        const goal = getWelcomeDraft()
        const owner=useAuthStore.getState().user?.id
        if (owner && hasPendingWelcomeGoal(owner) && goal.exam && goal.timeframe) {
          await apiClient.post('/billing/welcome/goals', goal)
          clearWelcomeDraft()
        } else if (!data.targetExam) {
          navigate('/welcome/setup', { replace: true })
          return
        }
        if (live && data.bonusClaimedAt && remainingOfferSeconds(data.bonusClaimedAt, Date.parse(data.serverNow)) === 0) {
          navigate('/premium', { replace: true })
        }
      })
      .catch((e) => {
        if (live) setError(e.message)
      })
    return () => {
      live = false
    }
  }, [navigate])
  const spin = () => {
    if (spinning || won) return
    setSpinning(true)
  }
  useEffect(() => {
    if (!spinning) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const id = window.setTimeout(
      () => {
        setSpinning(false)
        setWon(true)
      },
      reduced ? 100 : 3000
    )
    return () => clearTimeout(id)
  }, [spinning])
  async function claim() {
    setBusy(true)
    setError('')
    try {
      await apiClient.post('/billing/welcome/claim', {})
      const params = new URLSearchParams({welcome:'1'})
      try {
        const selected=sessionStorage.getItem('ivygoo:welcome-selected-plan')
        if(selected)params.set('plan',selected)
        sessionStorage.removeItem('ivygoo:welcome-selected-plan')
      } catch {}
      navigate(`/premium?${params}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to claim your bonus.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="launch-flow">
      <header className="launch-flow-header">
        <Link to="/dashboard">
          <BrandLogo height={42} />
        </Link>
        <Link to="/welcome/free">{t('Continue free', 'Bepul davom etish', 'Продолжить бесплатно')}</Link>
      </header>
      <main className="launch-flow-content launch-wheel-content">
        <div className="launch-gift-icon">
          <Gift size={30} />
        </div>
        <h1>
          {t('Unlock your welcome bonus', 'Xush kelibsiz bonusini oching', 'Откройте приветственный бонус')}
        </h1>
        <p>
          {t(
            'Spin to reveal your guaranteed 50% welcome offer.',
            'Kafolatlangan 50% bonusni ochish uchun aylantiring.',
            'Откройте гарантированный бонус 50%.'
          )}
        </p>
        <div className="launch-wheel-wrap">
          <div className="launch-wheel-pointer" />
          <div
            className={`launch-wheel ${spinning ? 'spinning' : ''} ${won ? 'won' : ''}`}
            aria-label="50 percent welcome bonus"
          >
            {SEGMENTS.map((segment, index) => (
              <span
                key={segment}
                style={{
                  transform: `rotate(${index * 60 + 30}deg) translateY(-109px) rotate(-${index * 60 + 30}deg)`,
                }}
              >
                {segment}
              </span>
            ))}
            <i>
              <Sparkles size={30} />
            </i>
          </div>
        </div>
        {won ? (
          <div className="launch-win-card" role="status">
            {!claimed && (
              <div className="launch-confetti" aria-hidden="true">
                {Array.from({ length: 18 }, (_, i) => (
                  <i
                    key={i}
                    style={{
                      left: `${i * 5.4}%`,
                      animationDelay: `${(i % 6) * 55}ms`,
                      background: ['#527eb5', '#a9c3e5', '#c58a25'][i % 3],
                    }}
                  />
                ))}
              </div>
            )}
            <Sparkles size={26} />
            <h2>{t('Your bonus is unlocked!', 'Bonusingiz ochildi!', 'Ваш бонус открыт!')}</h2>
            <strong>50% OFF</strong>
            {!claimed && <p>{t('Claim to start your 10-minute offer.', 'Chegirmani olganingizdan keyin 10 daqiqa vaqtingiz bo‘ladi.', 'После получения скидка действует 10 минут.')}</p>}
            <button className="launch-primary" disabled={busy} onClick={() => void claim()}>
              {claimed
                ? t('View my offer', 'Taklifni ko‘rish', 'Посмотреть предложение')
                : t('Claim my discount', 'Chegirmani olish', 'Получить скидку')}
              <ArrowRight size={18} />
            </button>
          </div>
        ) : (
          <button className="launch-primary launch-spin-button" disabled={spinning} onClick={spin}>
            {spinning ? t('Unlocking…', 'Ochilmoqda…', 'Открываем…') : t('Spin', 'Aylantirish', 'Крутить')}
          </button>
        )}
        {error && <p role="alert">{error}</p>}
        <Link className="launch-flow-skip" to="/welcome/free">
          {t('Continue with a free test', 'Bepul test bilan davom etish', 'Продолжить с бесплатным тестом')}
        </Link>
      </main>
    </div>
  )
}
