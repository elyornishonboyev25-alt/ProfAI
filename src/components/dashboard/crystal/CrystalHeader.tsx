import { BrandLogo } from '@/components/brand/BrandLogo'
import { useContext, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChartNoAxesColumn, Compass, Dumbbell, House, X } from 'lucide-react'
import { useCopy } from '@/i18n/interface'
import { useBillingText } from '@/features/billing/copy'
import { useAuthStore } from '@/store/authStore'
import './dashboard.css'
import { SidebarActive } from '@/components/layout/studyNavigation'
import { createPortal } from 'react-dom'
import NotificationsBell from '@/components/layout/NotificationsBell'
import { AccountMenu } from './StudyMenu'
import { ProfileAvatar } from '@/components/profile/ProfileAvatar'

export default function CrystalHeader({
  library = false,
  results = false,
  exploring = false,
  name,
}: {
  library?: boolean
  results?: boolean
  exploring?: boolean
  name?: string
}) {
  const inSidebar = useContext(SidebarActive)
  const t = useBillingText()
  if (inSidebar) return null
  const current = library ? 'practice' : results ? 'results' : exploring ? 'explore' : 'home'
  const practice = t('Practice', 'Mashq', 'Практика')
  const more = t('Explore', 'Bo‘limlar', 'Разделы')
  return (
    <>
      <div className="ic-head">
        <Link to="/dashboard" className="ic-brand">
          <BrandLogo height={30} />
        </Link>
        <nav>
          <Link aria-current={current === 'home' ? 'page' : undefined} to="/dashboard">
            <House />
            {t('Home', 'Asosiy', 'Главная')}
          </Link>
          <Link to="/practice" aria-current={current === 'practice' ? 'page' : undefined}>
            <Dumbbell />
            {practice}
          </Link>
          <Link aria-current={current === 'results' ? 'page' : undefined} to="/profile">
            <ChartNoAxesColumn />
            {t('Results', 'Natijalar', 'Итоги')}
          </Link>
          <Link to="/explore" aria-current={current === 'explore' ? 'page' : undefined}>
            <Compass />
            {more}
          </Link>
        </nav>
        <StudyAccount name={name} />
      </div>
    </>
  )
}

export function StudyAccount({ name, sidebar }: { name?: string; sidebar?: boolean }) {
  const user = useAuthStore((s) => s.user)
  const { c: uiCopy } = useCopy()
  const firstName = name || user?.nickname || user?.fullName
  const t = useBillingText()
  const dialog = useRef<HTMLDialogElement>(null)
  const [menu, setMenu] = useState<'account' | null>(null)
  const close = () => dialog.current?.close()
  const openMenu = (value: 'account') => {
    setMenu(value)
    dialog.current?.showModal()
    dialog.current?.scrollTo(0, 0)
  }
  return (
    <>
      <div className="ic-user">
        <NotificationsBell />
        <button
          className="study-avatar"
          aria-haspopup="dialog"
          aria-expanded={menu === 'account'}
          onClick={() => openMenu('account')}
          aria-label={uiCopy('Account settings')}
        >
          <ProfileAvatar name={firstName} src={user?.avatarUrl} className="h-full w-full rounded-full" />
          {sidebar && <span className="sn-name">{firstName || t('Account', 'Hisob', 'Аккаунт')}</span>}
        </button>
      </div>
      {createPortal(
        <dialog
          ref={dialog}
          className="study-popup"
          data-menu={menu}
          aria-labelledby="study-menu-heading"
          onClose={() => setMenu(null)}
          onClick={(e) => {
            if (e.target === dialog.current) close()
          }}
        >
          {menu && (
            <div className="study-panel">
              <div className="study-heading">
                <h2 id="study-menu-heading">{t('Account', 'Hisob', 'Аккаунт')}</h2>
                <button onClick={close} aria-label={uiCopy('Close')}>
                  <X />
                </button>
              </div>
              <AccountMenu close={close} />
            </div>
          )}
        </dialog>,
        document.body,
      )}
    </>
  )
}
