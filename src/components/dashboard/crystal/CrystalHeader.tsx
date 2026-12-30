import { useRef, useState, type ReactNode, type Ref } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, ChartNoAxesColumn, Compass, Dumbbell, House, X } from 'lucide-react'
import { useCopy } from '@/i18n/interface'
import { useBillingText } from '@/features/billing/copy'
import { useAuthStore } from '@/store/authStore'
import './dashboard.css'
import { WORKSPACE_NAVIGATION } from '@/config/workspaceNavigation'
import NotificationsBell from '@/components/layout/NotificationsBell'
import { hasOwnerAccess } from '@/utils/ownerAccess'
import { ProfileAvatar } from '@/components/profile/ProfileAvatar'

export default function CrystalHeader({
  library = false,
  results = false,
  exploring = false,
  practiceRef,
  children,
  name,
}: {
  library?: boolean
  results?: boolean
  exploring?: boolean
  practiceRef?: Ref<HTMLButtonElement>
  children?: ReactNode
  name?: string
}) {
  const user = useAuthStore((s) => s.user)
  const { c: uiCopy } = useCopy()
  const firstName = name || user?.nickname || user?.fullName
  const t = useBillingText()
  const dialog = useRef<HTMLDialogElement>(null)
  const [explore, setExplore] = useState(false)
  const openMenu = (all = false) => {
    setExplore(all)
    dialog.current?.showModal()
  }
  const practice = t('Practice', 'Mashq', 'Практика')
  const more = t('Explore', 'Bo‘limlar', 'Разделы')
  const links = [
    ...WORKSPACE_NAVIGATION.slice(1, 5).map((n) => [n.label, n.path]),
    ['Academic Skills', '/academic-skills'],
    ['AI Coach', '/ai-tutor'],
    ['Speaking Zone', '/community'],
    ['Leaderboard', '/leaderboard'],
    ['Vocabulary', '/vocabulary'],
    ['Articles', '/articles'],
    ['Premium', '/premium'],
    ['Account settings', '/account'],
    ...(hasOwnerAccess(user?.email, user?.nickname) ? [['Owner dashboard', '/owner']] : []),
  ]
  return (
    <>
      <div className="ic-head">
        <Link to="/dashboard" className="ic-brand">
          <span />
          IvyGoo
        </Link>
        <nav>
          <Link aria-current={library || results || exploring ? undefined : 'page'} to="/dashboard">
            <House />
            {t('Home', 'Asosiy', 'Главная')}
          </Link>
          <button ref={practiceRef} aria-current={library ? 'page' : undefined} onClick={() => openMenu()}>
            <Dumbbell />
            {practice}
          </button>
          <Link aria-current={results ? 'page' : undefined} to="/profile">
            <ChartNoAxesColumn />
            {t('Results', 'Natijalar', 'Итоги')}
          </Link>
          <button aria-current={exploring ? "page" : undefined} onClick={() => openMenu(true)}>
            <Compass />
            {more}
          </button>
        </nav>
        <div className="ic-user">
          <NotificationsBell />
          <Link to={user ? '/account' : '/login'} aria-label={uiCopy('Account settings')}>
            <ProfileAvatar name={firstName} src={user?.avatarUrl} className="h-full w-full rounded-full" />
          </Link>
        </div>
      </div>
      <dialog
        ref={dialog}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close()
        }}
      >
        <div>
          <div className="ic-row">
            <h2>{explore ? more : practice}</h2>
            <button aria-label={uiCopy('Close')} onClick={() => dialog.current?.close()}>
              <X />
            </button>
          </div>
          {!explore && children}{' '}
          {(explore ? links : links.slice(0, 2)).map(([label, path]) => (
            <Link key={path} to={path} onClick={() => dialog.current?.close()}>
              {uiCopy(label)} <ArrowUpRight />
            </Link>
          ))}
          {explore && (
            <button
              onClick={() => {
                dialog.current?.close()
                window.dispatchEvent(new Event('profai:report-issue'))
              }}
            >
              {uiCopy('Report an issue')}
            </button>
          )}
        </div>
      </dialog>
    </>
  )
}
