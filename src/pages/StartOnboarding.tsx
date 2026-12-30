import { type ComponentProps, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Gift,
  ShieldCheck,
  Target,
} from 'lucide-react'
import ProductObject from '@/components/brand/ProductObject'
import StudioAccess from '@/components/auth/StudioAccess'
import EmailCodeForm, {
  type EmailAuthSession,
} from '@/components/auth/EmailCodeForm'
import GoogleAuthButton from '@/components/auth/GoogleAuthButton'
import { useAuthStore } from '@/store/authStore'
import { apiClient } from '@/lib/apiClient'
import { finishAccountAccess } from '@/lib/finishAccountAccess'
import { useBillingText } from '@/features/billing/copy'
import { accountReturnPath } from '@/utils/accountAccess'
import '@/styles/launch.css'
import '@/styles/gmail-access.css'
import './welcome-setup.css'

type Exam = 'IELTS' | 'SAT' | 'BOTH'
type Goal = {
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
function SetupFrame({
  children,
  onBack,
  step = 1,
  total = 1,
  steps,
}: ComponentProps<typeof StudioAccess>) {
  const t = useBillingText()
  return (
    <div className="plan-setup">
      <header>
        <Link to="/" aria-label="IvyGoo" />
        <button type="button" onClick={onBack}>
          <ArrowLeft />
          {t('Back', 'Orqaga', 'Назад')}
        </button>
      </header>
      <main className={step === 1 ? 'plan-intro' : 'plan-editor'}>
        <div className="plan-target" aria-hidden="true" />
        <section>
          {step > 1 && (
            <div className="plan-progress" aria-live="polite">
              {steps?.[step - 1]} · {step - 1} / {total - 1}
              <progress value={step - 1} max={total - 1} />
            </div>
          )}
          {children}
        </section>
      </main>
    </div>
  )
}
export default function StartOnboarding() {
  const t = useBillingText(),
    navigate = useNavigate(),
    location = useLocation(),
    user = useAuthStore((s) => s.user)
  const setup = location.pathname === '/welcome/setup'
  const Frame = setup ? SetupFrame : StudioAccess
  const [saving, setSaving] = useState(false)
  const [goal, setGoal] = useState(() => {
    const draft = restored()
    const exam = location.state?.exam
    return exam === 'IELTS' || exam === 'SAT'
      ? { ...draft, exam: exam as Exam }
      : draft
  })
  const [step, setStep] = useState(() => {
    if (location.state?.exam) return 0
    try {
      return Math.max(
        0,
        Math.min(4, Number(sessionStorage.getItem(`${draftKey}:step`) || 0)),
      )
    } catch {
      return 0
    }
  })
  const [intro, setIntro] = useState(() => {
    try {
      return (
        !location.state?.exam &&
        sessionStorage.getItem(`${draftKey}:step`) === null
      )
    } catch {
      return true
    }
  })
  const [error, setError] = useState('')
  const stages = [
    'exam',
    ...(!goal.exam || goal.exam === 'IELTS' || goal.exam === 'BOTH'
      ? ['ielts']
      : []),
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
      if (intro) sessionStorage.removeItem(`${draftKey}:step`)
    } catch {
      // Storage can be unavailable in private browsing.
    }
  }, [goal, step, intro])
  const choose = (values: Partial<Goal>) => {
    setError('')
    setGoal((old) => ({ ...old, ...values }))
    setStep((n) => n + 1)
  }
  const save = async () => {
    if (!goal.exam || !goal.timeframe)
      throw new Error('Complete your study goals.')
    await apiClient.post('/billing/welcome/goals', goal)
    clearWelcomeDraft()
    navigate('/welcome', { replace: true })
  }
  const finish = async (payload: EmailAuthSession, method = 'email_code') => {
    if (payload.isNewUser === false && (!goal.exam || !goal.timeframe)) {
      clearWelcomeDraft()
      await finishAccountAccess(
        payload,
        accountReturnPath(location.state?.from),
        method,
      )
      return
    }
    try {
      sessionStorage.setItem(`${draftKey}:owner`, payload.user.id)
      const requested = new URLSearchParams(
        location.state?.from?.search ?? '',
      ).get('plan')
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
  const stageLabels: Record<string, string> = {
    exam: t('Choose your exam', 'Imtihon tanlash', 'Ваш экзамен'),
    ielts: t('IELTS target', 'IELTS maqsadi', 'Цель IELTS'),
    sat: t('SAT target', 'SAT maqsadi', 'Цель SAT'),
    timeframe: t('Your timeline', 'Muddat', 'Ваш срок'),
    email: user
      ? t('Your plan', 'Rejangiz', 'Ваш план')
      : t('Create account', 'Akkaunt yaratish', 'Создать аккаунт'),
  }
  const journeySteps = [
    t('Get started', 'Boshlash', 'Начало'),
    ...stages.map((item) => stageLabels[item]),
  ]
  const title =
    stage === 'exam'
      ? t(
          'What do you want to prepare for?',
          'Qaysi imtihonga tayyorlanmoqchisiz?',
          'К какому экзамену вы готовитесь?',
        )
      : stage === 'ielts'
        ? t(
            'What is your IELTS target band?',
            'IELTS maqsadingiz nechchi?',
            'Какой ваш целевой балл IELTS?',
          )
        : stage === 'sat'
          ? t(
              'What is your SAT target score?',
              'SAT maqsadingiz nechchi?',
              'Какой ваш целевой балл SAT?',
            )
          : stage === 'timeframe'
            ? t(
                'When do you plan to take the exam?',
                'Imtihonni qachon topshirmoqchisiz?',
                'Когда вы планируете экзамен?',
              )
            : t('Your plan is ready!', 'Rejangiz tayyor!', 'Ваш план готов!')
  return (
    <Frame
      mode="start"
      step={intro ? 1 : step + 2}
      total={stages.length + 1}
      steps={journeySteps}
      onBack={() =>
        saving
          ? undefined
          : intro
            ? navigate('/')
            : step === 0
              ? setIntro(true)
              : setStep((n) => n - 1)
      }
    >
      {intro ? (
        <div className={setup ? 'plan-copy' : 'access-stage access-welcome'}>
          {!setup && <ProductObject kind="target" />}
          <span className={setup ? 'plan-label' : 'access-eyebrow'}>
            IELTS + DIGITAL SAT
          </span>
          <h1>
            {t(
              'Big goals. A clear way forward.',
              'Katta maqsad. Aniq yo‘l.',
              'Большие цели. Понятный путь.',
            )}
          </h1>
          <p>
            {t(
              'Choose your exam, set your target and build your personal study plan.',
              'Imtihon va maqsadingizni tanlab, shaxsiy tayyorgarlik rejangizni tuzing.',
              'Выберите экзамен и цель, чтобы составить личный план подготовки.',
            )}
          </p>
          <div className={setup ? 'plan-benefits' : 'access-benefits'}>
            <span>
              {setup && <Check />}
              {t('Full exam practice', 'To‘liq imtihon', 'Полный экзамен')}
            </span>
            <span>
              {setup && <Check />}
              {t('Detailed feedback', 'Batafsil tahlil', 'Подробный разбор')}
            </span>
            <span>
              {setup && <Check />}
              {t(
                'Progress tracking',
                'Natijalar tarixi',
                'Отслеживание прогресса',
              )}
            </span>
          </div>
          <button
            className={setup ? 'plan-action' : 'launch-primary'}
            onClick={() => setIntro(false)}
          >
            {t('Build my plan', 'Rejamni tuzish', 'Создать мой план')}
            <ArrowRight size={20} />
          </button>
        </div>
      ) : (
        <div className="access-stage" key={stage}>
          <h1>{title}</h1>
          <p>
            {stage === 'email'
              ? t(
                  'Save your personal plan and unlock your welcome bonus.',
                  'Shaxsiy rejangizni saqlang va bonusni oching.',
                  'Сохраните план и получите приветственный бонус.',
                )
              : t(
                  'We will tailor the experience to your goal.',
                  'Tayyorgarlikni maqsadingizga moslaymiz.',
                  'Мы подберём подготовку под вашу цель.',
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
                  {
                    name: 'Digital SAT',
                    text: 'Math · Reading & Writing',
                    icon: Target,
                    exam: 'SAT',
                  },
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
              {Array.from({ length: 11 }, (_, i) => 4 + i * 0.5).map(
                (score) => (
                  <button
                    key={score}
                    aria-pressed={score === goal.ielts}
                    onClick={() => choose({ ielts: score })}
                  >
                    {score.toFixed(1)}
                  </button>
                ),
              )}
            </div>
          )}
          {stage === 'sat' && (
            <div className="launch-score-options">
              {[1000, 1100, 1200, 1300, 1400, 1450, 1500, 1550, 1600].map(
                (score) => (
                  <button
                    key={score}
                    aria-pressed={score === goal.sat}
                    onClick={() => choose({ sat: score })}
                  >
                    {score}
                  </button>
                ),
              )}
            </div>
          )}
          {stage === 'timeframe' && (
            <div className="launch-score-options launch-time-options">
              {timeframes.map(([value, label]) => (
                <button
                  key={value}
                  aria-pressed={value === goal.timeframe}
                  onClick={() => choose({ timeframe: value })}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {stage === 'email' && (
            <>
              <dl className="study-goal-summary">
                {goal.ielts !== null && (
                  <div>
                    <dt>IELTS</dt>
                    <dd>{goal.ielts.toFixed(1)}</dd>
                  </div>
                )}
                {goal.sat !== null && (
                  <div>
                    <dt>Digital SAT</dt>
                    <dd>{goal.sat}</dd>
                  </div>
                )}
                <div>
                  <dt>{t('Exam date', 'Imtihon muddati', 'До экзамена')}</dt>
                  <dd>
                    {timeframes.find(([id]) => id === goal.timeframe)?.[1]}
                  </dd>
                </div>
              </dl>
              <div className="launch-bonus-notice">
                <Gift size={25} />
                <span>
                  {t(
                    'Your welcome bonus is ready to unlock.',
                    'Xush kelibsiz bonusingiz tayyor.',
                    'Ваш приветственный бонус готов.',
                  )}
                </span>
              </div>
              {user ? (
                <button
                  className={setup ? 'plan-action' : 'launch-primary'}
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true)
                    setError('')
                    try {
                      await save()
                    } catch (e) {
                      setError(
                        e instanceof Error
                          ? e.message
                          : t(
                              'Try again',
                              'Qayta urining',
                              'Повторите попытку',
                            ),
                      )
                    } finally {
                      setSaving(false)
                    }
                  }}
                >
                  {saving
                    ? t('Saving…', 'Saqlanmoqda…', 'Сохранение…')
                    : t('Continue', 'Davom etish', 'Продолжить')}{' '}
                  <ArrowRight />
                </button>
              ) : (
                <>
                  <EmailCodeForm
                    intent="create-account"
                    onAuthenticated={finish}
                  />
                  <div className="launch-auth-divider">OR</div>
                  <GoogleAuthButton
                    mode="signup"
                    onCredential={google}
                    promptOnMount={false}
                  />
                </>
              )}
              {!user && (
                <p className="launch-flow-safe">
                  <ShieldCheck size={17} />{' '}
                  {t(
                    'Your Gmail password is never requested.',
                    'Gmail parolingiz hech qachon so‘ralmaydi.',
                    'Мы никогда не запрашиваем ваш пароль Gmail.',
                  )}
                </p>
              )}
              {error && <p role="alert">{error}</p>}
            </>
          )}
        </div>
      )}
      {(!setup || (!intro && !user)) && (
        <footer className="access-note">
          <Link to="/login">
            {t(
              'Already have an account? Log in',
              'Akkauntingiz bormi? Kirish',
              'Уже есть аккаунт? Войти',
            )}
          </Link>
        </footer>
      )}
    </Frame>
  )
}
