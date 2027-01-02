import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { ArrowUpRight, Menu, X, ArrowRight, LogOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { apiClient } from '@/lib/apiClient'
import { useAuthStore } from '@/store/authStore'
import { BrandLogo } from '@/components/brand/BrandLogo'
import LanguageSelector from '@/components/layout/LanguageSelector'
import { useBillingText } from '@/features/billing/copy'
import { isPremiumUser } from '@/utils/premiumAccess'
import { BILLING_PRODUCTS } from '@/features/billing/catalog'

function useNavigation() {
  const t = useBillingText()
  return [
    ['/features', t('Features', 'Imkoniyatlar', 'Возможности')],
    ['/materials', t('Materials', 'Materiallar', 'Материалы')],
    ['/pricing', t('Pricing', 'Tariflar', 'Цены')],
    ['/reviews', t('Reviews', 'Fikrlar', 'Отзывы')],
    ['/faq', 'FAQ'],
  ]
}

export function LaunchHeader() {
  const [menu, setMenu] = useState(false)
  const nav = useNavigation(),
    t = useBillingText(),
    user = useAuthStore((s) => s.user)
  const paid = isPremiumUser(user)
  const sale = Math.min(...BILLING_PRODUCTS.map((product) => product.discount))
  return (
    <>
      {!paid && sale > 0 && (
        <Link to="/pricing#plans" className="studioOffer">
          {t('Save', 'Chegirma', 'Скидка')} {sale}% ·{' '}
          {t('All Premium plans', 'Barcha Premium tariflarida', 'Все тарифы Premium')}{' '}
          <b>
            {t('View plans', 'Tariflar', 'Тарифы')} <ArrowRight size={15} />
          </b>
        </Link>
      )}
      <header
        className="studioNav"
        onKeyDown={(e) => {
          if (e.key === 'Escape') setMenu(false)
        }}
      >
        <Link to={paid ? '/about' : '/'} aria-label="IvyGoo">
          <BrandLogo height={36} />
        </Link>
        <nav id="explore-nav" data-open={menu}>
          {nav.map(([url, name]) => (
            <NavLink key={url} to={url} onClick={() => setMenu(false)}>
              {name}
            </NavLink>
          ))}
          <div>
            <LanguageSelector />
          </div>
        </nav>
        <div>
          <LanguageSelector />
          {user ? (
            <button
              aria-label={t('Sign out', 'Chiqish', 'Выйти')}
              onClick={async () => {
                const { refreshToken, clearSession } = useAuthStore.getState()
                try {
                  await apiClient.post('/auth/logout', { refreshToken })
                } catch {
                  /* Local logout remains available offline. */
                }
                if (useAuthStore.getState().refreshToken === refreshToken) clearSession()
              }}
            >
              <LogOut size={18} />
            </button>
          ) : (
            <Link className="studioSign" to="/login">
              {t('Sign in', 'Kirish', 'Войти')}
            </Link>
          )}
          <Link className="studioButton" to={paid ? '/dashboard' : user ? '/pricing#plans' : '/register'}>
            {paid
              ? t('Dashboard', 'Kabinet', 'Кабинет')
              : user
                ? 'Premium'
                : t('Sign up', 'Ro‘yxatdan o‘tish', 'Регистрация')}
          </Link>
          <button
            className="studioMenu"
            aria-expanded={menu}
            aria-controls="explore-nav"
            aria-label="Menu"
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
    </>
  )
}

export function LaunchFooter() {
  const nav = useNavigation(),
    t = useBillingText(),
    { i18n } = useTranslation()
  const user = useAuthStore((s) => s.user)
  return (
    <footer className="studioFoot">
      <div>
        <Link to="/">
          <BrandLogo height={36} />
        </Link>
        <section>
          <h3>IvyGoo</h3>
          {nav.map(([path, title]) => (
            <Link key={path} to={path}>
              {title}
            </Link>
          ))}
        </section>
        <section>
          <h3>{t('Practice', 'Mashqlar', 'Практика')}</h3>
          <Link to="/materials#ielts">IELTS Academic</Link>
          <Link to="/materials#sat">Digital SAT</Link>
          <Link to="/features#reading">Reading</Link>
          <Link to="/features#listening">Listening</Link>
          <Link to="/features#feedback">Writing & Speaking</Link>
        </section>
        <section>
          <h3>{t('Study tools', 'Vositalar', 'Инструменты')}</h3>
          {['Vocabulary', 'Shadowing', 'Podcasts', 'Articles', 'AI Coach'].map((x) => (
            <Link key={x} to={'/features#' + x.toLowerCase().replace(' ', '-')}>
              {x}
            </Link>
          ))}
        </section>
        <section>
          <h3>{t('Connect', 'Aloqa', 'Связь')}</h3>
          <a href="https://dayx.uz/" target="_blank" rel="noopener noreferrer">
            {t('Become a creator', 'Bloger bo‘ling', 'Стать автором')} ↗
          </a>
          <a href="https://t.me/nishonboyev7">{t('Support', 'Yordam', 'Поддержка')}</a>
          <a href="https://t.me/IvyGoo_bot">
            Telegram <ArrowUpRight size={14} />
          </a>
          {!user && <Link to="/login">{t('Sign in', 'Kirish', 'Войти')}</Link>}
        </section>
        <section>
          <h3>{t('Language', 'Til', 'Язык')}</h3>
          {[
            ['en', 'English'],
            ['uz', 'O‘zbekcha'],
            ['ru', 'Русский'],
          ].map(([lang, name]) => (
            <button
              key={lang}
              aria-pressed={i18n.language.startsWith(lang)}
              onClick={() => void i18n.changeLanguage(lang)}
            >
              {name}
            </button>
          ))}
        </section>
      </div>
      <div>
        <span>
          © {new Date().getFullYear()} IvyGoo ·{' '}
          {t(
            'Independent exam preparation. Scores are estimates.',
            'Mustaqil tayyorgarlik platformasi. Ballar taxminiy.',
            'Независимая подготовка. Баллы ориентировочные.',
          )}
        </span>
        <Link to="/terms">{t('Terms', 'Shartlar', 'Условия')}</Link>
        <Link to="/privacy">{t('Privacy', 'Maxfiylik', 'Приватность')}</Link>
      </div>
    </footer>
  )
}
