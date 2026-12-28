import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import '@/styles/dashboard-learning.css'
import FreeToolsGrid from '@/components/tools/FreeToolsGrid'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  AlertCircle,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock3,
  Crown,
  Flame,
  GraduationCap,
  Mic2,
  Settings,
  ShieldCheck,
  RefreshCw,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import NotificationsBell from '@/components/layout/NotificationsBell'
import PartnerDashboardCard from '@/features/affiliates/PartnerDashboardCard'
import { hasOwnerAccess } from '@/utils/ownerAccess'
import { Skeleton } from '@/components/common/Skeleton'
import { ProfileAvatar } from '@/components/profile/ProfileAvatar'
import { useAsyncData } from '@/hooks/useAsyncData'
import { useAccountDataRevision } from '@/hooks/useAccountDataRevision'
import { apiClient } from '@/lib/apiClient'
import { useAuthStore, type AuthState } from '@/store/authStore'
import type { DashboardOverview } from '@/types/platform'
import { getNextDashboardAchievement } from '@/utils/dashboardAchievement'
import type { DashboardLearningKey } from '@/utils/dashboardMetrics'
import { loadOnboardingProfile } from '@/utils/weeklyPlanner'
import { loadSiteTime, recentSiteTimeSeconds, SITE_TIME_UPDATED_EVENT, siteTimeStorageKey } from '@/utils/siteTime'

const emptyWeek = Array.from({ length: 7 }, (_, index) => {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() - (6 - index))
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return {
    date: `${year}-${month}-${day}`,
    label: date.toLocaleDateString('en-US', { weekday: 'short' }),
    testsCompleted: 0,
    questionsAnswered: 0,
    studyTimeSec: 0,
    active: false,
  }
})

const EMPTY_OVERVIEW: DashboardOverview = {
  metrics: { totalTests: 0, averageScore: 0, weeklyStudySeconds: 0, currentRank: null, currentStreak: 0 },
  weeklyProgress: emptyWeek,
  recommendedTests: [],
  activityTimeline: [],
  miniLeaderboard: [],
}

const dashboardOverviewCache = new Map<string, DashboardOverview>()

const learningCards = [
  { key: 'ielts', title: 'IELTS Mock', path: '/ielts/tests#mocks', icon: BookOpen },
  { key: 'sat', title: 'SAT Mock', path: '/sat/mocks', icon: CheckCircle2 },
  { key: 'admission', title: 'Admission Hub', path: '/admission/lessons', icon: GraduationCap },
  { key: 'speaking', title: 'Speaking Practice', path: '/community?mode=ai', icon: Mic2 },
  { key: 'vocabulary', title: 'Vocabulary', path: '/vocabulary', icon: Sparkles },
] as const

function bestAvailableScore(...scores: Array<number | null | undefined>) {
  const available = scores.filter((score): score is number => typeof score === 'number' && score > 0)
  return available.length ? Math.max(...available) : 0
}

function scoreRecommendation(exam: 'IELTS' | 'SAT', current: number, target: number) {
  if (!current) return 'Start with a full mock to find your current level.'
  if (current >= target) return 'Keep your score strong with regular practice.'
  if (exam === 'IELTS' && target - current >= 1.5) return 'Build your foundation across all four IELTS skills.'
  if (exam === 'SAT' && target - current >= 200) return 'Strengthen Math and Reading & Writing before your next mock.'
  return 'Review mistakes and practice the areas that need a final push.'
}

function formatStudyTime(seconds: number) {
  const totalMinutes = Math.floor(Math.max(0, seconds) / 60)
  if (totalMinutes >= 60) return `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`
  if (seconds > 0 && totalMinutes === 0) return '<1m'
  return `${totalMinutes}m`
}

function achievementProgressLabel(current: number, target: number, unit: 'count' | 'days' | 'minutes' | 'percent') {
  if (unit === 'minutes') return `${(current / 60).toFixed(1)} / ${(target / 60).toFixed(0)}h`
  if (unit === 'percent') return `${current}% / ${target}%`
  if (unit === 'days') return `${current} / ${target} days`
  return `${current} / ${target} complete`
}

function StatCard({
  label,
  value,
  note,
  icon: Icon,
}: {
  label: string
  value: string
  note: string
  icon: typeof Clock3
}) {
  return (
    <article className="dashboard-stat-card group">
      <span className="dashboard-stat-icon"><Icon className="h-[18px] w-[18px]" /></span>
      <p className="dashboard-stat-label text-[13px] font-semibold leading-5 text-slate-600"><UiText text={label} /></p>
      <p className={`dashboard-stat-value ${value === 'Unranked' ? 'dashboard-stat-value-long' : ''} font-black leading-none tracking-tight text-slate-950`}>{value}</p>
      <p className="dashboard-stat-note text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400"><UiText text={note} /></p>
    </article>
  )
}

export default function Dashboard() {
  const { c: uiCopy } = useCopy()
  const navigate = useNavigate()
  const user = useAuthStore((state: AuthState) => state.user)
  const accountRevision = useAccountDataRevision()
  const [metrics, setMetrics] = useState<typeof import('@/utils/dashboardMetrics')>()
  useEffect(() => {
    let active = true
    void import('@/utils/dashboardMetrics').then(module => { if (active) setMetrics(module) }).catch(() => { /* Server metrics and navigation remain available. */ })
    return () => { active = false }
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
  const siteTimeLog = useMemo(() => user?.id ? loadSiteTime(user.id) : {}, [user?.id, siteTimeRevision])
  const profile = loadOnboardingProfile(user?.id)
  const firstName = user?.nickname || (user?.fullName?.trim() || profile?.firstName || 'Learner').split(/\s+/)[0]

  const dashboardCacheKey = user?.id ?? 'guest'
  const cachedOverview = dashboardOverviewCache.get(dashboardCacheKey) ?? null
  const { data, loading, error, refetch } = useAsyncData<DashboardOverview>(
    async () => {
      const freshOverview = await apiClient.get<DashboardOverview>('/dashboard/overview', { auth: Boolean(user) })
      dashboardOverviewCache.set(dashboardCacheKey, freshOverview)
      return freshOverview
    },
    [user?.id],
  )

  const baseOverview = data ?? cachedOverview ?? EMPTY_OVERVIEW
  const isInitialLoading = loading && !cachedOverview
  const overview = baseOverview
  useEffect(() => {
    const refresh = () => { void refetch() }
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    window.addEventListener('smarttest:attempt-submitted', refresh)
    window.addEventListener('smarttest:profile-updated', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
      window.removeEventListener('smarttest:attempt-submitted', refresh)
      window.removeEventListener('smarttest:profile-updated', refresh)
    }
  }, [refetch])
  const localMetrics = useMemo(
    () => user && metrics ? metrics.getDashboardLearningMetrics(user.id) : null,
    [overview, user, accountRevision, metrics],
  )
  const measuredScores = useMemo(
    () => user && metrics ? metrics.getDashboardExamScores(user.id) : { ielts: null, sat: null },
    [overview, user, accountRevision, metrics],
  )
  const nextAchievement = useMemo(() => getNextDashboardAchievement(overview), [overview])
  const ieltsCurrent = bestAvailableScore(
    measuredScores.ielts,
    overview.targets?.currentIeltsScore,
    profile?.currentIeltsScore,
  )
  const satCurrent = bestAvailableScore(
    measuredScores.sat,
    overview.targets?.currentSatScore,
    profile?.currentSatScore,
  )
  const ieltsTarget = overview.targets?.targetIeltsScore ?? profile?.targetIeltsScore
  const satTarget = overview.targets?.targetSatScore ?? profile?.targetSatScore
  const examTargets = [
    ...(ieltsTarget != null ? [{ label: 'IELTS' as const, current: ieltsCurrent, target: ieltsTarget, path: '/ielts/tests#mocks' }] : []),
    ...(satTarget != null ? [{ label: 'SAT' as const, current: satCurrent, target: satTarget, path: '/sat/mocks' }] : []),
  ]
  const practiceCards = [
    { label: 'IELTS' as const, current: ieltsCurrent, target: ieltsTarget, path: '/ielts/tests#mocks' },
    { label: 'SAT' as const, current: satCurrent, target: satTarget, path: '/sat/mocks' },
  ]
  const targetProgress = Math.max(0, Math.min(100, Math.round(
    examTargets.reduce((sum, exam) => sum + exam.current / Math.max(1, exam.target), 0) / Math.max(1, examTargets.length) * 100,
  )))
  const hasCurrentScore = examTargets.some((exam) => exam.current > 0)

  const chartData = useMemo(
    () => overview.weeklyProgress.map((day) => ({ ...day, activity: Math.round(siteTimeLog[day.date.slice(0, 10)] ?? 0) })),
    [overview.weeklyProgress, siteTimeLog],
  )
  const weeklyStudyTimeLabel = formatStudyTime(recentSiteTimeSeconds(siteTimeLog))
  const leaderboard = overview.miniLeaderboard.slice(0, 3)
  const podium = [
    { row: leaderboard[1], place: 2 },
    { row: leaderboard[0], place: 1 },
    { row: leaderboard[2], place: 3 },
  ].filter((item): item is { row: NonNullable<typeof item.row>; place: number } => Boolean(item.row))
  const currentRank = overview.metrics.currentRank
    ?? overview.miniLeaderboard.find((row) => row.isCurrentUser)?.rank
    ?? null

  return (
    <div className="workspace-page profai-dashboard relative min-h-screen px-3 pb-24 pt-3 sm:px-5 sm:pt-5 lg:px-5 lg:pb-5">
      <div className="dashboard-main-shell mx-auto max-w-[98rem]">
        {error ? (
          <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-sm">
            <span className="flex items-center gap-2 font-semibold"><AlertCircle className="h-4 w-4" /> <UiText text={"Dashboard data could not refresh. The values below may be out of date."} /></span>
            <button type="button" onClick={() => void refetch()} className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-black shadow-sm transition hover:bg-amber-100">
              <RefreshCw className="h-3.5 w-3.5" />  <UiText text={"Try again"} /> </button>
          </div>
        ) : null}
        <header className="dashboard-entrance-header flex flex-wrap items-center justify-between gap-4 px-1 pb-5">
          <div className="flex min-w-0 items-center gap-4">
            <div className="dashboard-avatar-ring">
              <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-ivy-50 to-ivy-100 text-sm font-black text-ivy-700">
                <ProfileAvatar src={user?.avatarUrl} name={user?.fullName} />
              </div>
              <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-[3px] border-white bg-emerald-500" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-ivy-700"> <UiText text={"Your learning dashboard"} /> </p>
              <h1 className="truncate text-2xl font-black tracking-[-0.04em] text-[#101222] sm:text-4xl">
                 <UiText text={"Welcome back,"} /> {firstName}
              </h1>
              <p className="mt-1 text-xs font-medium text-slate-500"> <UiText text={"Small steps today. Big results tomorrow."} /> </p>
            </div>
            <span className="dashboard-streak hidden sm:inline-flex" title={uiCopy("Current streak")}>
              <Flame className="h-5 w-5 fill-current" />
              <strong>{Math.max(overview.metrics.currentStreak, user?.currentStreak ?? 0)}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <NotificationsBell />
            {hasOwnerAccess(user?.email, user?.nickname) && <button type="button" onClick={() => navigate('/owner')} aria-label={uiCopy('Owner dashboard')} title={uiCopy('Owner dashboard')} className="dashboard-icon-button">
              <ShieldCheck className="h-5 w-5" />
            </button>}
            <button type="button" onClick={() => navigate('/account')} aria-label={uiCopy("Profile settings")} className="dashboard-icon-button">
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </header>

        <PartnerDashboardCard />

        <section className="dashboard-entrance-grid grid gap-4">
          <article className="dashboard-target-card dashboard-card-sheen">
            <span className="dashboard-target-ribbon" aria-hidden="true" />
            <span className="dashboard-target-orb" aria-hidden="true" />
            <div className="relative z-10">
              <p className="dashboard-target-heading text-base font-bold"> <UiText text={"Your target"} /> </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {examTargets.length ? examTargets.map((exam) => (
                  <span key={exam.label} className="rounded-full border border-white/25 bg-white/15 px-3 py-1 text-sm font-black shadow-inner">
                    {exam.label} <span className="text-white/75">{exam.target}</span>
                  </span>
                )) : <span className="text-sm text-white/80">IELTS · SAT</span>}
              </div>
            </div>

            <div className="dashboard-progress-orbit">
              <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="41" fill="none" stroke="rgba(255,255,255,.2)" strokeWidth="8" />
                <circle
                  cx="50"
                  cy="50"
                  r="41"
                  fill="none"
                  stroke="#fff"
                  strokeLinecap="round"
                  strokeWidth="8"
                  strokeDasharray={`${2 * Math.PI * 41}`}
                  strokeDashoffset={2 * Math.PI * 41 * (1 - targetProgress / 100)}
                />
              </svg>
              <div className="relative text-center">
                <p className="text-4xl font-black tracking-[-0.05em]">{hasCurrentScore ? `${targetProgress}%` : '—'}</p>
                <p className="text-[9px] font-black uppercase tracking-[0.16em] text-white/80"> <UiText text={hasCurrentScore ? 'toward target' : 'No score yet'} /> </p>
              </div>
            </div>

            <div className={`relative z-10 mt-5 grid gap-2 ${examTargets.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {examTargets.map((exam) => (
                <div key={exam.label} className="rounded-xl border border-white/15 bg-white/10 px-3 py-2">
                  <span className="block text-[9px] font-black uppercase tracking-wider text-white/65">{exam.label} <UiText text={"current"} /></span>
                  <strong className="mt-0.5 block text-base">{exam.current || <UiText text={"Not set"} />}</strong>
                </div>
              ))}
            </div>
            {examTargets.length > 0 && <button
              type="button"
              onClick={() => navigate(examTargets[0].path)}
              className="dashboard-target-cta relative z-10 mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-black text-ivy-950 shadow-lg transition hover:-translate-y-0.5"
            >
               <UiText text="Continue preparing" /> <ArrowRight className="h-3.5 w-3.5" />
            </button>}
          </article>

          <article className="dashboard-focus-strip">
            <div className="dashboard-focus-label"><Target className="h-4 w-4" /><UiText text="Your target" /></div>
            <div className="dashboard-focus-scores">
              {examTargets.length ? examTargets.map(exam => <button type="button" key={exam.label} onClick={() => navigate(exam.path)}>
                <span>{exam.label}</span><strong>{exam.current || '—'}</strong><span className="dashboard-focus-goal">/ {exam.target}</span><ArrowRight className="h-3.5 w-3.5" />
              </button>) : <button type="button" onClick={() => navigate('/account')}><UiText text="Account settings" /><ArrowRight className="h-3.5 w-3.5" /></button>}
            </div>
            {hasCurrentScore && <span className="dashboard-focus-progress" aria-label={`${targetProgress}%`}><progress max={100} value={targetProgress} /><b>{targetProgress}%</b></span>}
          </article>

          <div className="dashboard-study-main min-w-0 space-y-4">
            <div className="dashboard-practice-links grid gap-3 sm:grid-cols-2">
              {practiceCards.map(exam => <button key={exam.label} type="button" onClick={() => navigate(exam.path)} className="dashboard-glass-card flex items-start gap-3 p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lg">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ivy-50 text-ivy-600"><Target className="h-5 w-5" /></span>
                <span className="min-w-0"><strong className="block text-sm font-black text-slate-900">{exam.label}</strong>
                  <span className="mt-1 block text-xs leading-5 text-slate-600"><UiText text={exam.target != null ? scoreRecommendation(exam.label, exam.current, exam.target) : exam.current ? 'Review mistakes and practice the areas that need a final push.' : 'Start with a full mock to find your current level.'} /></span>
                  <span className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-ivy-700"><UiText text={exam.label === 'IELTS' ? 'Open IELTS practice' : 'Open SAT practice'} /> <ArrowRight className="h-3.5 w-3.5" /></span>
                </span>
              </button>)}
            </div>
            <div className="dashboard-metrics grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label={uiCopy("Study time")} value={weeklyStudyTimeLabel} note="This week" icon={Clock3} />
              <StatCard
                label={uiCopy("Practices completed")}
                value={String(overview.metrics.totalTests)}
                note={`${localMetrics?.completedMocks ?? 0} full mocks`}
                icon={CheckCircle2}
              />
              <StatCard label={uiCopy("Average score")} value={`${overview.metrics.averageScore.toFixed(0)}%`} note="Scored practice" icon={BarChart3} />
              <StatCard label={uiCopy("Current rank")} value={currentRank ? `#${currentRank}` : 'Unranked'} note="Global board" icon={Trophy} />
            </div>

            <article className="dashboard-glass-card dashboard-activity p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.17em] text-ivy-600"> <UiText text={"Weekly activity"} /> </p>
                  <h2 className="mt-1 text-lg font-black text-slate-950"> <UiText text={"Your study rhythm"} /> </h2>
                </div>
                <button type="button" onClick={() => navigate('/profile')} className="inline-flex items-center gap-1 text-xs font-black text-ivy-600 hover:text-ivy-700">
                   <UiText text={"Full performance"} /> <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-3 h-52">
                {isInitialLoading ? (
                  <Skeleton className="h-full w-full rounded-2xl" />
                ) : (
                  <ResponsiveContainer>
                    <BarChart data={chartData} margin={{ top: 8, right: 2, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="dashboardBars" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="rgb(var(--ivy-primary-700-rgb)/1)" />
                          <stop offset="55%" stopColor="rgb(var(--ivy-primary-600-rgb)/1)" />
                          <stop offset="100%" stopColor="rgb(var(--ivy-primary-300-rgb)/1)" />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke="rgb(var(--ivy-primary-200-rgb)/1)" strokeDasharray="4 4" />
                      <XAxis dataKey="label" tickFormatter={(label: string) => uiCopy(label)} axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11, fontWeight: 700 }} />
                      <YAxis
                        width={72}
                        domain={[0, (maximum: number) => Math.max(300, maximum)]}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#94a3b8', fontSize: 10 }}
                        tickFormatter={formatStudyTime}
                      />
                      <Tooltip
                        formatter={(value) => [formatStudyTime(Number(value)), 'Study time']}
                        contentStyle={{ border: '1px solid #bfdbfe', borderRadius: 14, fontSize: 12 }}
                        cursor={{ fill: 'rgb(var(--ivy-primary-600-rgb)/0.06)' }}
                      />
                      <Bar
                        dataKey="activity"
                        fill="url(#dashboardBars)"
                        radius={[10, 10, 3, 3]}
                        maxBarSize={42}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </article>
          </div>

          <div className="dashboard-insights space-y-4">
            <article
              className="dashboard-glass-card dashboard-leaderboard-preview cursor-pointer p-5"
              role="link"
              tabIndex={0}
              onClick={() => navigate('/leaderboard')}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  navigate('/leaderboard')
                }
              }}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.17em] text-ivy-600"> <UiText text={"Leaderboard"} /> </p>
                  <h2 className="mt-1 text-lg font-black text-slate-950"> <UiText text={"Top learners"} /> </h2>
                </div>
                <span className="flex items-center gap-1 text-[10px] font-black text-ivy-700">
                   <UiText text={"View all"} /> <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>

              <div className="mt-5 flex items-end justify-center gap-2">
                {podium.map(({ row, place }) => {
                  return (
                    <div key={`${row.rank}-${row.fullName}`} className={place === 1 ? 'order-2 text-center' : place === 2 ? 'order-1 text-center' : 'order-3 text-center'}>
                      <div className="relative inline-flex">
                        <div className={`dashboard-podium-avatar dashboard-podium-${place}`}><ProfileAvatar src={row.isCurrentUser ? user?.avatarUrl : row.avatarUrl} name={row.fullName} className="rounded-full" /></div>
                        {row.premium ? <span role="img" aria-label="Premium" title="Premium" className="absolute -bottom-0.5 -right-0.5 grid h-5 w-5 place-items-center rounded-full border border-slate-200 bg-white text-amber-700"><Crown size={11} strokeWidth={1.8} aria-hidden="true" /></span> : null}
                      </div>
                      <p className="mt-2 text-[11px] font-black text-slate-800">{place}{place === 1 ? 'st' : place === 2 ? 'nd' : 'rd'}</p>
                    </div>
                  )
                })}
              </div>

              {leaderboard.length ? (
                <div className="mt-5 divide-y divide-slate-200/75">
                  {leaderboard.map((row) => (
                    <button key={`${row.rank}-${row.fullName}`} type="button" onClick={() => navigate('/leaderboard')} className="flex w-full items-center gap-2.5 py-2.5 text-left">
                      <span className="w-4 text-center text-xs font-black text-slate-400">{row.rank}</span>
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-blue-100 to-slate-200"><ProfileAvatar src={row.isCurrentUser ? user?.avatarUrl : row.avatarUrl} name={row.fullName} /></span>
                      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-xs font-bold text-slate-800">
                        <span className="truncate">{row.fullName}</span>
                        {row.premium ? <span role="img" aria-label="Premium" title="Premium" className="inline-flex shrink-0 text-amber-700"><Crown size={13} strokeWidth={1.8} aria-hidden="true" /></span> : null}
                      </span>
                      <span className="text-[10px] font-black text-slate-500">{row.totalXp.toLocaleString('en-US')} XP</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-5 rounded-xl bg-slate-50 px-3 py-4 text-center text-xs font-semibold text-slate-500">
                   <UiText text={"Complete a scored practice to join the board."} /> </p>
              )}
            </article>

            <article className="dashboard-glass-card p-5">
              <div className="flex items-center gap-3">
                <span className="dashboard-medal-icon"><Award className="h-5 w-5" /></span>
                <div>
                  <p className="text-sm font-black text-slate-900"> <UiText text={"Next achievement"} /> </p>
                  <p className="text-[10px] font-semibold text-slate-500"><UiText text={nextAchievement.description} /></p>
                </div>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-200/75">
                <div
                  style={{ transform: `scaleX(${nextAchievement.progress / 100})` }}
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-ivy-900 via-ivy-600 to-ivy-300"
                />
              </div>
              <p className="mt-2 text-right text-[10px] font-bold text-slate-400">
                {achievementProgressLabel(nextAchievement.current, nextAchievement.target, nextAchievement.unit)}
              </p>
            </article>
          </div>
        </section>

        <FreeToolsGrid />
        <section className="dashboard-entrance-learning dashboard-glass-card mt-4 p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.17em] text-ivy-600"> <UiText text={"Continue learning"} /> </p>
              <h2 className="mt-1 text-xl font-black text-slate-950"> <UiText text={"Pick up where you left off"} /> </h2>
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {learningCards.map((card) => {
              const Icon = card.icon
              const metric = localMetrics?.learning[card.key as DashboardLearningKey] ?? {
                progress: 0,
                completed: 0,
                total: 1,
                detail: 'No activity yet',
              }
              return (
                <button key={card.title} type="button" onClick={() => navigate(card.path)} className="dashboard-learning-card group">
                  <div className="flex items-start justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-ivy-100 bg-ivy-50 text-ivy-700"><Icon className="h-4 w-4" /></span>
                    <span className="text-[10px] font-black text-ivy-600">{metrics ? `${metric.progress}%` : <>&hellip;</>}</span>
                  </div>
                  <h3 id={`learning-${card.key}`} className="mt-3 text-sm font-black text-slate-900"><UiText text={card.title} /></h3>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-500"><UiText text={metrics ? metric.detail : 'Loading...'} /></p>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200/75" role="progressbar" aria-busy={!metrics} aria-valuemin={0} aria-valuemax={100} aria-valuenow={metrics ? metric.progress : undefined} aria-labelledby={`learning-${card.key}`}>
                    <div className="h-full rounded-full bg-gradient-to-r from-ivy-900 via-ivy-600 to-ivy-300" style={{ width: `${metric.progress}%` }} />
                  </div>
                  <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-black text-slate-700 transition group-hover:text-ivy-700">
                     <UiText text={"Continue"} /> <ArrowRight className="h-3 w-3" />
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
