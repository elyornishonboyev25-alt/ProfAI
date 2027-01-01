import CrystalHeader from '@/components/dashboard/crystal/CrystalHeader'
import { useBillingText } from '@/features/billing/copy'
import '@/components/catalog/library.css'
import { useCopy } from '@/i18n/interface'

import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowUpRight, Search, BookOpen, Headphones, Mic, PenLine, Layers, Timer } from 'lucide-react'
const InProcessPanel = lazy(() => import('@/components/tests/InProcessPanel'))
import BrandPageLoader from '@/components/common/BrandPageLoader'
import { Link } from 'react-router-dom'
import { TestLibraryContext } from '@/components/catalog/TestLibraryContext'
import '@/styles/test-library-premium.css'
import '@/styles/library-layout.css'
const IELTSSectionTests = lazy(() => import('./IELTSSectionTests'))
const IELTSWritingTests = lazy(() => import('./IELTSWritingTests'))
const IELTSSpeakingTests = lazy(() => import('./IELTSSpeakingTests'))
const MockIELTS = lazy(() => import('./MockIELTS'))

const skills = [
  { id: 'listening', label: 'Listening', icon: Headphones },
  { id: 'reading', label: 'Reading', icon: BookOpen },
  { id: 'writing', label: 'Writing', icon: PenLine },
  { id: 'speaking', label: 'Speaking', icon: Mic },
  { id: 'mocks', label: 'Full Mocks', icon: Layers },
  { id: 'in-process', label: 'In progress', icon: Timer },
] as const

type TabId = (typeof skills)[number]['id']

function skillFromLocation(pathname: string, hash: string, section?: string): TabId {
  for (const requested of [hash.slice(1), section, pathname.split('/')[2]]) {
    const match = skills.find((skill) => skill.id === requested)
    if (match) return match.id
  }
  return 'listening'
}

export default function IELTSTestLibraryPremium() {
  const t = useBillingText()
  const { c: uiCopy } = useCopy()
  const location = useLocation()
  const navigate = useNavigate()
  const { section } = useParams<{ section?: string }>()
  const [activeSkill, setActiveSkill] = useState<TabId>(() =>
    skillFromLocation(location.pathname, location.hash, section),
  )
  const tabList = useRef<HTMLDivElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const [search, setSearch] = useState('')

  useEffect(() => {
    const focusSearch = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && searchInput.current) {
        event.preventDefault()
        searchInput.current.focus()
      }
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])

  useEffect(() => {
    setActiveSkill(skillFromLocation(location.pathname, location.hash, section))
  }, [location.hash, location.pathname, section])

  useEffect(() => {
    const reveal = () => {
      const current = document.getElementById(`ielts-tab-${activeSkill}`)
      const list = tabList.current
      if (!current || !list) return
      const left = current.offsetLeft
      if (left < list.scrollLeft) list.scrollLeft = left
      else if (left + current.offsetWidth > list.scrollLeft + list.clientWidth)
        list.scrollLeft = left + current.offsetWidth - list.clientWidth
    }
    reveal()
    window.addEventListener('resize', reveal)
    return () => window.removeEventListener('resize', reveal)
  }, [activeSkill])

  const selectTab = (id: TabId) => {
    setSearch('')
    setActiveSkill(id)
    navigate(
      { pathname: '/ielts/tests', hash: `#${id}` },
      { replace: true, state: location.state, preventScrollReset: true },
    )
  }

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, skill: TabId) => {
    const index = skills.findIndex((item) => item.id === skill)
    const nextIndex =
      event.key === 'ArrowRight'
        ? (index + 1) % skills.length
        : event.key === 'ArrowLeft'
          ? (index - 1 + skills.length) % skills.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? skills.length - 1
              : -1
    if (nextIndex < 0) return
    event.preventDefault()
    const nextSkill = skills[nextIndex].id
    selectTab(nextSkill)
    document.getElementById(`ielts-tab-${nextSkill}`)?.focus()
  }

  return (
    <div className="il-shell ielts-library">
      <div className="ivyCrystal">
        <CrystalHeader library />
      </div>
      <div className="il-body">
        <div className="il-title">
          <h1>
            {t('IELTS test library', 'IELTS testlari', 'Тесты IELTS')}
            <BookOpen aria-hidden="true" />
          </h1>
          {activeSkill !== 'in-process' && (
            <label>
              <Search />
              <input
                type="search"
                ref={searchInput}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('Search tests or topics', 'Test yoki mavzu nomi', 'Найти тест или тему')}
                aria-label={t('Search tests', 'Testni qidirish', 'Поиск тестов')}
              />
            </label>
          )}
          <Link to="/profile?exam=ielts">
            {uiCopy('My Results')} <ArrowUpRight />
          </Link>
        </div>
        <div
          id="ielts-skill-tabs"
          className="il-tabs"
          role="tablist"
          ref={tabList}
          aria-label={uiCopy('IELTS skills')}
        >
          {skills.map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              role="tab"
              id={'ielts-tab-' + id}
              key={id}
              tabIndex={id === activeSkill ? 0 : -1}
              aria-selected={id === activeSkill}
              aria-controls="ielts-test-panel"
              onClick={() => selectTab(id)}
              onKeyDown={(e) => handleTabKeyDown(e, id)}
            >
              <Icon aria-hidden="true" />
              {id === 'in-process' ? t(label, 'Jarayonda', 'В процессе') : uiCopy(label)}
            </button>
          ))}
        </div>
        <div id="ielts-test-panel" role="tabpanel" aria-labelledby={'ielts-tab-' + activeSkill}>
          <TestLibraryContext.Provider value={{ search, onSearchChange: setSearch }}>
            <Suspense fallback={<BrandPageLoader compact label={uiCopy('Opening page')} />}>
              {activeSkill === 'listening' && <IELTSSectionTests sectionOverride="listening" embedded />}
              {activeSkill === 'reading' && <IELTSSectionTests sectionOverride="reading" embedded />}
              {activeSkill === 'writing' && <IELTSWritingTests embedded />}
              {activeSkill === 'speaking' && <IELTSSpeakingTests embedded />}
              {activeSkill === 'mocks' && <MockIELTS embedded />}
              {activeSkill === 'in-process' && <InProcessPanel exam="IELTS" showEmpty />}
            </Suspense>
          </TestLibraryContext.Provider>
        </div>
      </div>
    </div>
  )
}
