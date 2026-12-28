import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BookOpen, Check, Gift, ShieldCheck, Target } from 'lucide-react'
import { BrandLogo } from '@/components/brand/BrandLogo'
import EmailCodeForm, { type EmailAuthSession } from '@/components/auth/EmailCodeForm'
import GoogleAuthButton from '@/components/auth/GoogleAuthButton'
import { useAuthStore } from '@/store/authStore'
import { apiClient } from '@/lib/apiClient'
import { finishAccountAccess } from '@/lib/finishAccountAccess'
import { useBillingText } from '@/features/billing/copy'
import { accountReturnPath } from '@/utils/accountAccess'
import '@/styles/launch.css'
import '@/styles/gmail-access.css'

type Exam = 'IELTS' | 'SAT' | 'BOTH'
type Goal = { exam: Exam | null; ielts: number | null; sat: number | null; timeframe: string | null }
const draftKey = 'ivygoo:welcome-plan:v1'
const initial: Goal = { exam: null, ielts: null, sat: null, timeframe: null }
function restored(): Goal {
  try {
    return { ...initial, ...JSON.parse(sessionStorage.getItem(draftKey) || '{}') }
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
  } catch {}
}
export function hasPendingWelcomeGoal(owner: string) {
  try { return sessionStorage.getItem(`${draftKey}:owner`) === owner } catch { return false }
}
export default function StartOnboarding() {
  const t = useBillingText(),
    navigate = useNavigate(),
    location = useLocation(),
    user = useAuthStore((s) => s.user)
  const [goal, setGoal] = useState(() => {
    const draft = restored()
    const exam = location.state?.exam
    return exam === 'IELTS' || exam === 'SAT' ? { ...draft, exam: exam as Exam } : draft
  })
  const [step, setStep] = useState(() => {
    if (location.state?.exam) return 0
    try {
      return Math.max(0, Math.min(4, Number(sessionStorage.getItem(`${draftKey}:step`) || 0)))
    } catch {
      return 0
    }
  })
  const [error, setError] = useState('')
  const stages = [
    'exam',
    ...(!goal.exam || goal.exam === 'IELTS' || goal.exam === 'BOTH' ? ['ielts'] : []),
    ...(goal.exam === 'SAT' || goal.exam === 'BOTH' ? ['sat'] : []),
    'timeframe',
    'email',
  ]
  const timeframes = [
    ['MONTH', t('Less than a month', 'Bir oydan kam', 'Меньше месяца')],
    ['QUARTER', t('1–3 months', '1–3 oy', '1–3 месяца')],
    ['HALF_YEAR', t('3–6 months', '3–6 oy', '3–6 месяцев')],
    ['UNDECIDED', t('No date yet', 'Hali sana yo‘q', 'Пока нет даты')],
  ]
  const stage = stages[Math.min(step, stages.length - 1)]
  useEffect(() => {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(goal))
      sessionStorage.setItem(`${draftKey}:step`, String(step))
    } catch {}
  }, [goal, step])
  const choose = (values: Partial<Goal>) => {
    setGoal((old) => ({ ...old, ...values }))
    setStep((n) => n + 1)
  }
  const save = async () => {
    if (!goal.exam || !goal.timeframe) throw new Error('Complete your study goals.')
    await apiClient.post('/billing/welcome/goals', goal)
    clearWelcomeDraft()
    navigate('/welcome', { replace: true })
  }
  const finish = async (payload: EmailAuthSession, method = 'email_code') => {
    if (payload.isNewUser === false) {
      clearWelcomeDraft()
      await finishAccountAccess(payload, accountReturnPath(location.state?.from), method)
      return
    }
    try {
      sessionStorage.setItem(`${draftKey}:owner`, payload.user.id)
      const requested = new URLSearchParams(location.state?.from?.search ?? '').get('plan')
      if (requested && /^MAX_(?:1|3|12)$/.test(requested)) sessionStorage.setItem('ivygoo:welcome-selected-plan', requested)
      else sessionStorage.removeItem('ivygoo:welcome-selected-plan')
    } catch {}
    await finishAccountAccess(payload, '/welcome', method)
  }
  const google = async (idToken: string) => {
    const payload = await apiClient.post<EmailAuthSession>(
      '/auth/google',
      { idToken, allowCreate: true },
      { auth: false }
    )
    await finish(payload, 'google')
  }
  const title =
    stage === 'exam'
      ? t(
          'What do you want to prepare for?',
          'Qaysi imtihonga tayyorlanmoqchisiz?',
          'К какому экзамену вы готовитесь?'
        )
      : stage === 'ielts'
        ? t('What is your IELTS target band?', 'IELTS maqsadingiz nechchi?', 'Какой ваш целевой балл IELTS?')
        : stage === 'sat'
          ? t('What is your SAT target score?', 'SAT maqsadingiz nechchi?', 'Какой ваш целевой балл SAT?')
          : stage === 'timeframe'
            ? t(
                'When do you plan to take the exam?',
                'Imtihonni qachon topshirmoqchisiz?',
                'Когда вы планируете экзамен?'
              )
            : t('Your plan is ready!', 'Rejangiz tayyor!', 'Ваш план готов!')
  return (
    <div className="launch-flow">
      <header className="launch-flow-header">
        <button
          type="button"
          aria-label="Previous step"
          onClick={() => (step === 0 ? navigate('/') : setStep((n) => n - 1))}
        >
          <ArrowLeft size={20} />
        </button>
        <Link to="/">
          <BrandLogo height={42} />
        </Link>
        <span>
          {step + 1} / {stages.length}
        </span>
      </header>
      <div className="launch-flow-progress">
        <i style={{ width: `${((step + 1) / stages.length) * 100}%` }} />
      </div>
      <main className="launch-flow-content" key={stage}>
        <h1>{title}</h1>
        <p>
          {stage === 'email'
            ? t(
                'Save your personal plan and unlock your welcome bonus.',
                'Shaxsiy rejangizni saqlang va bonusni oching.',
                'Сохраните план и получите приветственный бонус.'
              )
            : t(
                'We will tailor the experience to your goal.',
                'Tayyorgarlikni maqsadingizga moslaymiz.',
                'Мы подберём подготовку под вашу цель.'
              )}
        </p>
        {stage === 'exam' && (
          <div className="launch-exam-choices">
            {(
              [
                {
                  name: 'IELTS',
                  text: 'Listening · Reading · Writing · Speaking',
                  icon: BookOpen,
                  exam: 'IELTS',
                },
                { name: 'Digital SAT', text: 'Math · Reading & Writing', icon: Target, exam: 'SAT' },
                {
                  name: t('Both exams', 'Ikkalasi ham', 'Оба экзамена'),
                  text: 'IELTS + SAT',
                  icon: Check,
                  exam: 'BOTH',
                },
              ] as const
            ).map(({ name, text, icon: Icon, exam }) => (
              <button
                key={exam}
                aria-pressed={goal.exam === exam}
                onClick={() =>
                  choose({
                    exam,
                    ielts: exam === 'SAT' ? null : goal.ielts,
                    sat: exam === 'IELTS' ? null : goal.sat,
                  })
                }
              >
                <Icon size={31} />
                <div>
                  <strong>{name}</strong>
                  <small>{text}</small>
                </div>
                <ArrowRight />
              </button>
            ))}
          </div>
        )}
        {stage === 'ielts' && (
          <div className="launch-score-options">
            {Array.from({ length: 11 }, (_, i) => 4 + i * 0.5).map((score) => (
              <button key={score} onClick={() => choose({ ielts: score })}>
                {score.toFixed(1)}
              </button>
            ))}
          </div>
        )}
        {stage === 'sat' && (
          <div className="launch-score-options">
            {[1000, 1100, 1200, 1300, 1400, 1450, 1500, 1550, 1600].map((score) => (
              <button key={score} onClick={() => choose({ sat: score })}>
                {score}
              </button>
            ))}
          </div>
        )}
        {stage === 'timeframe' && (
          <div className="launch-score-options launch-time-options">
            {timeframes.map(([value, label]) => (
              <button key={value} onClick={() => choose({ timeframe: value })}>
                {label}
              </button>
            ))}
          </div>
        )}
        {stage === 'email' && (
          <>
            <dl className="study-goal-summary">
              {goal.ielts !== null && <div><dt>IELTS</dt><dd>{goal.ielts.toFixed(1)}</dd></div>}
              {goal.sat !== null && <div><dt>Digital SAT</dt><dd>{goal.sat}</dd></div>}
              <div><dt>{t('Exam date', 'Imtihon muddati', 'До экзамена')}</dt><dd>{timeframes.find(([id]) => id === goal.timeframe)?.[1]}</dd></div>
            </dl>
            <div className="launch-bonus-notice">
              <Gift size={25} />
              <span>
                {t(
                  'Your welcome bonus is ready to unlock.',
                  'Xush kelibsiz bonusingiz tayyor.',
                  'Ваш приветственный бонус готов.'
                )}
              </span>
            </div>
            {user ? (
              <button
                className="launch-primary"
                onClick={() => void save().catch((e) => setError(e.message))}
              >
                Continue <ArrowRight />
              </button>
            ) : (
              <>
                <EmailCodeForm intent="create-account" onAuthenticated={finish} />
                <div className="launch-auth-divider">OR</div>
                <GoogleAuthButton mode="signup" onCredential={google} promptOnMount={false} />
              </>
            )}
            <p className="launch-flow-safe">
              <ShieldCheck size={17} />{' '}
              {t(
                'Your Gmail password is never requested.',
                'Gmail parolingiz hech qachon so‘ralmaydi.',
                'Мы никогда не запрашиваем ваш пароль Gmail.'
              )}
            </p>
            {error && <p role="alert">{error}</p>}
          </>
        )}
      </main>
      <footer>
        <Link to="/login">
          {t('Already have an account? Log in', 'Akkauntingiz bormi? Kirish', 'Уже есть аккаунт? Войти')}
        </Link>
      </footer>
    </div>
  )
}
