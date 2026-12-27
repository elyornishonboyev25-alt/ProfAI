import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Calculator,
  ChevronDown,
  FileText,
  Headphones,
  Menu,
  Mic,
  Target,
  X,
} from 'lucide-react'
import { BrandLogo } from '@/components/brand/BrandLogo'
import LanguageSelector from '@/components/layout/LanguageSelector'
import { useBillingText } from '@/features/billing/copy'

const tools = [
  { title: 'Shadowing', path: '/shadowing-lab', icon: Mic },
  { title: 'Articles', path: '/articles', icon: FileText },
  { title: 'Podcasts', path: '/podcast', icon: Headphones },
  { title: 'Vocabulary', path: '/vocabulary', icon: BookOpen },
  { title: 'SAT Hard Questions', path: '/sat/hard-questions', icon: Target },
  { title: 'SAT Question Bank', path: '/sat/question-bank', icon: FileText },
  { title: 'IELTS Band Calculator', path: '/tools/ielts-band', icon: Calculator },
  { title: 'Listening Calculator', path: '/tools/listening-band', icon: Headphones },
  { title: 'Reading Calculator', path: '/tools/reading-band', icon: BookOpen },
]
export function LaunchHeader() {
  const t = useBillingText()
  const [menu, setMenu] = useState(false)
  return (
    <header className="launch-header">
      <Link to="/" aria-label="IvyGoo home">
        <BrandLogo height={40} />
      </Link>
      <nav className={menu ? 'launch-nav is-open' : 'launch-nav'} aria-label="Main navigation">
        <details className="launch-tools-menu">
          <summary>
            {t('Tools', 'Vositalar', 'Инструменты')} <ChevronDown size={16} />
          </summary>
          <div className="launch-mega-menu">
            {tools.map(({ title, path, icon: Icon }) => (
              <Link key={path} to={path} onClick={() => setMenu(false)}>
                <Icon size={19} />
                {title}
              </Link>
            ))}
          </div>
        </details>
        <Link to="/about#about" onClick={() => setMenu(false)}>
          {t('About IvyGoo', 'IvyGoo haqida', 'Об IvyGoo')}
        </Link>
        <Link to="/about#plans" onClick={() => setMenu(false)}>
          {t('Plans', 'Tariflar', 'Тарифы')}
        </Link>
        <div className="launch-mobile-language">
          <LanguageSelector />
        </div>
      </nav>
      <div className="launch-header-actions">
        <LanguageSelector />
        <Link to="/login" className="launch-login-link">
          {t('Log in', 'Kirish', 'Войти')}
        </Link>
        <Link to="/register" className="launch-primary">
          {t('Start', 'Boshlash', 'Начать')}
          <ArrowRight size={16} />
        </Link>
      </div>
      <button
        className="launch-menu-button"
        aria-label={menu ? 'Close navigation' : 'Open navigation'}
        aria-expanded={menu}
        onClick={() => setMenu(!menu)}
      >
        {menu ? <X /> : <Menu />}
      </button>
    </header>
  )
}
export function LaunchFooter() {
  return (
    <footer className="launch-footer">
      <div>
        <BrandLogo height={40} />
        <p>IELTS. SAT. Your next chapter.</p>
        <small>© {new Date().getFullYear()} IvyGoo</small>
      </div>
      <div>
        <h4>Practice</h4>
        <Link to="/ielts">IELTS</Link>
        <Link to="/sat">Digital SAT</Link>
        <Link to="/register">Start preparation</Link>
        <Link to="/login">Log in</Link>
      </div>
      <div>
        <h4>Study tools</h4>
        {tools.slice(0, 6).map((tool) => (
          <Link key={tool.path} to={tool.path}>
            {tool.title}
          </Link>
        ))}
      </div>
      <div>
        <h4>Calculators</h4>
        {tools.slice(6).map((tool) => (
          <Link key={tool.path} to={tool.path}>
            {tool.title}
          </Link>
        ))}
      </div>
      <div>
        <h4>IvyGoo</h4>
        <Link to="/about#about">About</Link>
        <Link to="/about#plans">Plans</Link>
        <Link to="/about#faq">FAQ</Link>
        <a href="https://t.me/nishonboyev7" target="_blank" rel="noopener noreferrer">
          Support <ArrowUpRight size={14} />
        </a>
      </div>
    </footer>
  )
}
