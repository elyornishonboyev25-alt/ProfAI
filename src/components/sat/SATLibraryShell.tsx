import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Search, ArrowUpRight, Layers, Database, Target } from 'lucide-react'
import CrystalHeader from '@/components/dashboard/crystal/CrystalHeader'
import { useBillingText } from '@/features/billing/copy'
import UiText from '@/components/common/UiText'
import '@/components/catalog/library.css'
import './library.css'
export default function SATLibraryShell({
  bank = false,
  challenge = false,
  query,
  setQuery,
  children,
}: {
  bank?: boolean
  challenge?: boolean
  query: string
  setQuery: (s: string) => void
  children: ReactNode
}) {
  const t = useBillingText()
  const placeholder = challenge
    ? t('Search topics or questions', 'Mavzu yoki savolni izlash', 'Поиск тем и вопросов')
    : bank
      ? t('Search topics or skills', 'Mavzu yoki ko‘nikmani izlash', 'Поиск тем и навыков')
      : t('Search tests', 'Testlarni qidirish', 'Поиск тестов')
  const searchInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchInput.current?.focus()
      }
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])
  return (
    <div className="il-shell sat-library">
      <div className="ivyCrystal">
        <CrystalHeader library />
      </div>
      <div className="il-body">
        <div className="il-title">
          <h1>
            {t('SAT test library', 'SAT testlari', 'Тесты SAT')}
            <Layers aria-hidden="true" />
          </h1>
          <label>
            <Search />
            <input
              ref={searchInput}
              aria-keyshortcuts="Control+k Meta+k"
              type="search"
              placeholder={placeholder}
              aria-label={placeholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <Link to="/profile?exam=sat">
            <UiText text="My Results" />
            <ArrowUpRight size={18} />
          </Link>
        </div>
        <nav className="sat-links" aria-label="SAT">
          {['Full Mocks', 'Question Bank', 'Hard Questions'].map((name, i) => (
            <Link
              key={name}
              to={['/sat/mocks', '/sat/question-bank', '/sat/hard-questions'][i]}
              aria-current={i === (challenge ? 2 : bank ? 1 : 0) ? 'page' : undefined}
            >
              {i === 0 ? <Layers /> : i === 1 ? <Database /> : <Target />}
              <UiText text={name} />
            </Link>
          ))}
        </nav>
        {children}{' '}
      </div>
    </div>
  )
}
