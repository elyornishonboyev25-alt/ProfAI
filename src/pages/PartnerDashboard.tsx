import { Link } from 'react-router-dom'
import { ArrowLeft, BookOpen } from 'lucide-react'
import { AffiliateAccount, useAffiliateAccount } from '@/features/affiliates/AffiliatePanel'
import { useBillingText } from '@/features/billing/copy'
import '@/features/affiliates/program.css'

export default function PartnerDashboard() {
  const account = useAffiliateAccount()
  const text = useBillingText()
  return <main className="partner-workspace">
    <Link to="/account" className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-600"><ArrowLeft size={17} />{text('Account', 'Hisob', 'Аккаунт')}</Link>
    <header className="partner-workspace-header"><div><h1>{text('Partnership', 'Hamkorlik', 'Партнёрство')}</h1><p>{text('Your code, confirmed sales and direct partner bonuses in one place.', 'Shaxsiy kodingiz, tasdiqlangan savdolar va bevosita hamkor bonuslari bir joyda.', 'Ваш код, подтверждённые продажи и бонусы прямых партнёров в одном месте.')}</p></div><Link className="partner-workspace-guide" to="/partners#rules"><BookOpen size={17} />{text('How it works', 'Qanday ishlaydi', 'Как это работает')}</Link></header>
    {!account.data && !account.failed && <p role="status">{text('Loading your partner dashboard…', 'Hamkor kabineti yuklanmoqda…', 'Загрузка кабинета партнёра…')}</p>}
    {account.data && !account.data.partner && <div className="affiliate-panel"><p>{text('Join the partner program with this account to receive your personal code.', 'Shaxsiy kodingizni olish uchun shu hisob bilan hamkorlik dasturiga qo‘shiling.', 'Присоединитесь к программе с этим аккаунтом, чтобы получить свой код.')}</p><Link to="/partners#join" className="program-primary">{text('Become a partner', 'Hamkor bo‘lish', 'Стать партнёром')}</Link></div>}
    <AffiliateAccount account={account} />
  </main>
}
