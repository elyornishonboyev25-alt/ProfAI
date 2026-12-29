import { useEffect, useMemo } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { useCopy } from '@/i18n/interface'
import { apiClient } from '@/lib/apiClient'
import { useToastStore, type ToastState } from '@/store/toastStore'
import GoogleAuthButton from '@/components/auth/GoogleAuthButton'
import EmailCodeForm, { type EmailAuthSession } from '@/components/auth/EmailCodeForm'
import { takeFlashToast } from '@/utils/authFlash'
import { accountReturnPath } from '@/utils/accountAccess'
import { finishAccountAccess } from '@/lib/finishAccountAccess'
import '@/styles/gmail-access.css'
import '@/styles/launch.css'
import { useBillingText } from '@/features/billing/copy'

import StudioAccess from '@/components/auth/StudioAccess'

export default function Login() {
  const { c } = useCopy()
  const t = useBillingText()
  const location = useLocation()
  const pushToast = useToastStore((state: ToastState) => state.pushToast)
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
  return <StudioAccess mode="login">
          <nav className="access-tabs" aria-label={c('Account access')}>
            <Link to="/login" state={location.state} aria-current="page" className="is-active">{t('Log in','Kirish','Войти')}</Link>
            <Link to="/register" state={location.state}>{c('Start')}</Link>
          </nav>
          <div className="access-intro"><h1>{t('Log in to your account','Akkauntingizga kiring','Войдите в аккаунт')}</h1><p>{t('Welcome back. Enter your Gmail to continue.','Xush kelibsiz! Davom etish uchun Gmail manzilingizni kiriting.','С возвращением! Введите Gmail, чтобы продолжить.')}</p></div>
          <EmailCodeForm initialEmail={initialEmail} onAuthenticated={finishEmail} />
          <div className="launch-auth-divider"><span />{c('or continue with')}<span /></div>
          <GoogleAuthButton mode="signin" onCredential={googleSignIn} promptOnMount={false} />
          <p className="access-note"><ShieldCheck size={15} />{c('Your Gmail password is never requested.')}</p>
          <a className="access-note" href="https://t.me/nishonboyev7" target="_blank" rel="noopener noreferrer">{t('Login issues? Contact us','Kirishda muammo bormi? Bizga yozing','Проблемы со входом? Напишите нам')}</a>
  </StudioAccess>
}
