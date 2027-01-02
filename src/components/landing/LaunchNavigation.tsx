import { apiClient } from '@/lib/apiClient'
import { useRef, useState } from 'react'
import { useAuthStore } from '@/store/authStore'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Menu, X } from 'lucide-react'
import { BrandLogo } from '@/components/brand/BrandLogo'
import LanguageSelector from '@/components/layout/LanguageSelector'
import { useBillingText } from '@/features/billing/copy'

import { isPremiumUser } from '@/utils/premiumAccess'
export function LaunchHeader() {
  const paid = useAuthStore((s) => isPremiumUser(s.user))
  const signedIn = useAuthStore((s) => Boolean(s.user))
  const t = useBillingText()
  const toggle = useRef<HTMLButtonElement>(null)
  const [menu, setMenu] = useState(false)
  return (
    <header
      className="launch-header"
      onKeyDown={(event) => {
        if (menu && event.key === 'Escape') {
          setMenu(false)
          toggle.current?.focus()
        }
      }}
    >
      <Link to="/" aria-label="IvyGoo home">
        <BrandLogo height={40} />
      </Link>
      <nav
        id="launch-navigation"
        className={menu ? 'launch-nav is-open' : 'launch-nav'}
        aria-label="Main navigation"
      >
        <Link to="/about#voices" onClick={() => setMenu(false)}>
          {t('Reviews', 'Fikrlar', 'Отзывы')}
        </Link>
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
        {signedIn ? (
          <>
            <button
              onClick={async () => {
                const { refreshToken, clearSession } = useAuthStore.getState()
                try {
                  await apiClient.post('/auth/logout', { refreshToken })
                } catch {
                  /* Also sign out locally when offline. */
                }
                if (useAuthStore.getState().refreshToken === refreshToken) clearSession()
              }}
            >
              {t('Sign out', 'Chiqish', 'Выйти')}
            </button>
            <Link to={paid ? '/dashboard' : '/#plans'} className="launch-primary">
              {paid ? t('Dashboard', 'Bosh sahifa', 'Главная') : 'Premium'}
            </Link>
          </>
        ) : (
          <>
            <Link to="/login" className="launch-login-link">
              {t('Log in', 'Kirish', 'Войти')}
            </Link>
            <Link to="/register" className="launch-primary">
              {t('Start', 'Boshlash', 'Начать')}
              <ArrowRight size={16} />
            </Link>
          </>
        )}
      </div>
      <button
        ref={toggle}
        aria-controls="launch-navigation"
        className="launch-menu-button"
        aria-label={
          menu
            ? t('Close navigation', 'Menyuni yopish', 'Закрыть меню')
            : t('Open navigation', 'Menyuni ochish', 'Открыть меню')
        }
        aria-expanded={menu}
        onClick={() => setMenu(!menu)}
      >
        {menu ? <X /> : <Menu />}
      </button>
    </header>
  )
}
export function LaunchFooter() {
  const paid = useAuthStore((s) => isPremiumUser(s.user))
  const signedIn = useAuthStore((s) => Boolean(s.user))
  const t = useBillingText()
  return (
    <footer className="launch-footer">
      <div>
        <BrandLogo height={40} />
        <p>IELTS. SAT. Your next chapter.</p>
        <small>© {new Date().getFullYear()} IvyGoo</small>
      </div>
      <div>
        <h4>{t('Practice', 'Mashqlar', 'Практика')}</h4>
        <Link to="/about#about">IELTS</Link>
        <Link to="/about#about">Digital SAT</Link>
        {signedIn ? (
          <Link to={paid ? '/dashboard' : '/#plans'}>
            {paid ? t('Dashboard', 'Bosh sahifa', 'Главная') : 'Premium'}
          </Link>
        ) : (
          <>
            <Link to="/register">{t('Start preparation', 'Boshlash', 'Начать')}</Link>
            <Link to="/login">{t('Log in', 'Kirish', 'Войти')}</Link>
          </>
        )}
      </div>
      <div>
        <h4>IvyGoo</h4>
        <Link to="/about#about">{t('About IvyGoo', 'IvyGoo haqida', 'Об IvyGoo')}</Link>
        <Link to="/about#plans">{t('Plans', 'Tariflar', 'Тарифы')}</Link>
        <Link to="/about#faq">FAQ</Link>
        <a href="https://t.me/nishonboyev7" target="_blank" rel="noopener noreferrer">
          {t('Support', 'Yordam', 'Поддержка')} <ArrowUpRight size={14} />
        </a>
      </div>
    </footer>
  )
}
