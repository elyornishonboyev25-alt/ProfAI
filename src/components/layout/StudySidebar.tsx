import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronDown, ChevronsLeft, Menu, ShieldCheck, Sparkles, X } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import { useAuthStore } from '@/store/authStore'
import { hasOwnerAccess } from '@/utils/ownerAccess'
import { useCopy } from '@/i18n/interface'
import { StudyAccount } from '../dashboard/crystal/CrystalHeader'
import { useExamNavigation, type Exam, type Section } from './examNavigation'
import './study-sidebar.css'

function subscribeScreen(listener: () => void) {
  const screens = [window.matchMedia('(max-width: 759px)'), window.matchMedia('(max-width: 1099px)')]
  screens.forEach((screen) => screen.addEventListener('change', listener))
  return () => screens.forEach((screen) => screen.removeEventListener('change', listener))
}
function screenMode() {
  return window.innerWidth < 760 ? 'phone' : window.innerWidth < 1100 ? 'tablet' : 'desktop'
}

function Brand() {
  return (
    <Link className="sn-logo" to="/dashboard">
      <img src="/favicon-32x32.png" width="28" height="28" alt="" />
      IvyGoo
    </Link>
  )
}

export default function StudySidebar() {
  const location = useLocation()
  const { pathname, search } = location
  const t = useBillingText()
  const { c } = useCopy()
  const isOwner = useAuthStore(({ user }) => hasOwnerAccess(user?.email, user?.nickname))
  const routeExam =
    pathname.match(/^\/(?:vocabulary\/|mock\/)?(ielts|sat)(?:\/|$)/)?.[1] ??
    new URLSearchParams(search).get('exam')
  const [recentExam, setRecentExam] = useState<Exam>(() => {
    try {
      return localStorage.getItem('ivygoo:sidebar-exam') === 'sat' ? 'sat' : 'ielts'
    } catch {
      return 'ielts'
    }
  })
  const exam = routeExam === 'sat' || routeExam === 'ielts' ? routeExam : recentExam
  useEffect(() => {
    setRecentExam(exam)
    try {
      localStorage.setItem('ivygoo:sidebar-exam', exam)
    } catch {
      /* Session preference */
    }
  }, [exam])
  const items = useExamNavigation(exam)
  const premium: Section = { label: 'Premium', icon: Sparkles, path: '/premium' }
  const mode = useSyncExternalStore(subscribeScreen, screenMode, () => 'desktop')
  const current = pathname === '/' ? '/dashboard' : pathname.replace(/\/$/, '')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [compact, setCompact] = useState(() => {
    try {
      return localStorage.getItem('ivygoo:compact-sidebar') === '1'
    } catch {
      return false
    }
  })
  const rail = mode === 'tablet' || (mode === 'desktop' && compact)
  const dialog = useRef<HTMLDialogElement>(null)
  const desktop = useRef<HTMLElement>(null)
  const close = () => {
    dialog.current?.close()
    setExpanded(null)
  }
  useEffect(() => {
    close()
  }, [location.key, mode])
  function toggleSize() {
    close()
    try {
      localStorage.setItem('ivygoo:compact-sidebar', compact ? '0' : '1')
    } catch {
      /* Session only. */
    }
    setCompact(!compact)
  }
  function open() {
    setExpanded(null)
    dialog.current?.showModal()
  }
  useEffect(() => {
    if (!expanded || expanded.startsWith('drawer-')) return
    const control = desktop.current?.querySelector<HTMLButtonElement>('button[aria-expanded=true]')
    const dismiss = (event: Event) => {
      if (event.target instanceof Node && !control?.closest('.sn-set')?.contains(event.target))
        setExpanded(null)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExpanded(null)
        control?.focus()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [expanded])
  const menuLabel = t('Menu', 'Menyu', 'Меню')
  function matches(path: string) {
    if (path === '/' + exam) return current === path || (current === '/dashboard' && !search)
    if (path === '/ielts/tests') return /^\/ielts\/(?:\w+\/)?tests$/.test(current)
    if (path.startsWith('/profile'))
      return /^\/(profile|results|sat\/results|ielts\/analysis)(\/|$)/.test(current)
    if (path.startsWith('/dashboard?'))
      return current === '/dashboard' && new URLSearchParams(search).get('view') === 'plan'
    const base = path.split('?')[0]
    return current === base || current.startsWith(base + '/')
  }
  function row({ label, icon: Icon, path, links }: Section, drawer: boolean) {
    const id = path ?? 'tools'
    const selected = (path && matches(path)) || links?.some(([, url]) => matches(url))
    const controlled = (drawer ? 'drawer-' : 'rail-') + id
    const show = expanded === controlled
    const subActive = links?.find(([, url]) => matches(url))?.[1]
    const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (!drawer)
        desktop.current?.style.setProperty('--sn-y', e.currentTarget.getBoundingClientRect().top + 'px')
      setExpanded(show ? null : controlled)
    }
    const title = (
      <>
        <Icon aria-hidden="true" />
        <span>{label}</span>
      </>
    )
    const arrow = <ChevronDown className="sn-caret" aria-hidden="true" />
    return (
      <div key={id} className="sn-set" data-selected={selected} data-id={id}>
        <div className="sn-row">
          {path ? (
            <Link
              title={rail && !drawer ? label : undefined}
              aria-label={label}
              to={path}
              aria-current={selected && !subActive ? 'page' : undefined}
              onClick={close}
            >
              {title}
            </Link>
          ) : (
            <button
              title={rail && !drawer ? label : undefined}
              aria-label={label}
              aria-expanded={show}
              aria-controls={controlled}
              onClick={toggle}
            >
              {title}
              {arrow}
            </button>
          )}
          {links && path && (
            <button
              className="sn-more"
              aria-label={label + ' ' + menuLabel}
              aria-expanded={show}
              aria-controls={controlled}
              onClick={toggle}
            >
              {arrow}
            </button>
          )}
        </div>
        {links && (
          <div id={controlled} className="sn-sub" hidden={!show}>
            {links.map(([text, url, Symbol]) => (
              <Link
                key={url}
                to={url}
                aria-current={selected && subActive === url ? 'page' : undefined}
                onClick={close}
              >
                <Symbol aria-hidden="true" />
                {text}
              </Link>
            ))}
          </div>
        )}
      </div>
    )
  }
  function navigation(drawer: boolean) {
    return (
      <>
        <header>
          <Brand />
          <button
            aria-label={drawer ? c('Close') : c('Collapse sidebar')}
            onClick={drawer ? close : toggleSize}
          >
            {drawer ? <X /> : <ChevronsLeft />}
          </button>
        </header>
        <div className="exam-switch" data-exam={exam}>
          {(['sat', 'ielts'] as const).map((value) => (
            <Link
              key={value}
              to={'/' + value}
              aria-label={value.toUpperCase()}
              aria-current={value === exam ? 'true' : undefined}
            >
              {value.toUpperCase()}
            </Link>
          ))}
        </div>
        <nav
          aria-label={menuLabel}
          key={exam}
          onPointerOver={(event) => {
            if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return
            const row = event.target.closest<HTMLElement>('.sn-row')
            if (!row) return
            const style = event.currentTarget.style
            style.setProperty('--hover-y', row.offsetTop + 'px')
            style.setProperty('--hover-x', row.offsetLeft + 'px')
            style.setProperty('--hover-width', row.offsetWidth + 'px')
            style.setProperty('--hover-height', row.offsetHeight + 'px')
          }}
        >
          {items.map((item) => row(item, drawer))}
        </nav>
        <div className="sn-membership">{row(premium, drawer)}</div>
      </>
    )
  }
  const ownerLink = isOwner && (
    <Link
      className="sn-owner"
      to="/owner"
      aria-label={c('Owner dashboard')}
      aria-current={current === '/owner' ? 'page' : undefined}
    >
      <ShieldCheck aria-hidden="true" />
      <span>{c('Owner dashboard')}</span>
    </Link>
  )
  return (
    <>
      {mode !== 'phone' && isOwner && <div className="sn-owner-bar">{ownerLink}</div>}
      {mode !== 'phone' ? (
        <aside className="sn sn-side" ref={desktop} data-compact={rail}>
          <button
            className="sn-expand"
            aria-label={c('Expand sidebar')}
            onClick={() => (mode === 'tablet' ? open() : toggleSize())}
          >
            <ChevronsLeft />
          </button>
          {navigation(false)}
          <StudyAccount sidebar />
        </aside>
      ) : (
        <div className="sn sn-mobile">
          <button aria-label={menuLabel} aria-haspopup="dialog" onClick={() => open()}>
            <Menu />
          </button>
          <Brand />
          <StudyAccount />
          {ownerLink}
        </div>
      )}
      <dialog
        className="sn sn-drawer"
        ref={dialog}
        aria-label={menuLabel}
        onClose={() => setExpanded(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget && e.clientX > e.currentTarget.getBoundingClientRect().right)
            close()
        }}
      >
        {navigation(true)}
      </dialog>
    </>
  )
}
