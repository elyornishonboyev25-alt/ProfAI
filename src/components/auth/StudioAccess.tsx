import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { BrandLogo } from '@/components/brand/BrandLogo'
import LanguageSelector from '@/components/layout/LanguageSelector'
import { useBillingText } from '@/features/billing/copy'
import '@/styles/studio-access.css'

type Props = {
  children: ReactNode
  mode: 'login' | 'start' | 'bonus'
  onBack?: () => void
  step?: number
  total?: number
}

export default function StudioAccess({ children, mode, onBack, step, total }: Props) {
  const t = useBillingText()
  const captions = {
    login: t('Welcome back.', 'Yana xush kelibsiz.', 'С возвращением.'),
    start: t('Your study plan.', 'Tayyorgarlik rejangiz.', 'Ваш учебный план.'),
    bonus: t('A welcome gift.', 'Siz uchun sovg‘a.', 'Приветственный подарок.'),
  }
  return <div className={'studio-access launch-flow access-' + mode}>
    <header className="access-header">
      <Link to="/" aria-label="IvyGoo"><BrandLogo height={38}/></Link><LanguageSelector/>
    </header>
    <main className="access-layout">
      <aside className="access-art" aria-hidden="true">
        <img src="/assets/landing/studio-welcome-bird.webp" width="1000" height="1000" alt="" />
        <div><small>IELTS · Digital SAT</small><em>{captions[mode]}</em></div>
      </aside>
      <section className="access-panel">
        {onBack && step && total ? <div className="access-steps">
          <button type="button" onClick={onBack} aria-label={t('Previous step','Oldingi qadam','Предыдущий шаг')}><ArrowLeft size={18}/></button>
          <progress aria-label={t('Setup progress','Reja tuzish bosqichi','Прогресс настройки')} value={step} max={total}/>
          <span>{step} / {total}</span>
        </div> : null}
        {children}
      </section>
    </main>
  </div>
}
