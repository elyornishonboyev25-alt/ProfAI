import { useEffect, useMemo } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ShieldCheck } from 'lucide-react'
import { useCopy } from '@/i18n/interface'
import { apiClient } from '@/lib/apiClient'
import { useToastStore, type ToastState } from '@/store/toastStore'
import { useMotionPreferences } from '@/hooks/useMotionPreferences'
import { BrandLogo } from '@/components/brand/BrandLogo'
import AuthShowcasePanel from '@/components/auth/AuthShowcasePanelV2'
import GoogleAuthButton from '@/components/auth/GoogleAuthButton'
import EmailCodeForm, { type EmailAuthSession } from '@/components/auth/EmailCodeForm'
import { takeFlashToast } from '@/utils/authFlash'
import { accountReturnPath } from '@/utils/accountAccess'
import { finishAccountAccess } from '@/lib/finishAccountAccess'
import '@/styles/auth-cinema.css'
import '@/styles/gmail-access.css'
import '@/styles/auth-access.css'
import '@/styles/auth-viewport.css'
import '@/styles/mobile-auth.css'
import '@/styles/launch.css'
import { useBillingText } from '@/features/billing/copy'

export default function Login() {
  const text = useBillingText()
  const { c } = useCopy()
  const t = useBillingText()
  const location = useLocation()
  const pushToast = useToastStore((state: ToastState) => state.pushToast)
  const { minimalMotion } = useMotionPreferences()
  useEffect(() => { const flash = takeFlashToast(); if (flash) pushToast(flash) }, [pushToast])
  const redirectPath = useMemo(() => {
    const state = location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null
    return accountReturnPath(state?.from)
  }, [location.state])
  const initialEmail = (location.state as { email?: string } | null)?.email ?? ''
  const finishEmail = (payload: EmailAuthSession) => finishAccountAccess(payload, payload.isNewUser ? '/welcome/setup' : redirectPath)
  const googleSignIn = async (idToken: string) => {
    const payload = await apiClient.post<EmailAuthSession>('/auth/google', { idToken, allowCreate: true }, { auth: false })
    await finishAccountAccess(payload, payload.isNewUser ? '/welcome/setup' : redirectPath, 'google')
  }
  return <div className="auth-cinema-page auth-access-page workspace-page">
    <motion.div id="sign-in" className="auth-cinema-shell" initial={minimalMotion ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .35 }}>
      <AuthShowcasePanel mode="login" />
      <section className="auth-cinema-form-side" aria-label={c('Gmail account access')}>
        <div className="auth-cinema-form-inner">
          <Link to="/" className="auth-cinema-lockup" aria-label="Ivygoo"><div className="brand-lockup"><BrandLogo height={54} /><small>{c('Your next chapter')}</small></div></Link>
          <nav className="auth-cinema-tabs" aria-label={c('Account access')}>
            <Link to="/login" state={location.state} aria-current="page" className="is-active">{t('Log in','Kirish','Войти')}</Link>
            <Link to="/register" state={location.state}>{c('Start')}</Link>
          </nav>
          <div className="auth-cinema-intro"><h1>{t('Log in to your account','Akkauntingizga kiring','Войдите в аккаунт')}</h1><p>{t('Welcome back. Enter your Gmail to continue.','Xush kelibsiz! Davom etish uchun Gmail manzilingizni kiriting.','С возвращением! Введите Gmail, чтобы продолжить.')}</p></div>
          <EmailCodeForm initialEmail={initialEmail} onAuthenticated={finishEmail} />
          <div className="auth-cinema-divider"><span />{c('or continue with')}<span /></div>
          <GoogleAuthButton mode="signin" onCredential={googleSignIn} promptOnMount={false} />
          <p className="auth-cinema-privacy"><ShieldCheck size={15} />{c('Your Gmail password is never requested.')}</p>
          <a className="auth-cinema-privacy" href="https://t.me/nishonboyev7" target="_blank" rel="noopener noreferrer">{t('Login issues? Contact us','Kirishda muammo bormi? Bizga yozing','Проблемы со входом? Напишите нам')}</a>
        </div>
      </section>
    </motion.div>
  </div>
}
