import { Link } from 'react-router-dom'
import { ArrowRight, TicketPercent } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import { PARTNER_MIN_BUYERS } from './program'
import { useAffiliateAccount } from './useAffiliateAccount'
import './dashboard-card.css'

const money = (minor: number, currency: string) => new Intl.NumberFormat(currency === 'UZS' ? 'uz-UZ' : 'en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(minor / 100)

export default function PartnerDashboardCard() {
  const text = useBillingText()
  const account = useAffiliateAccount()
  const partner = account.data?.partner
  if (account.failed) return <div className="dashboard-partner-retry" role="status">
    <span>{text('Partner information could not load.', 'Hamkorlik ma’lumotlari yuklanmadi.', 'Не удалось загрузить данные партнёра.')}</span>
    <button type="button" onClick={account.refresh}>{text('Retry', 'Qayta urinish', 'Повторить')}</button>
  </div>
  if (!partner) return null
  const qualified = account.data?.eligibility?.qualifiedBuyers ?? 0
  const required = account.data?.eligibility?.requiredBuyers ?? PARTNER_MIN_BUYERS
  return <section className="dashboard-partner-card" aria-labelledby="dashboard-partner-title">
    <div className="dashboard-partner-identity">
      <span className="dashboard-partner-icon"><TicketPercent size={22} aria-hidden="true" /></span>
      <div><h2 id="dashboard-partner-title">{text('Your partner dashboard', 'Hamkor kabinetingiz', 'Ваш кабинет партнёра')}</h2>
        <p>{text('Your promo code', 'Shaxsiy promokodingiz', 'Ваш промокод')}: <code>{partner.code}</code></p>
        {!partner.active && <p className="dashboard-partner-paused">{text('Code paused · your dashboard is still available', 'Kod to‘xtatilgan · kabinet ochiq', 'Код приостановлен · кабинет доступен')}</p>}
      </div>
    </div>
    <div className="dashboard-partner-balance"><span>{text('Your balance', 'Balansingiz', 'Ваш баланс')}</span>
      <div>{['UZS', 'USD'].map(currency => <strong key={currency}>{money(account.data?.summary?.find(row => row.currency === currency)?.pending ?? 0, currency)}</strong>)}</div>
    </div>
    <div className="dashboard-partner-buyers"><span>{text('Confirmed buyers', 'Tasdiqlangan xaridorlar', 'Подтверждённые покупатели')}</span>
      <strong>{qualified} <small>/ {required}</small></strong>
      <progress value={Math.min(qualified, required)} max={required} aria-label={text('Withdrawal qualification', 'Pul yechish sharti', 'Условие вывода')} />
    </div>
    <Link className="dashboard-partner-open" to="/partner">{text('Open partner dashboard', 'Hamkor kabinetini ochish', 'Открыть кабинет партнёра')}<ArrowRight size={17} aria-hidden="true" /></Link>
  </section>
}
