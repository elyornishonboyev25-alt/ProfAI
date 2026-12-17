import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { AffiliateAccount, useAffiliateAccount } from '@/features/affiliates/AffiliatePanel'
import { useBillingText } from '@/features/billing/copy'

export default function PartnerDashboard() {
  const account = useAffiliateAccount()
  const text = useBillingText()
  return <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
    <Link to="/account" className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-600"><ArrowLeft size={17} />{text('Account', 'Hisob', 'Аккаунт')}</Link>
    <h1 className="mb-6 text-3xl font-bold tracking-tight text-slate-950">{text('Partnership', 'Hamkorlik', 'Партнёрство')}</h1>
    {!account.data && !account.failed && <p role="status">{text('Loading your partner dashboard…', 'Hamkor kabineti yuklanmoqda…', 'Загрузка кабинета партнёра…')}</p>}
    {account.data && !account.data.partner && <p className="rounded-2xl border border-slate-200 bg-white p-6">{text('This account has no partner invitation. Sign in with the Gmail invited by the site owner.', 'Bu hisob hamkor sifatida qo‘shilmagan. Sayt egasi qo‘shgan Gmail manzili bilan kiring.', 'Этот аккаунт не приглашён как партнёр. Войдите с Gmail, который добавил владелец сайта.')}</p>}
    <AffiliateAccount account={account} />
  </main>
}
