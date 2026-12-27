import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, BookOpen, Headphones, Mic, PenLine, Target } from 'lucide-react'
import { BrandLogo } from '@/components/brand/BrandLogo'
import { getWelcomeDraft } from './StartOnboarding'
import { apiClient } from '@/lib/apiClient'
import { routeStudyResource } from '@/features/billing/BillingBoundary'
import { useBillingText } from '@/features/billing/copy'
import '@/styles/launch.css'
const choices = [
  {
    title: 'IELTS Reading',
    exam: 'IELTS',
    icon: BookOpen,
    path: '/test/reading/reading-roadmap-full-1',
    description: '40 questions · Reading comprehension',
  },
  {
    title: 'IELTS Listening',
    exam: 'IELTS',
    icon: Headphones,
    path: '/test/listening/ielts-listening-1',
    description: '40 questions · Listening practice',
  },
  {
    title: 'IELTS Writing',
    exam: 'IELTS',
    icon: PenLine,
    path: '/ielts/writing/test/writing-full-1',
    description: 'Task 1 & 2 · AI feedback',
  },
  {
    title: 'IELTS Speaking',
    exam: 'IELTS',
    icon: Mic,
    path: '/ielts/speaking/test/speaking-full-1',
    description: 'Three parts · AI assessment',
  },
  {
    title: 'SAT Math',
    exam: 'SAT',
    icon: Target,
    path: '/sat/mock/1/run?section=math',
    description: 'Digital SAT Math practice',
  },
  {
    title: 'SAT Reading & Writing',
    exam: 'SAT',
    icon: BookOpen,
    path: '/sat/mock/1/run?section=reading-writing',
    description: 'Digital SAT evidence and language',
  },
]
type TrialState = { freeResource: string | null; freeCompletedAt: string | null; targetExam: string | null }
export default function WelcomeFreeTest() {
  const navigate = useNavigate(),
    t = useBillingText(),
    [state, setState] = useState<TrialState | null>(null),
    [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    void apiClient
      .get<TrialState>('/billing/welcome')
      .then((data) => {
        if (alive) setState(data)
      })
      .catch((e) => {
        if (alive) setError(e.message)
      })
    return () => {
      alive = false
    }
  }, [])
  const exam = state?.targetExam ?? getWelcomeDraft().exam
  return (
    <div className="launch-flow">
      <header className="launch-flow-header">
        <Link to="/dashboard">
          <BrandLogo height={42} />
        </Link>
        <Link to="/dashboard">{t('Go to dashboard', 'Dashboardga o‘tish', 'На главную')}</Link>
      </header>
      <main className="launch-flow-content launch-trial-content">
        <h1>
          {state?.freeCompletedAt
            ? t(
                'You completed your free test.',
                'Bepul testingiz yakunlandi.',
                'Ваш бесплатный тест завершён.'
              )
            : t(
                'Try your first test for free.',
                'Birinchi testingizni bepul sinab ko‘ring.',
                'Попробуйте первый тест бесплатно.'
              )}
        </h1>
        <p>
          {t(
            'Choose one test and experience IvyGoo before you upgrade.',
            'Premium olishdan oldin bitta testni tanlang va ishlang.',
            'Выберите один тест перед оформлением Premium.'
          )}
        </p>
        {error && <p role="alert">{error}</p>}
        {!state && !error ? (
          <p role="status">{t('Loading your access…', 'Access yuklanmoqda…', 'Загрузка доступа…')}</p>
        ) : state?.freeCompletedAt ? (
          <Link className="launch-primary" to="/premium">
            {t('Unlock all tests', 'Barcha testlarni ochish', 'Открыть все тесты')}
            <ArrowRight />
          </Link>
        ) : (
          <div className="launch-trial-grid">
            {choices
              .filter((c) => !exam || exam === 'BOTH' || c.exam === exam)
              .map(({ title, icon: Icon, path, description }) => {
                const [pathname, search] = path.split('?')
                const resource = routeStudyResource(pathname, search ?? '')?.resource
                const locked = Boolean(state?.freeResource && state.freeResource !== resource)
                return (
                  <button key={title} onClick={() => navigate(locked ? '/premium' : path)}>
                    <span>
                      <Icon size={27} />
                    </span>
                    <h3>{title}</h3>
                    <p>{description}</p>
                    <b>
                      {locked
                        ? t('Premium required', 'Premium kerak', 'Нужен Premium')
                        : state?.freeResource
                          ? t('Continue test', 'Testni davom ettirish', 'Продолжить тест')
                          : t('Try free', 'Bepul sinash', 'Попробовать бесплатно')}{' '}
                      <ArrowRight size={16} />
                    </b>
                  </button>
                )
              })}
          </div>
        )}
        <Link to="/dashboard" className="launch-flow-skip">
          {t('Explore the dashboard first', 'Avval dashboardni ko‘rish', 'Сначала открыть панель')}
        </Link>
      </main>
    </div>
  )
}
