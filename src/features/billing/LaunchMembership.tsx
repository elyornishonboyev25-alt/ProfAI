import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CheckCircle2, CreditCard, ShieldCheck, Sparkles } from 'lucide-react'
import { BrandLogo } from '@/components/brand/BrandLogo'
import { apiClient } from '@/lib/apiClient'
import { useAuthStore } from '@/store/authStore'
import { useBillingStore, type BillingOrder } from './store'
import { BILLING_PRODUCTS, membershipPrice, remainingOfferSeconds, extendBillingExpiry, type BillingProduct } from './catalog'
import { useBillingText } from './copy'
import LaunchPlans, { money } from './LaunchPlans'
import ClickPayment from './ClickPayment'
import '@/styles/launch.css'
import '@/styles/studio-membership.css'

export { remainingOfferSeconds } from './catalog'
const pendingStatuses = ['PENDING', 'PROCESSING', 'SUBMITTED']
export default function LaunchMembership() {
  const t = useBillingText(),
    navigate = useNavigate(),
    [params] = useSearchParams(),
    user = useAuthStore((s) => s.user)
  const { wallet, refresh, userId } = useBillingStore()
  const [selected, setSelected] = useState<BillingProduct | undefined>(
    () => BILLING_PRODUCTS.find((p) => p.code === params.get('plan')) ?? BILLING_PRODUCTS[1]
  )
  const [claim, setClaim] = useState<string | null>(null),
    [now, setNow] = useState(Date.now()),
    [offset, setOffset] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const [pricedUser, setPricedUser] = useState<string | null>(null)
  const [providerReady, setProviderReady] = useState(false)
  const [createdOrder, setCreatedOrder] = useState<{userId:string;order:BillingOrder}|null>(null)
  const checkoutPanel = useRef<HTMLDivElement>(null)
  const choose = (product: BillingProduct) => {
    setSelected(product)
    requestAnimationFrame(() =>
      checkoutPanel.current?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'center',
      })
    )
  }
  const account = userId === user?.id ? wallet : null
  const lifetime = account?.access?.kind === 'UNLIMITED'
  const knownCreated = account?.orders.find(o=>o.id===createdOrder?.order.id)
  const current = account?.orders.find((o) => pendingStatuses.includes(o.status)) ?? (!knownCreated && createdOrder?.userId===user?.id ? createdOrder?.order : undefined)
  const returned = account?.orders.find((o) => o.id === params.get('order'))
  const remaining = claim ? remainingOfferSeconds(claim, now + offset) : 0
  useEffect(() => {
    let alive = true
    setClaim(null)
    setPricedUser(null)
    void apiClient
      .get<{ providers: { code: string; enabled: boolean }[] }>('/billing/plans', { auth: false })
      .then((data) => {
        if (alive) setProviderReady(Boolean(data.providers.find((p) => p.code === 'CLICK')?.enabled))
      })
      .catch((e) => {
        if (alive) setError(e.message)
      })
    if (user) {
      void refresh()
      void apiClient
        .get<{ bonusClaimedAt: string | null; serverNow: string }>('/billing/welcome')
        .then((data) => {
          if (alive) {
            setClaim(data.bonusClaimedAt)
            setPricedUser(user.id)
            const receivedAt = Date.now()
            setNow(receivedAt)
            setOffset(Date.parse(data.serverNow) - receivedAt)
          }
        })
        .catch((e) => { if (alive) setError(e.message) })
    }
    return () => {
      alive = false
    }
  }, [user?.id, refresh])
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    if (!current) return
    const id = window.setInterval(() => {
      if (!document.hidden) void refresh()
    }, 5000)
    return () => clearInterval(id)
  }, [current?.id, refresh])
  async function checkout() {
    if (!selected || busy) return
    if (!user) {
      navigate('/register', { state: { from: { pathname: '/premium', search: `?plan=${selected.code}` } } })
      return
    }
    setBusy(true)
    setError('')
    try {
      const quote = await apiClient.get<{ token: string; amountUzs: number }>(
        `/billing/quote?product=${selected.code}&currency=UZS`
      )
      if (quote.amountUzs !== membershipPrice(selected, remaining > 0)) {
        throw new Error(t('Your price has changed. Review the total before continuing.', 'Narx yangilandi. Davom etishdan oldin summani tekshiring.', 'Цена изменилась. Проверьте сумму перед оплатой.'))
      }
      const order = await apiClient.post<{ id: string; url: string }>('/billing/checkout', {
        product: selected.code,
        currency: 'UZS',
        provider: 'CLICK',
        quote: quote.token,
      })
      setCreatedOrder({userId:user.id,order:{id:order.id,plan:selected.code,currency:'UZS',amountMinor:(quote.amountUzs ?? membershipPrice(selected, remaining > 0))*100,status:'PENDING',method:'CLICK',checkoutUrl:order.url,createdAt:new Date().toISOString()}})
      await refresh()
      requestAnimationFrame(()=>document.querySelector('.billing-click-payment')?.scrollIntoView({block:'center',behavior:'smooth'}))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create payment.')
    } finally {
      setBusy(false)
    }
  }
  async function cancel() {
    if (!current) return
    setBusy(true)
    try {
      await apiClient.delete(`/billing/requests/${current.id}`)
      setCreatedOrder(null)
      await refresh()
      window.dispatchEvent(new Event("billing:payment-canceled"))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not cancel the order.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="launch-membership launch-page">
      <header className="launch-membership-header">
        <Link to={user ? '/dashboard' : '/'}>
          <ArrowLeft size={17} /> {t('Back', 'Orqaga', 'Назад')}
        </Link>
        <BrandLogo height={42} />
        <Link to={user ? '/welcome/free' : '/register'}>
          {t('Continue free', 'Bepul davom etish', 'Продолжить бесплатно')}
        </Link>
      </header>
      <main className="launch-section launch-membership-content">
        {remaining > 0 && (
          <div className="launch-offer">
            <Sparkles size={24} />
            <div>
              <strong>
                {t('Your 50% welcome offer', '50% xush kelibsiz taklifi', 'Ваш приветственный бонус 50%')}
              </strong>
              <small>
                {t(
                  'Discount expires in',
                  'Chegirma tugashigacha',
                  'До окончания скидки'
                )}
              </small>
            </div>
            <strong className="launch-countdown">
              {String(Math.floor(remaining / 60)).padStart(2, '0')}:{String(remaining % 60).padStart(2, '0')}
            </strong>
          </div>
        )}
        {claim && remaining === 0 && <p className="launch-device-note" role="status">{t(
          'Your welcome offer has ended. Standard prices apply to new orders.',
          'Bonus muddati tugadi. Yangi buyurtmalarga asosiy narx amal qiladi.',
          'Срок скидки истёк. Для новых заказов действуют обычные цены.'
        )}</p>}
        <div className="launch-section-head">
          <h2>
            {t('Choose the best plan for you', 'O‘zingizga mos tarifni tanlang', 'Выберите подходящий тариф')}
          </h2>
          <p>
            {t(
              'All tests, all study tools and two hours of Live AI every day.',
              'Barcha testlar, vositalar va har kuni 2 soat Live AI.',
              'Все тесты, инструменты и два часа Live AI каждый день.'
            )}
          </p>
        </div>
        {account?.access?.active && (
          <div className="launch-bonus-notice">
            <CheckCircle2 size={20} />{' '}
            {account.access.expiresAt
              ? `${t('Premium active until', 'Premium amal qiladi', 'Premium действует до')} ${new Date(account.access.expiresAt).toLocaleDateString()}`
              : t(
                  'Your lifetime Premium is active.',
                  'Umrbod Premium faol.',
                  'Ваш бессрочный Premium активен.'
                )}
          </div>
        )}
        {returned?.status === 'APPROVED' && (
          <div className="launch-bonus-notice" role="status">
            <CheckCircle2 />
            Payment confirmed. Premium is active.
          </div>
        )}
        <LaunchPlans welcomeOffer={remaining > 0} selected={selected?.code} onChoose={choose} disabled={busy || Boolean(current) || lifetime} />
        {current?.method === 'CLICK' ? (
          <ClickPayment order={current} busy={busy} onRefresh={refresh} onCancel={() => void cancel()} />
        ) : current ? (
          <div className="launch-checkout">
            <strong>Existing payment in progress</strong>
            <button className="launch-secondary" onClick={() => void cancel()} disabled={busy}>
              Cancel order
            </button>
          </div>
        ) : (
          selected && !lifetime && (
            <div ref={checkoutPanel} className="launch-checkout">
              <div>
                <CreditCard size={24} />
                <div>
                  <strong>
                    {t('Secure payment with CLICK', 'CLICK orqali xavfsiz to‘lov', 'Безопасная оплата CLICK')}
                  </strong>
                  <p>
                    {selected.months} {t('months of Premium', 'oy Premium', 'мес. Premium')} ·{' '}
                    {money(membershipPrice(selected, remaining > 0))} UZS
                  </p>
                  <p className="plan-expiry">{t('If paid today, access through', 'Bugun to‘lasangiz, kirish muddati', 'При оплате сегодня доступ до')} {extendBillingExpiry(
                    selected.months, account?.access?.expiresAt ? new Date(account.access.expiresAt) : null,
                    new Date(now + offset)
                  ).toLocaleDateString(t('en-GB','uz-UZ','ru-RU'), { year:'numeric', month:'short', day:'numeric' })}</p>
                </div>
              </div>
              <button
                className="launch-primary"
                disabled={busy || (!!user && (!providerReady || pricedUser !== user.id))}
                onClick={() => void checkout()}
              >
                {busy
                  ? t('Opening checkout…', 'To‘lov ochilmoqda…', 'Открываем оплату…')
                  : t('Get my plan', 'Tarifni olish', 'Получить тариф')}
                <ArrowRight size={18} />
              </button>
            </div>
          )
        )}
        {error && (
          <p className="launch-payment-error" role="alert">
            {error}
          </p>
        )}
        {user && !providerReady && !current && !lifetime && (
          <p role="status" className="launch-payment-error">
            {t(
              'Click is temporarily unavailable. Please try again later.',
              'Click vaqtincha mavjud emas. Keyinroq qayta urinib ko‘ring.',
              'CLICK временно недоступен. Попробуйте позднее.'
            )}
          </p>
        )}
        <div className="launch-device-note">
          <ShieldCheck size={17} />
          {t(
            'Access activates after confirmed payment. Your saved results stay with your account.',
            'Tasdiqlangan to‘lovdan keyin Premium ochiladi. Natijalaringiz saqlanadi.',
            'Доступ откроется после подтверждения платежа. Результаты сохраняются.'
          )}
        </div>
      </main>
    </div>
  )
}
