import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Calculator,

  ChevronDown,

  House,
  Landmark,
  Library,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
  BookOpen,
  type LucideIcon,
} from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import { useAuthStore } from '@/store/authStore'
import { hasOwnerAccess } from '@/utils/ownerAccess'
import { useCopy } from '@/i18n/interface'
import { StudyAccount } from '../dashboard/crystal/CrystalHeader'
import { useStudyGroups } from '../dashboard/crystal/StudyMenu'
import { useExamNavigation, type Exam } from './examNavigation'
import './study-sidebar.css'

type Section = {
  id: string
  label: string
  icon: LucideIcon
  path?: string
  links?: [string, string, LucideIcon][]
}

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
  const { pathname, search, hash } = location
  const t = useBillingText()
  const { c } = useCopy()
  const [community, admissions, calculators] = useStudyGroups(true)
  const isOwner = useAuthStore(({ user }) => hasOwnerAccess(user?.email, user?.nickname))
  const routeExam = pathname.startsWith('/admission') ? 'sat' : pathname.match(/^\/(?:vocabulary\/|mock\/)?(ielts|sat)(?:\/|$)/)?.[1] ?? new URLSearchParams(search).get('exam')
  const [recentExam, setRecentExam] = useState<Exam>(() => {
    try { return localStorage.getItem('ivygoo:sidebar-exam') === 'sat' ? 'sat' : 'ielts' }
    catch { return 'ielts' }
  })
  const exam = routeExam === 'sat' || routeExam === 'ielts' ? routeExam : recentExam
  useEffect(() => {
    setRecentExam(exam)
    try { localStorage.setItem('ivygoo:sidebar-exam', exam) } catch { /* Session preference */ }
  }, [exam])
  const groups = useExamNavigation(exam)
  const primary: Section[] = [
    { id: 'home', label: c('Dashboard'), icon: House, path: '/' + exam },
  ]
  if (isOwner) {
    primary.push({ id: 'owner', label: c('Owner dashboard'), icon: ShieldCheck, path: '/owner' })
  }
  const tools: Section[] = [
    ...(exam === 'sat' ? [{
      id: 'admission',
      label: admissions.title,
      icon: Landmark,
      path: admissions.path,
      links: admissions.items,
    }] : []),
    { id: 'calculators', label: calculators.title, icon: Calculator, links: calculators.items.filter(([, path]) => exam === 'sat' ? path.startsWith('/sat/') : path.startsWith('/tools/')) },
  ]
  const premium: Section = { id: 'premium', label: 'Premium', icon: Sparkles, path: '/premium' }
  const social: Section[] = community.items.filter(([, path]) => path === '/learning-center' && exam === 'ielts').map(([label, path, icon]) => ({
    id: path.slice(1),
    label,
    path,
    icon,
  }))
  const sections = [...primary, ...groups.flatMap(group => group.items.map(([label,path,icon]) => ({ id: path, label, path, icon } as Section))), ...tools, ...social, premium]
  const mode = useSyncExternalStore(subscribeScreen, screenMode, () => 'desktop')
  const current = pathname === '/' ? '/dashboard' : pathname.replace(/\/$/, '')
  const active = /^\/(profile|results|sat\/results|ielts\/analysis)(\/|$)/.test(current)
    ? 'results'
    : current.startsWith('/u/')
      ? 'community'
      : current.startsWith('/learning-center/')
        ? 'learning-center'
        : current.startsWith('/admission/')
          ? 'admission'
          : current.startsWith('/tools/') || current === '/sat/calculator'
            ? 'calculators'
            : (sections.find(
                (s) =>
                  s.path === current ||
                  s.links?.some(([, url]) => current === url || current.startsWith(url + '/')),
              )?.id ?? current.split('/')[1])
  const [expanded, setExpanded] = useState<string | null>(null)
  const [query, setQuery] = useState('')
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
    setQuery('')
    setExpanded(null)
  }
  useEffect(() => {
    close()
  }, [location.key, active, mode])
  function toggleSize() {
    close()
    try {
      localStorage.setItem('ivygoo:compact-sidebar', compact ? '0' : '1')
    } catch {
      /* Session only. */
    }
    setCompact(!compact)
  }
  const open = useCallback((focusSearch = false) => {
    setExpanded(null)
    const drawer = dialog.current
    if (!drawer) return
    drawer.showModal()
    if (focusSearch) drawer.querySelector('input')?.focus()
  }, [])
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
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k' || document.querySelector('dialog[open]'))
        return
      e.preventDefault()
      const input = desktop.current?.querySelector('input')
      if (input?.offsetWidth) input.focus()
      else open(true)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open])
  const menuLabel = t('Menu', 'Menyu', 'Меню')
  const searchLabel = t('Search pages', 'Sahifa qidirish', 'Поиск страниц')
  const normalized = query.trim().toLowerCase()
  const shortcuts: Section[] = [
    { id: 'practice', label: t('Practice', 'Mashq', 'Практика'), icon: Library, path: '/practice' },
    { id: 'explore', label: t('Explore', 'Bo‘limlar', 'Разделы'), icon: Search, path: '/explore' },
    { id: 'words', label: c('My Words'), icon: BookOpen, path: '/vocabulary/my-words' },
    {
      id: 'voice',
      label: t('Voice Rooms', 'Ovozli xonalar', 'Голосовые комнаты'),
      icon: Users,
      path: '/community?mode=voice',
    },
  ]
  const choices = [...sections, ...shortcuts]
    .flatMap((s) => [
      ...(s.path ? [{ label: s.label, path: s.path, icon: s.icon }] : []),
      ...(s.links ?? []).map(([label, path, icon]) => ({
        label: s.id === 'sat' || s.id === 'ielts' ? s.label + ' · ' + label : label,
        path,
        icon,
      })),
    ])
    .filter((item) => item.label.toLowerCase().includes(normalized))
  function row({ id, label, icon: Icon, path, links }: Section, drawer: boolean) {
    const catalogSkill = current === '/ielts/tests' ? hash.slice(1) || 'listening' : ''
    const selected = (id === 'home' && current === '/dashboard' && !search) || path === current + search + hash ||
      (path === current && !search && !hash) ||
      (catalogSkill && path === '/ielts/' + catalogSkill + '/tests') ||
      (id === active && Boolean(links)) ||
      (path === '/sat/mocks?collection=full' && current === '/sat/mocks' && !search)
    const controlled = (drawer ? 'drawer-' : 'rail-') + id
    const show = expanded === controlled
    const subActive = links?.find(
      ([, href]) => href === current + search + hash || current === href || current.startsWith(href + '/'),
    )?.[1]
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
              title={label}
              aria-label={label}
              to={path}
              aria-current={selected && !subActive ? 'page' : undefined}
              onClick={close}
            >
              {title}
            </Link>
          ) : (
            <button
              title={label}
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
            {drawer ? <X /> : <PanelLeftClose />}
          </button>
        </header>
        <div className="exam-switch" data-exam={exam}>
          {(['sat','ielts'] as const).map(value => <Link key={value} to={'/' + value} aria-label={value.toUpperCase()} aria-current={value === exam ? 'true' : undefined}>{value.toUpperCase()}</Link>)}
        </div>
        {!drawer && rail && (
          <button className="sn-find" aria-label={searchLabel} onClick={() => open(true)}>
            <Search />
          </button>
        )}
        <label className="sn-search">
          <Search />
          <input
            type="search"
            aria-label={searchLabel}
            placeholder={searchLabel}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && query) {
                e.preventDefault()
                setQuery('')
              }
              if (e.key === 'Enter' && normalized)
                e.currentTarget.closest('.sn')?.querySelector<HTMLAnchorElement>('.sn-found a')?.click()
            }}
          />
          {!query && <kbd>{/Mac/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd>}
        </label>
        <nav
          onScroll={() => {
            if (!drawer) setExpanded(null)
          }}
          aria-label={menuLabel}
          className={normalized ? 'sn-found' : ''}
        >
          {normalized ? (
            choices.length ? (
              choices.filter((item,index) => choices.findIndex(other => other.path === item.path) === index).map(({ label, path, icon: Icon }) => (
                <Link key={path} to={path} onClick={close}>
                  <Icon />
                  {label}
                </Link>
              ))
            ) : (
              <p role="status">{t('No matching pages', 'Sahifa topilmadi', 'Ничего не найдено')}</p>
            )
          ) : (
            <>
              {primary.map((s) => row(s, drawer))}
              <div className="exam-groups" key={exam}>{groups.map(group => group.collapsible && (drawer || !rail) ? (
                <details key={group.title} className="sn-resources" open={group.items.some(([, path]) => path === pathname + search)}>
                  <summary><BookOpen aria-hidden="true" />{group.title}<ChevronDown aria-hidden="true" /></summary>
                  {group.items.map(([label,path,icon]) => row({ id: path, label, path, icon }, drawer))}
                </details>
              ) : <section key={group.title}>
                {group.items.length > 1 && <h2>{group.title}</h2>}
                {group.items.map(([label,path,icon]) => row({ id: path, label, path, icon }, drawer))}
              </section>)}</div>
              <hr />
              {tools.map((s) => row(s, drawer))}


              {social.filter(s => !groups.some(g => g.items.some(item => item[1] === s.path))).map(s => row(s, drawer))}

            </>
          )}
        </nav>
        <div className="sn-membership">{row(premium, drawer)}</div>
      </>
    )
  }
  return (
    <>
      {mode !== 'phone' ? (
        <aside className="sn sn-side" ref={desktop} data-compact={rail}>
          <button
            className="sn-expand"
            aria-label={c('Expand sidebar')}
            onClick={() => (mode === 'tablet' ? open() : toggleSize())}
          >
            <PanelLeftOpen />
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
        </div>
      )}
      <dialog
        className="sn sn-drawer"
        ref={dialog}
        aria-label={menuLabel}
        onClose={() => {
          setQuery('')
          setExpanded(null)
        }}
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
