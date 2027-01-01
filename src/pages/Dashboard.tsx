import DailyPlan from '@/features/planner/DailyPlan'
import { fetchAccount } from '@/lib/profileApi'
import { resolveScoreGoals } from '@/utils/scoreGoals'
import CrystalHeader from '@/components/dashboard/crystal/CrystalHeader'
import { ArrowLeft, ArrowRight, ArrowUpRight, Plus, BookOpen, Trophy, Flame, Calculator, Headphones } from 'lucide-react'

import { useBillingText } from '@/features/billing/copy'
import { useSpeakingStore } from '@/store/speakingStore'

import type { InProcessAttempt } from '@/utils/inProcessAttempts'
import type { ResultRecord } from '@/utils/resultsHistory'
import '@/components/dashboard/crystal/dashboard.css'
import { useCopy } from '@/i18n/interface'

import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { useAsyncData } from '@/hooks/useAsyncData'
import { useAccountDataRevision } from '@/hooks/useAccountDataRevision'
import { apiClient } from '@/lib/apiClient'
import { useAuthStore, type AuthState } from '@/store/authStore'
import type { DashboardOverview, ProfileOverview } from '@/types/platform'
import { getNextDashboardAchievement } from '@/utils/dashboardAchievement'
import type { DashboardLearningKey } from '@/utils/dashboardMetrics'
import { loadOnboardingProfile } from '@/utils/weeklyPlanner'
import { loadSiteTime, SITE_TIME_UPDATED_EVENT, siteTimeStorageKey } from '@/utils/siteTime'

const EMPTY_OVERVIEW: DashboardOverview = {
  metrics: { totalTests: 0, averageScore: 0, weeklyStudySeconds: 0, currentRank: null, currentStreak: 0 },
  weeklyProgress: [],
  recommendedTests: [],
  activityTimeline: [],
  miniLeaderboard: [],
}

const dashboardOverviewCache = new Map<string, DashboardOverview>()

const learningCards = [
  { key: 'ielts', title: 'IELTS Mock', path: '/ielts/tests#mocks' },
  { key: 'sat', title: 'SAT Mock', path: '/sat/mocks' },
  { key: 'admission', title: 'Admission Hub', path: '/admission/lessons' },
  { key: 'speaking', title: 'Speaking Practice', path: '/community?mode=ai' },
  { key: 'vocabulary', title: 'Vocabulary', path: '/vocabulary' },
] as const

function bestAvailableScore(...scores: Array<number | null | undefined>) {
  const available = scores.filter((score): score is number => typeof score === 'number' && score > 0)
  return available.length ? Math.max(...available) : 0
}

function formatStudyTime(seconds: number) {
  const totalMinutes = Math.floor(Math.max(0, seconds) / 60)
  if (totalMinutes >= 60) return `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`
  if (seconds > 0 && totalMinutes === 0) return '<1m'
  return `${totalMinutes}m`
}

export default function Dashboard({ exam }: { exam?: 'IELTS' | 'SAT' }) {
  const [params] = useSearchParams()
  let selected = exam
  if (!selected && params.get('view') !== 'plan' && params.get('view') !== 'overview') {
    try { selected = localStorage.getItem('ivygoo:sidebar-exam') === 'sat' ? 'SAT' : 'IELTS' }
    catch { selected = 'IELTS' }
  }
  return <StudyDashboard exam={selected} />
}

function StudyDashboard({ exam }: { exam?: 'IELTS' | 'SAT' }) {
  const { c: uiCopy } = useCopy()
  const navigate = useNavigate()
  const user = useAuthStore((state: AuthState) => state.user)
  const [searchParams] = useSearchParams()
  const accountRevision = useAccountDataRevision()
  const [metrics, setMetrics] = useState<typeof import('@/utils/dashboardMetrics')>()
  useEffect(() => {
    let active = true
    void import('@/utils/dashboardMetrics')
      .then((module) => {
        if (active) setMetrics(module)
      })
      .catch(() => {
        /* Server metrics and navigation remain available. */
      })
    return () => {
      active = false
    }
  }, [])
  const [siteTimeRevision, setSiteTimeRevision] = useState(0)
  useEffect(() => {
    const refreshSiteTime = () => setSiteTimeRevision((revision) => revision + 1)
    const onStorage = (event: StorageEvent) => {
      if (user?.id && event.key === siteTimeStorageKey(user.id)) refreshSiteTime()
    }
    window.addEventListener(SITE_TIME_UPDATED_EVENT, refreshSiteTime)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(SITE_TIME_UPDATED_EVENT, refreshSiteTime)
      window.removeEventListener('storage', onStorage)
    }
  }, [user?.id])
  const siteTimeLog = useMemo(() => (user?.id ? loadSiteTime(user.id) : {}), [user?.id, siteTimeRevision])
  const profile = loadOnboardingProfile(user?.id)
  const firstName = user?.nickname || (user?.fullName?.trim() || profile?.firstName || 'Learner').split(/\s+/)[0]

  const dashboardCacheKey = user?.id ?? 'guest'
  const cachedOverview = dashboardOverviewCache.get(dashboardCacheKey) ?? null
  const account = useAsyncData(async () => {
    if (!user) return null
    return { owner: user.id, profile: (await fetchAccount()).profile }
  }, [user?.id])
  const accountProfile = account.data && account.data.owner === user?.id ? account.data.profile : null
  const { data, error, refetch } = useAsyncData<DashboardOverview>(async () => {
    const freshOverview = await apiClient.get<DashboardOverview>('/dashboard/overview', { auth: Boolean(user) })
    dashboardOverviewCache.set(dashboardCacheKey, freshOverview)
    return freshOverview
  }, [user?.id])

  const overview = data ?? cachedOverview ?? EMPTY_OVERVIEW
  useEffect(() => {
    const refresh = () => {
      void refetch()
    }
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    window.addEventListener('smarttest:attempt-submitted', refresh)
    const refreshGoals = () => { refresh(); void account.refetch() }
    window.addEventListener('smarttest:profile-updated', refreshGoals)
    return () => {
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
      window.removeEventListener('smarttest:attempt-submitted', refresh)
      window.removeEventListener('smarttest:profile-updated', refreshGoals)
    }
  }, [refetch, account.refetch])
  const localMetrics = useMemo(
    () => (user && metrics ? metrics.getDashboardLearningMetrics(user.id) : null),
    [overview, user, accountRevision, metrics],
  )
  const measuredScores = useMemo(
    () => (user && metrics ? metrics.getDashboardExamScores(user.id) : { ielts: null, sat: null }),
    [overview, user, accountRevision, metrics],
  )
  const nextAchievement = useMemo(() => getNextDashboardAchievement(overview), [overview])
  const ieltsCurrent = bestAvailableScore(
    measuredScores.ielts,
    overview.targets?.currentIeltsScore,
    accountProfile?.currentIeltsScore,
    profile?.currentIeltsScore,
  )
  const satCurrent = bestAvailableScore(
    measuredScores.sat,
    overview.targets?.currentSatScore,
    accountProfile?.currentSatScore,
    profile?.currentSatScore,
  )
  const { ieltsTarget, satTarget } = resolveScoreGoals(accountProfile, overview.targets, profile)
  const t = useBillingText()
  const sessions = useSpeakingStore((s) => s.sessions)
  const {
    data: history,
    error: historyError,
    loading: pending,
  } = useAsyncData(async () => {
    const [attempts, results] = await Promise.all([
      import('@/utils/inProcessAttempts'),
      import('@/utils/resultsHistory'),
    ])
    return { attempts, results }
  }, [])
  const profileHistory = useAsyncData(
    () => (user ? apiClient.get<ProfileOverview>('/profile/overview') : Promise.resolve(null)),
    [user?.id],
  )
  const drafts = useMemo(
    () =>
      history
        ? (['IELTS', 'SAT'] as const)
            .flatMap((exam) => history.attempts.getInProcessAttempts(exam, user?.id ?? 'guest'))
            .sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))
        : [],
    [history, user, accountRevision, overview],
  )
  const results = useMemo(
    () =>
      history?.results.getResultsHistory(user?.id, sessions, profileHistory.data?.recentAttempts).reverse() ?? [],
    [user, history, accountRevision, sessions, overview, profileHistory.data],
  )
  const examResults = exam ? results.filter(row => row.exam === exam) : results
  const completed = examResults.filter(row => !row.partial && (!row.mock || row.mock.complete))
  const completedDays: Record<string, number> = {}
  for (const row of completed) {
    const date = new Date(row.completedAt)
    const key = [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-')
    completedDays[key] = (completedDays[key] ?? 0) + 1
  }
  const scored = completed.filter(row => row.scoreRatio != null)
  const meanScore = scored.length
    ? Math.round(100 * scored.reduce((sum, row) => sum + (row.scoreRatio ?? 0), 0) / scored.length)
    : null
  const [active, second] = exam ? drafts.filter(row => row.exam === exam) : drafts
  const homePath = exam ? '/' + exam.toLowerCase() : '/dashboard'
  const resultsPath = exam ? '/profile?exam=' + exam.toLowerCase() : '/profile'
  const practicePath = exam === 'SAT' ? '/sat/mocks' : '/ielts/tests'
  const resume = (a: InProcessAttempt) =>
    navigate(
      { pathname: a.pathname, search: a.search },
      { state: { ...(a.state as object), resumeIntent: true, returnTo: homePath } },
    )
  const practice = t('Practice', 'Mashq', 'Практика')
  const goals = [
    { exam: 'IELTS', current: ieltsCurrent, target: ieltsTarget },
    { exam: 'SAT', current: satCurrent, target: satTarget },
  ]
  if (!exam && user && searchParams.get('view') !== 'overview') {
    return (
      <div className="ivyCrystal study-home">
        <CrystalHeader name={firstName} />
        <DailyPlan
          key={user.id}
          name={firstName}
          streak={Math.max(overview.metrics.currentStreak, user.currentStreak ?? 0)}
          draft={active ? { title: draftName(active), resume: () => resume(active) } : undefined}
        />
      </div>
    )
  }
  return (
    <div className="ivyCrystal" data-exam-dashboard={exam}>
      <CrystalHeader name={firstName} />
      {user && !exam && <Link to="/dashboard?view=plan" className="home-return"><ArrowLeft size={17} /> My study plan</Link>}
      <div className="ic-title">
        <h1>{exam && exam + ' · '}{t('Study overview', 'O‘qish statistikasi', 'Обзор занятий')}</h1>
        <button className="ic-black" onClick={() => navigate(exam ? practicePath : '/practice')}>
          <Plus />
          {t('New practice', 'Yangi mashq', 'Начать')}
        </button>
      </div>
      {error && (
        <button role="alert" onClick={() => void refetch()}>
          {uiCopy('Dashboard data could not refresh. The values below may be out of date.')} {uiCopy('Try again')}
        </button>
      )}
      <div className="ic-top">
        <Activity counts={Boolean(exam)} log={exam ? completedDays : siteTimeLog} streak={Math.max(overview.metrics.currentStreak, user?.currentStreak ?? 0)} />
        <section className="ic-practice" aria-busy={pending}>
          <div className="ic-intro">
            <SkillIcon skill={active?.detail} exam={active?.exam} />
            <strong>{active ? t('In progress', 'Jarayonda', 'В процессе') : practice}</strong>
            <h2>{active ? draftName(active) : exam ?? 'IELTS'}</h2>
            <p>
              {active?.title ??
                t(
                  'Choose a skill or a full mock',
                  'Bo‘lim yoki to‘liq testni tanlang',
                  'Выберите раздел или полный тест',
                )}
            </p>
          </div>
          {active && active.total > 0 && (
            <>
              <div className="ic-progress" aria-hidden>
                {Array.from({ length: Math.min(40, active.total) }, (_, i) => (
                  <span
                    key={i}
                    className={
                      i < Math.round((active.answered / active.total) * Math.min(40, active.total)) ? 'done' : ''
                    }
                  />
                ))}
              </div>
              <b>
                {active.answered} / {active.total}{' '}
                {active.mockId ? t('sections', 'bo‘lim', 'разделов') : t('questions', 'savol', 'вопросов')}
              </b>
            </>
          )}
          <button
            className="ic-blue"
            disabled={pending}
            onClick={() => (active ? resume(active) : navigate(practicePath))}
          >
            {pending
              ? t('Loading…', 'Yuklanmoqda…', 'Загрузка…')
              : active
                ? t('Resume practice', 'Davom ettirish', 'Продолжить')
                : t('Start practice', 'Boshlash', 'Начать')}{' '}
            <ArrowRight />
          </button>
          {(!exam || second) && <button
            className="ic-next"
            onClick={() =>
              second ? resume(second) : navigate(active?.exam === 'SAT' ? '/ielts/tests' : '/sat/mocks')
            }
          >
            <BookOpen />
            <strong>{second ? draftName(second) : active?.exam === 'SAT' ? 'IELTS' : 'SAT'}</strong>
            {second && second.total > 0 && (
              <span>
                {second.answered}/{second.total}
              </span>
            )}
            <ArrowRight />
          </button>}
        </section>
      </div>
      <div className="ic-bottom">
        <section>
          <h2>
            {t('Score goals', 'Maqsadlar', 'Цели')} <Trophy aria-hidden="true" />
          </h2>
          <div className="ic-goals">
            {goals.filter(goal => !exam || goal.exam === exam).map(({ exam, current, target }) => (
              <Link key={exam} to="/account">
                {exam}
                <div>
                  {current ? (
                    <strong>{current.toFixed(exam === 'IELTS' ? 1 : 0)}</strong>
                  ) : null}
                  {target ? (
                    current ? ' / ' + target.toFixed(exam === 'IELTS' ? 1 : 0) : (
                      <strong>{target.toFixed(exam === 'IELTS' ? 1 : 0)}</strong>
                    )
                  ) : null}
                  <Trend results={results} exam={exam} />
                </div>
                {target && !current ? <small>{t('Target score', 'Maqsad balli', 'Целевой балл')}</small> : null}
                {!target && !account.loading && <small>{t('Set goal', 'Maqsad qo‘yish', 'Указать цель')} ↗</small>}
              </Link>
            ))}
          </div>
        </section>
        <section>
          <div className="ic-row">
            <h2>{t('Recent results', 'So‘nggi natijalar', 'Результаты')}</h2>
            <Link to={resultsPath}>{uiCopy('View all')}</Link>
          </div>
          {examResults.slice(0, 2).map((r) => {
            const a = r.analyze
            const direct = a?.type === 'sat' || a?.type === 'ielts-result'
            return (
              <Link
                key={r.id}
                className="ic-result"
                title={r.title}
                to={
                  a?.type === 'sat'
                    ? '/sat/results/' + encodeURIComponent(a.attemptId)
                    : a?.type === 'ielts-result'
                      ? '/results/' + a.testId
                      : resultsPath
                }
                state={a?.type === 'ielts-result' ? { result: a.result, returnTo: homePath } : undefined}
              >
                <SkillIcon skill={r.skill} exam={r.exam} />
                <strong>{uiCopy(r.skillLabel)}</strong>
                <b>{r.score?.value ?? '—'}</b>
                <span>
                  {direct ? t('Analyze', 'Tahlil', 'Анализ') : uiCopy('My Results')} <ArrowUpRight />
                </span>
              </Link>
            )
          })}
          {!examResults.length && (
            <p>
              {pending || profileHistory.loading ? (
                '…'
              ) : historyError || profileHistory.error ? (
                <Link to={resultsPath}>{uiCopy('My Results')} ↗</Link>
              ) : (
                t(
                  'Your first result will appear here.',
                  'Birinchi natijangiz shu yerda ko‘rinadi.',
                  'Здесь появится ваш первый результат.',
                )
              )}
            </p>
          )}
        </section>
      </div>
      {exam && <details className="exam-performance">
        <summary>{uiCopy('Full performance')}</summary>
        <dl>
          <div><dt>{uiCopy('Practices completed')}</dt><dd>{completed.length}</dd></div>
          <div><dt>{uiCopy('Average score')}</dt><dd>{meanScore == null ? '—' : meanScore + '%'}</dd></div>
        </dl>
      </details>}
      {!exam && <details>
        <summary>
          {uiCopy('Full performance')} · {uiCopy('Leaderboard')}
        </summary>
        <div className="ic-extra">
          <div>
            {uiCopy('Practices completed')} <b>{overview.metrics.totalTests}</b> · {uiCopy('Average score')}{' '}
            <b>{overview.metrics.averageScore.toFixed(0)}%</b>
            <p>
              {uiCopy(nextAchievement.description)} · {nextAchievement.progress}%
            </p>
          </div>
          <Link to="/leaderboard">
            {uiCopy('Current rank')}{' '}
            {overview.metrics.currentRank
              ? '#' + overview.metrics.currentRank
              : t('Unranked', 'Reytingsiz', 'Без рейтинга')}{' '}
            ↗
            <p>
              {overview.miniLeaderboard
                .slice(0, 3)
                .map((r) => r.fullName)
                .join(' · ')}
            </p>
          </Link>
          {learningCards.map((card) => (
            <Link key={card.key} to={card.path}>
              {uiCopy(card.title)} ↗
              <p>
                {uiCopy(localMetrics?.learning[card.key as DashboardLearningKey]?.detail ?? 'No activity yet')}
              </p>
            </Link>
          ))}
        </div>
      </details>}
    </div>
  )
}

function draftName(a: InProcessAttempt) {
  if (a.exam === 'SAT') return /math/i.test(a.title) ? 'SAT Math' : 'SAT'
  return a.mockId ? 'IELTS Mock' : 'IELTS ' + a.detail
}
function SkillIcon({ skill, exam }: { skill?: string; exam?: string }) {
  const Icon = exam === 'SAT' ? Calculator : /listening|speaking/i.test(skill ?? '') ? Headphones : BookOpen
  return <Icon aria-hidden="true" />
}
function Trend({ results, exam }: { results: ResultRecord[]; exam: string }) {
  const scores = results
    .filter(
      (r) =>
        r.exam === exam && !r.partial && (r.skill === 'mock' || r.satSection === 'full') && r.scoreRatio != null,
    )
    .slice(0, 7)
    .reverse()
    .map((r) => r.scoreRatio!)
  if (scores.length < 2) return null
  const low = Math.min(...scores),
    range = Math.max(...scores) - low
  const y = (v: number) => (range ? 27 - ((v - low) / range) * 23 : 15)
  return (
    <svg aria-hidden viewBox="0 0 104 32">
      <polyline
        points={scores.map((v, i) => [2 + (i * 98) / (scores.length - 1), y(v)].join(',')).join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
      />
      <circle cx="100" cy={y(scores[scores.length - 1])} r="3.5" fill="currentColor" />
    </svg>
  )
}

function Activity({ log, streak, counts }: { counts: boolean; log: Record<string, number>; streak: number }) {
  const [weeks, setWeeks] = useState(12)
  const t = useBillingText()
  const locale = t('en-US', 'uz-UZ', 'ru-RU')
  const now = new Date()
  now.setHours(12, 0, 0, 0)
  const endOffset = 6 - ((now.getDay() + 6) % 7)
  const days = Array.from({ length: weeks * 7 }, (_, i) => {
    const date = new Date(now)
    date.setDate(now.getDate() + endOffset + 1 - weeks * 7 + i)
    const key = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-')
    return { date, key, seconds: log[key] ?? 0, future: date > now }
  })
  const months = new Intl.DateTimeFormat(locale, { month: 'short' })
  const names = new Intl.DateTimeFormat(locale, { weekday: 'short' })
  const label = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' })
  const title = t('Study activity', 'O‘qish faolligi', 'Активность')
  return (
    <section className="ic-activity">
      <div className="ic-row">
        <h2>{title}</h2>
        <select aria-label={title} value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
          {[4, 8, 12].map((n) => (
            <option key={n} value={n}>
              {t('Last ' + n + ' weeks', 'Oxirgi ' + n + ' hafta', 'За ' + n + ' нед.')}
            </option>
          ))}
        </select>
      </div>
      <div className="ic-map" style={{ gridTemplateColumns: 'auto repeat(' + weeks + ',minmax(0,1fr))' }}>
        <span />
        {days
          .filter((_, i) => i % 7 === 0)
          .map(({ date, key }, i) => (
            <span key={key}>{(!i || date.getDate() <= 7) && i < weeks - 1 ? months.format(date) : ''}</span>
          ))}
        {days.slice(0, 7).map(({ date }, index) => (
          <div key={index} style={{ display: 'contents' }}>
            <span>{names.format(date)}</span>
            {days
              .filter((_, i) => i % 7 === index)
              .map(({ date, key, seconds, future }, i) => {
                const hint = label.format(date) + ' · ' + (counts ? seconds + " · " + t("Completed tests","Yakunlangan testlar","Завершённые тесты") : formatStudyTime(seconds))
                return (
                  <button
                    key={key}
                    disabled={future}
                    data-end={i >= weeks - 2}
                    aria-label={hint}
                    data-hint={hint}
                    data-level={
                      counts ? Math.min(4, seconds) : seconds >= 3600 ? 4 : seconds >= 1800 ? 3 : seconds >= 900 ? 2 : seconds > 0 ? 1 : 0
                    }
                  />
                )
              })}
          </div>
        ))}
      </div>
      <div className="ic-summary">
        <div>
          {t('Less', 'Kam', 'Меньше')}
          {[0, 1, 2, 3, 4].map((i) => (
            <i key={i} data-level={i} />
          ))}
          {t('More', 'Ko‘p', 'Больше')}
        </div>
        <b>
          {counts ? days.reduce((sum, day) => sum + day.seconds, 0) + ' · ' + t('Completed tests','Yakunlangan testlar','Завершённые тесты') : formatStudyTime(days.reduce((sum, day) => sum + day.seconds, 0)) + ' ' + t('studied', 'o‘qildi', 'занятий')}
        </b>
        {!counts && <strong>
          <Flame aria-hidden="true" />
          {streak} {t('day streak', 'kun ketma-ket', 'дн. подряд')}
        </strong>}
      </div>
    </section>
  )
}
