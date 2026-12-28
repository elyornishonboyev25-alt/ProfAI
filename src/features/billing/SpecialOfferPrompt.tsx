import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Gift, ShieldCheck, X } from 'lucide-react'
import { apiClient } from '@/lib/apiClient'
import { useAuthStore } from '@/store/authStore'
import { BILLING_PRODUCTS, membershipPrice } from './catalog'
import { useBillingText } from './copy'
import { money } from './LaunchPlans'
import { useBillingStore } from './store'
import '@/styles/free-tools.css'

type Offer = { eligible: boolean; active: boolean; orderId: string | null }

export default function SpecialOfferPrompt({ enabled }: { enabled: boolean }) {
  const userId = useAuthStore(s => s.user?.id)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const t = useBillingText()
  const dialog = useRef<HTMLDialogElement>(null)
  const [offer, setOffer] = useState<Offer | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dismissed = useRef(new Set<string>())

  useEffect(() => {
    setOffer(null)
    if (!enabled || !userId) return
    let current = true
    const check = () => {
      if (document.hidden) return
      void apiClient.get<Offer>('/billing/special-offer').then(value => {
        if (current && value.eligible && value.orderId && !dismissed.current.has(userId + ':' + value.orderId)) {
          setError('')
          setOffer(value)
        }
      }).catch(() => {})
    }
    check()
    window.addEventListener('billing:payment-canceled', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      current = false
      window.removeEventListener('billing:payment-canceled', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [enabled, userId, pathname])

  useEffect(() => {
    if (offer && enabled && dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [offer, enabled])

  function dismiss() {
    if (busy) return
    if (offer?.orderId) dismissed.current.add(userId + ':' + offer.orderId)
    setOffer(null)
  }

  async function claim() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await apiClient.post('/billing/special-offer/claim', {})
      await useBillingStore.getState().refresh()
      if (!useBillingStore.getState().wallet?.specialOffer?.active) await useBillingStore.getState().refresh()
      setOffer(null)
      navigate('/premium')
    } catch (error) {
      setError(error instanceof Error ? error.message : t('Please try again.', 'Qayta urinib ko‘ring.', 'Попробуйте снова.'))
    } finally {
      setBusy(false)
    }
  }

  if (!offer || !enabled || !userId) return null
  return <dialog ref={dialog} className="special-offer-dialog" aria-labelledby="special-offer-title" onCancel={event => { event.preventDefault(); dismiss() }}>
    <button type="button" className="special-offer-close" aria-label={t('Close', 'Yopish', 'Закрыть')} onClick={dismiss} disabled={busy}><X size={20} /></button>
    <div className="special-offer-hero">
      <div className="special-offer-gift"><Gift size={34} strokeWidth={1.6} /></div>
      <span className="special-offer-eyebrow">{t('Your special offer', 'Siz uchun maxsus taklif', 'Ваше специальное предложение')}</span>
      <h2 id="special-offer-title">20% <span>{t('extra off', 'qo‘shimcha chegirma', 'дополнительная скидка')}</span></h2>
      <p>{t('Pick up where you left off with a better price on Premium.', 'Premium xaridingizni yanada qulay narxda davom ettiring.', 'Продолжите покупку Premium по более выгодной цене.')}</p>
    </div>
    <div className="special-offer-prices">
      {BILLING_PRODUCTS.map(product => <div key={product.code}>
        <span>{product.months} {t(product.months === 1 ? 'month' : 'months', 'oy', 'мес.')}</span>
        <s>{money(product.amountUzs!)} UZS</s>
        <strong>{money(membershipPrice(product, true))}<small> UZS</small></strong>
      </div>)}
    </div>
    <p className="special-offer-note"><ShieldCheck size={18} />{t('Claiming replaces your unpaid QR. Your new prices are saved to your account.', 'Taklifni olsangiz, to‘lanmagan QR bekor qilinadi. Yangi narxlar akkauntingizda saqlanadi.', 'При активации неоплаченный QR отменяется. Новые цены сохраняются в аккаунте.')}</p>
    {error && <p role="alert" className="launch-payment-error">{error}</p>}
    <button type="button" className="launch-primary special-offer-claim" onClick={() => void claim()} disabled={busy}>{busy ? t('Activating…', 'Faollashtirilmoqda…', 'Активация…') : t('Get my special offer', 'Maxsus taklifni olish', 'Получить предложение')}<ArrowRight size={19} /></button>
    <button type="button" className="special-offer-later" disabled={busy} onClick={dismiss}>{t('Maybe later', 'Keyinroq', 'Позже')}</button>
  </dialog>
}
