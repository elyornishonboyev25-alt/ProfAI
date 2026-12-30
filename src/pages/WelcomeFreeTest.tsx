import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, LockKeyhole } from 'lucide-react'
import { useAccountAccess } from '@/features/billing/useAccountAccess'
import { getWelcomeDraft } from './StartOnboarding'
import { apiClient } from '@/lib/apiClient'
import { routeStudyResource } from '@/features/billing/BillingBoundary'
import { useBillingText } from '@/features/billing/copy'
import './welcome-free-test.css'
const choices = [
  {
    title: 'IELTS Reading',
    exam: 'IELTS',
    art: 'reading',
    path: '/test/reading/reading-roadmap-full-1',
    description: [
      '40 questions · Reading comprehension',
      '40 savol · Matnni tushunish',
      '40 вопросов · Понимание текста',
    ] as const,
  },
  {
    title: 'IELTS Listening',
    exam: 'IELTS',
    art: 'listening',
    path: '/test/listening/ielts-listening-1',
    description: [
      '40 questions · Listening practice',
      '40 savol · Tinglab tushunish',
      '40 вопросов · Аудирование',
    ] as const,
  },
  {
    title: 'IELTS Writing',
    exam: 'IELTS',
    art: 'writing',
    path: '/ielts/writing/test/writing-full-1',
    description: [
      'Task 1 & 2 · AI feedback',
      '1 va 2-topshiriq · AI tahlili',
      'Задания 1 и 2 · Отзыв ИИ',
    ] as const,
  },
  {
    title: 'IELTS Speaking',
    exam: 'IELTS',
    art: 'speaking',
    path: '/ielts/speaking/test/speaking-full-1',
    description: ['Three parts · AI assessment', 'Uch qism · AI baholashi', 'Три части · Оценка ИИ'] as const,
  },
  {
    title: 'SAT Math',
    exam: 'SAT',
    art: 'math',
    path: '/sat/mock/1/run?section=math',
    description: [
      'Digital SAT Math practice',
      'Digital SAT matematika mashqi',
      'Практика математики Digital SAT',
    ] as const,
  },
  {
    title: 'SAT Reading & Writing',
    exam: 'SAT',
    art: 'verbal',
    path: '/sat/mock/1/run?section=reading-writing',
    description: [
      'Digital SAT evidence and language',
      'Digital SAT o‘qish va yozish',
      'Чтение и письмо Digital SAT',
    ] as const,
  },
].map((choice) => {
  const [pathname, search = ''] = choice.path.split('?')
  return { ...choice, resource: routeStudyResource(pathname, search)?.resource }
})
type TrialState = { freeResource: string | null; freeCompletedAt: string | null; targetExam: string | null }
export default function WelcomeFreeTest() {
  const navigate = useNavigate()
  const t = useBillingText()
  const premium = useAccountAccess()?.active
  const [state, setState] = useState<TrialState | null>(null)
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let alive = true
    void apiClient
      .get<TrialState>('/billing/welcome')
      .then((data) => {
        if (alive) setState(data)
      })
      .catch(() => {
        if (alive) setError(true)
      })
    return () => {
      alive = false
    }
  }, [retry])
  const exam = state?.targetExam ?? getWelcomeDraft().exam
  const reserved = state?.freeResource
  const completed = state?.freeCompletedAt && !premium
  const available = choices.filter((c) => !exam || exam === 'BOTH' || c.exam === exam || c.resource === reserved)
  return (
    <div className="free-welcome">
      <header>
        <Link to="/dashboard" aria-label="IvyGoo" />
        <Link to="/dashboard">
          <ArrowRight />
          {t('Go to dashboard', 'Dashboardga o‘tish', 'На главную')}
        </Link>
      </header>
      <main>
        <h1>
          {completed
            ? t('You completed your free test.', 'Bepul testingiz yakunlandi.', 'Ваш бесплатный тест завершён.')
            : premium
              ? t('Choose your test.', 'Testni tanlang.', 'Выберите тест.')
              : reserved
                ? t('Continue your free test.', 'Bepul testni davom ettiring.', 'Продолжите бесплатный тест.')
                : t(
                    'Try your first test for free.',
                    'Birinchi testingizni bepul sinab ko‘ring.',
                    'Попробуйте первый тест бесплатно.',
                  )}
        </h1>
        {!premium && !completed && !reserved && (
          <p>
            {t(
              'Choose one test and experience IvyGoo before you upgrade.',
              'Premium olishdan oldin bitta testni tanlang va ishlang.',
              'Выберите один тест перед оформлением Premium.',
            )}
          </p>
        )}
        {error ? (
          <div role="alert">
            <p>
              {t(
                'Could not check your access.',
                'Kirish huquqini tekshirib bo‘lmadi.',
                'Не удалось проверить доступ.',
              )}
            </p>
            <button
              className="free-cta"
              onClick={() => {
                setError(false)
                setRetry((n) => n + 1)
              }}
            >
              {t('Try again', 'Qayta urinish', 'Повторить')}
            </button>
          </div>
        ) : !state ? (
          <p role="status">{t('Loading your access…', 'Kirish huquqi tekshirilmoqda…', 'Загрузка доступа…')}</p>
        ) : completed ? (
          <div className="free-complete">
            <i aria-hidden="true" />
            <Link className="free-cta" to="/premium">
              {t('Unlock all tests', 'Barcha testlarni ochish', 'Открыть все тесты')}
              <ArrowRight />
            </Link>
          </div>
        ) : (
          <div className="launch-trial-grid">
            {available.map(({ title, art, resource, path, description }) => {
              const locked = !premium && Boolean(reserved && reserved !== resource)
              return (
                <button
                  key={art}
                  className={locked ? 'free-locked' : ''}
                  onClick={() => navigate(locked ? '/premium' : path)}
                >
                  <i aria-hidden="true" className={'free-art ' + art} />
                  <span className="free-info">
                    <strong>{title}</strong>
                    <span>{t(description[0], description[1], description[2])}</span>
                    <b className="free-cta">
                      {locked
                        ? t('Premium required', 'Premium kerak', 'Нужен Premium')
                        : reserved === resource
                          ? t('Continue test', 'Testni davom ettirish', 'Продолжить тест')
                          : premium
                            ? t('Start test', 'Testni boshlash', 'Начать тест')
                            : t('Try free', 'Bepul sinash', 'Попробовать бесплатно')}
                      {locked ? <LockKeyhole /> : <ArrowRight />}
                    </b>
                  </span>
                </button>
              )
            })}
          </div>
        )}
        <Link to="/dashboard" className="free-dashboard">
          {t('Explore the dashboard first', 'Avval dashboardni ko‘rish', 'Сначала открыть панель')}
          <ArrowRight />
        </Link>
      </main>
    </div>
  )
}
