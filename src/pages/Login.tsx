import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { BrandLogo } from '@/components/brand/BrandLogo'
import LanguageSelector from '@/components/layout/LanguageSelector'
import { apiClient } from '@/lib/apiClient'
import GoogleAuthButton from '@/components/auth/GoogleAuthButton'
import EmailCodeForm, { type EmailAuthSession } from '@/components/auth/EmailCodeForm'
import { finishAccountAccess } from '@/lib/finishAccountAccess'
import { useBillingText } from '@/features/billing/copy'
import { takeFlashToast } from '@/utils/authFlash'
import { useToastStore } from '@/store/toastStore'
import '@/styles/gmail-access.css'
import '@/styles/launch.css'
import './entry.css'

function destination() {
  const plan = new URLSearchParams(window.location.search).get('plan')
  return plan ? '/?plan=' + encodeURIComponent(plan) + '#plans' : '/#plans'
}
function TelegramButton() {
  const root = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const host = root.current!
    const telegram = window as Window & { ivyTelegram?: (data: unknown) => void }
    telegram.ivyTelegram = async (data) => {
      try {
        const session = await apiClient.post<EmailAuthSession>('/auth/telegram/web', data, { auth: false })
        await finishAccountAccess(session, destination(), 'telegram')
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Telegram sign-in failed')
      }
    }
    const script = document.createElement('script')
    script.src = 'https://telegram.org/js/telegram-widget.js?22'
    Object.assign(script.dataset, {
      telegramLogin: 'IvyGoo_bot',
      size: 'large',
      radius: '20',
      onauth: 'ivyTelegram(user)',
    })
    script.onerror = () => setError('Telegram unavailable. Try Google or Gmail.')
    host.append(script)
    return () => {
      delete telegram.ivyTelegram
      host.replaceChildren()
    }
  }, [])
  return (
    <>
      <div className="entry-tg" ref={root} />
      {error && <small role="alert">{error}</small>}
    </>
  )
}

export default function Login() {
  const t = useBillingText(),
    location = useLocation()
  const [join, toggle] = useState(location.pathname === '/register')
  useEffect(() => {
    const flash = takeFlashToast()
    if (flash) useToastStore.getState().pushToast(flash)
  }, [])
  const google = async (idToken: string) =>
    finishAccountAccess(
      await apiClient.post<EmailAuthSession>('/auth/google', { idToken, allowCreate: true }, { auth: false }),
      destination(),
      'google',
    )
  const login = t('Sign in', 'Kirish', 'Войти'),
    signup = t('Sign up', 'Ro‘yxatdan o‘tish', 'Регистрация')
  return (
    <main className={'entry ' + (join ? 'joining' : '')}>
      <section>
        <div>
          <Link to="/">
            <BrandLogo height={38} />
          </Link>
          <LanguageSelector />
        </div>
        <nav>
          {[login, signup].map((tab, i) => (
            <button key={tab} aria-pressed={join === !!i} onClick={() => toggle(!!i)}>
              {tab}
            </button>
          ))}
        </nav>
        <h1 key={String(join)}>
          {join
            ? t('Create your account', 'Hisob yarating', 'Создайте аккаунт')
            : t('Welcome back', 'Xush kelibsiz', 'С возвращением')}
        </h1>
        <p>
          {t(
            'One account for IELTS and Digital SAT',
            'IELTS va Digital SAT uchun bitta hisob',
            'Один аккаунт для IELTS и Digital SAT',
          )}
        </p>
        <GoogleAuthButton mode={join ? 'signup' : 'signin'} onCredential={google} />
        <TelegramButton />
        <div className="launch-auth-divider">
          <span />
          {t('or use a Gmail code', 'yoki Gmail kodi bilan', 'или код Gmail')}
          <span />
        </div>
        <EmailCodeForm
          initialEmail={location.state?.email}
          intent={join ? 'create-account' : 'sign-in'}
          onAuthenticated={(session) => finishAccountAccess(session, destination())}
        />
        <Link to="/#plans">← IvyGoo Premium</Link>
      </section>
      <aside>
        <h2>
          {join
            ? t('Two exams.', 'Ikki imtihon.', 'Два экзамена.')
            : t('Keep going.', 'Davom eting.', 'Продолжайте.')}
          <br />
          <u>{t('One study plan.', 'Bitta reja.', 'Один план.')}</u>
        </h2>
        <div key={String(join)}>
          <small>IELTS Academic　 /　 Digital SAT</small>
          <strong>7.5　 /　 1480</strong>
          <figure>
            {[27, 42, 38, 52, 60, 76, 71, 95].map((h) => (
              <i key={h} style={{ height: h + '%' }} />
            ))}
          </figure>
        </div>
        <span>IvyGoo Premium　 ·　 {t('Sample progress', 'Natija namunasi', 'Пример прогресса')}</span>
      </aside>
    </main>
  )
}
