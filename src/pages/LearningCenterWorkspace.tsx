import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import '@/features/learningCenter/learning-center.css'
import { ErrorState, secondaryButton } from '@/features/learningCenter/components'
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowLeft,
  MapPin,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  Settings2,
  Trophy,
  UserRoundCheck,
  Users,
} from 'lucide-react'
import BrandPageLoader from '@/components/common/BrandPageLoader'
import { useAsyncData } from '@/hooks/useAsyncData'
import { useAuthStore } from '@/store/authStore'
import { learningCenterApi } from '@/features/learningCenter/api'
import cap from './hub/coach-skill.webp'
import people from './hub/community.webp'
import books from './hub/books.webp'
import task from './hub/coach-mistakes.webp'
import trophy from './hub/cup.webp'
import bag from './hub/class-bag.webp'
import school from './hub/academy.webp'
import { useBillingText } from '@/features/billing/copy'
import '@/features/learningCenter/classroom.css'
import OverviewView from '@/features/learningCenter/OverviewView'
import StudentsView from '@/features/learningCenter/StudentsView'
import StudentDetailView from '@/features/learningCenter/StudentDetailView'
import GroupsView from '@/features/learningCenter/GroupsView'
import AssignmentsView from '@/features/learningCenter/AssignmentsView'
import LeaderboardView from '@/features/learningCenter/LeaderboardView'
import TeamView from '@/features/learningCenter/TeamView'
import SettingsView from '@/features/learningCenter/SettingsView'

type NavItem = {
  key: string
  label: string
  icon: ComponentType<{ className?: string }>
  managerOnly?: boolean
  staffOnly?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'team', label: 'Members', icon: UserRoundCheck },
  { key: 'groups', label: 'Groups', icon: GraduationCap },
  { key: 'assignments', label: 'Assignments', icon: ClipboardCheck },
  { key: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  { key: 'students', label: 'Students', icon: Users },
  { key: 'settings', label: 'Settings', icon: Settings2, managerOnly: true },
]

export default function LearningCenterWorkspacePage() {
  const { c: uiCopy } = useCopy()
  const { workspaceSlug = '' } = useParams()
  const location = useLocation()
  const reducedMotion = useReducedMotion()
  const user = useAuthStore((state) => state.user)
  const { data, loading, error, refetch } = useAsyncData(() => learningCenterApi.workspaces(), [user?.id])
  const workspace = data?.workspaces.find((item) => item.slug === workspaceSlug)
  const pathAfterSlug = location.pathname.split('/').filter(Boolean).slice(2)
  const section = pathAfterSlug[0] || 'overview'
  const detailId = section === 'students' ? pathAfterSlug[1] : undefined
  const [days, setDays] = useState(30)
  const text = useBillingText()
  const navigation = useRef<HTMLElement>(null)
  useEffect(() => {
    const active = navigation.current?.querySelector<HTMLElement>('[aria-current="page"]')
    if (active)
      navigation.current?.scrollTo({
        left: Math.max(0, active.offsetLeft - 12),
        behavior: reducedMotion ? 'auto' : 'smooth',
      })
  }, [section, workspaceSlug, reducedMotion, loading])

  if (loading && !data)
    return (
      <div className="learning-center grid min-h-screen place-items-center">
        <BrandPageLoader label={uiCopy('Opening Classes')} />
      </div>
    )
  if (error)
    return (
      <div className="learning-center mx-auto max-w-2xl px-5 py-12">
        <ErrorState message={error} onRetry={() => void refetch()} />
        <Link to="/learning-center" className={`${secondaryButton} mt-4`}>
          <UiText text={'Back to Classes'} />
        </Link>
      </div>
    )
  if (!workspace) return <Navigate to="/learning-center" replace />

  const manager = workspace.role === 'OWNER' || workspace.role === 'ADMIN'
  const staff = manager || workspace.role === 'TEACHER'
  const nav = NAV_ITEMS.filter(
    (item) =>
      (!item.managerOnly || (item.key === 'settings' ? workspace.role === 'OWNER' : manager)) &&
      (!item.staffOnly || staff),
  )
  if (!nav.some((item) => item.key === section))
    return <Navigate to={`/learning-center/${workspaceSlug}`} replace />

  const art: Record<string, string> = {
    team: people,
    groups: books,
    assignments: task,
    leaderboard: trophy,
    students: bag,
    settings: school,
  }
  const roles = {
    OWNER: text('Owner', 'Egasi', 'Владелец'),
    ADMIN: text('Admin', 'Administrator', 'Администратор'),
    TEACHER: text('Teacher', 'O‘qituvchi', 'Учитель'),
    STUDENT: text('Student', 'O‘quvchi', 'Ученик'),
  }
  return (
    <div className="learning-center lc-workspace-shell classroom" data-section={section}>
      <main className="lc-workspace-container">
        <Link to="/learning-center" className="class-back">
          <ArrowLeft /> <UiText text={'Back to Classes'} />
        </Link>
        <header className="class-heading">
          <img
            className={workspace.coverUrl ? 'custom-cover' : ''}
            src={workspace.coverUrl || art[section] || cap}
            alt=""
            onError={(event) => {
              if (event.currentTarget.classList.contains('custom-cover')) {
                event.currentTarget.classList.remove('custom-cover')
                event.currentTarget.src = art[section] || cap
              }
            }}
          />
          <div>
            <h1>{workspace.name}</h1>
            <p>
              <MapPin />
              {workspace.city || <UiText text={'Your learning space'} />}{' '}
              <strong>{roles[workspace.role]}</strong>
            </p>
          </div>
          {section === 'overview' ? (
            <div className="class-days" role="group" aria-label={text('Time range', 'Davr', 'Период')}>
              {[30, 90, 180].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={days === value}
                  onClick={() => setDays(value)}
                >
                  {value} {text('days', 'kun', 'дней')}
                </button>
              ))}
            </div>
          ) : (
            <div className="class-totals">
              <Users />
              {workspace.memberCount} <UiText text="members" />
              <GraduationCap />
              {workspace.groupCount} <UiText text="groups" />
            </div>
          )}
        </header>
        <nav ref={navigation} aria-label={uiCopy('Class sections')} className="lc-section-nav">
          {nav.map((item) => {
            const Icon = item.icon
            const active = section === item.key
            return (
              <Link
                key={item.key}
                to={`/learning-center/${workspace.slug}${item.key === 'overview' ? '' : `/${item.key}`}`}
                aria-current={active ? 'page' : undefined}
                className={`lc-section-link ${active ? 'is-active' : ''}`}
              >
                <Icon className="h-[18px] w-[18px]" />
                <span>
                  <UiText text={item.label} />
                </span>
              </Link>
            )
          })}
        </nav>

        <div className="lc-section-content">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${workspaceSlug}-${section}-${detailId ?? ''}`}
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 1 } : { opacity: 0, y: -5 }}
              transition={{ duration: reducedMotion ? 0 : 0.18 }}
            >
              {section === 'settings' && workspace.role === 'OWNER' ? (
                <SettingsView workspace={workspace} onSaved={() => void refetch()} />
              ) : (
                renderSection(
                  section,
                  detailId,
                  workspaceSlug,
                  manager,
                  staff,
                  workspace.role === 'OWNER',
                  days,
                )
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  )
}

function renderSection(
  section: string,
  detailId: string | undefined,
  slug: string,
  manager: boolean,
  staff: boolean,
  owner: boolean,
  days: number,
) {
  if (section === 'students' && detailId)
    return <StudentDetailView slug={slug} studentId={detailId} canManage={staff} />
  if (section === 'students') return <StudentsView slug={slug} canManage={owner} />
  if (section === 'groups') return <GroupsView slug={slug} canManage={manager} />
  if (section === 'assignments') return <AssignmentsView slug={slug} canManage={staff} />
  if (section === 'leaderboard') return <LeaderboardView slug={slug} />
  if (section === 'team') return <TeamView slug={slug} canManage={owner} />
  return <OverviewView slug={slug} days={days} />
}
