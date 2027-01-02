import { useEffect, useState } from 'react'
import { Send } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { BrandLogo } from '@/components/brand/BrandLogo'
import LanguageSelector from '@/components/layout/LanguageSelector'
import { apiClient, ApiError } from '@/lib/apiClient'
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
  const t = useBillingText()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <div className="entryTelegram">
      <a
        href="https://t.me/IvyGoo_bot?start=login"
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => setOpen(true)}
      >
        <Send size={19} fill="currentColor" />
        {t('Continue with Telegram', 'Telegram orqali kirish', 'Войти через Telegram')}
      </a>
      {open && (
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            const code = String(new FormData(e.currentTarget).get('code')).trim()
            setBusy(true)
            setError('')
            try {
              const session = await apiClient.post<EmailAuthSession>(
                '/auth/telegram/code',
                { code },
                { auth: false },
              )
              await finishAccountAccess(session, destination(), 'telegram')
            } catch (e) {
              setError(
                e instanceof ApiError && e.status === 401
                  ? t(
                      'Invalid or expired code. Press Start for a new code.',
                      'Kod xato yoki muddati tugagan. Yangi kod uchun Start bosing.',
                      'Код неверный или истёк. Нажмите Start для нового кода.',
                    )
                  : e instanceof Error
                    ? e.message
                    : t('Try again', 'Qayta urining', 'Попробуйте ещё раз'),
              )
            } finally {
              setBusy(false)
            }
          }}
        >
          <label htmlFor="tg-login">
            {t(
              'Press Start in @IvyGoo_bot and paste the code here within 5 minutes.',
              '@IvyGoo_bot ichida Start bosing. Kelgan kodni 5 daqiqa ichida shu yerga kiriting.',
              'Нажмите Start в @IvyGoo_bot и введите код в течение 5 минут.',
            )}
          </label>
          <div>
            <input
              id="tg-login"
              autoComplete="one-time-code"
              name="code"
              required
              pattern="[0-9a-fA-F]{12}"
              maxLength={12}
              placeholder={t('12-character code', '12 belgili kod', 'Код из 12 символов')}
            />
            <button disabled={busy}>{busy ? '…' : t('Verify', 'Tasdiqlash', 'Войти')}</button>
          </div>
          {error && <small role="alert">{error}</small>}
        </form>
      )}
    </div>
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
        <img
          key={String(join)}
          src={join ? '/showcase/vocabulary.webp' : '/showcase/sat-mocks.webp'}
          alt={join ? 'IvyGoo Vocabulary' : 'IvyGoo Digital SAT'}
        />
        <span>IvyGoo Premium　 ·　 IELTS + Digital SAT</span>
      </aside>
    </main>
  )
}
