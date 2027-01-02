import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, LockKeyhole, Send } from 'lucide-react'
import CrystalHeader from '@/components/dashboard/crystal/CrystalHeader'
import { apiClient } from '@/lib/apiClient'
import { useAuthStore } from '@/store/authStore'
import { useBillingStore, type BillingOrder } from './store'
import {
  BILLING_PRODUCTS,
  membershipPrice,
  GROUP_LIFETIME_UZS,
  GROUP_LIST_UZS,
  GROUP_MIN_SIZE,
  extendBillingExpiry,
  type BillingProduct,
} from './catalog'
import { useBillingText } from './copy'
import { GROUP_BOT_URL, money } from './LaunchPlans'
import ClickPayment from './ClickPayment'
import plane from './plane.webp'
import rocket from './rocket.webp'
import cup from './cup.webp'
import caps from './caps.webp'
import crown from './crown.webp'
import './premium.css'

export { remainingOfferSeconds } from './catalog'
const pendingStatuses = ['PENDING', 'PROCESSING', 'SUBMITTED']
export default function LaunchMembership() {
  const t = useBillingText(),
    navigate = useNavigate(),
    [params, setParams] = useSearchParams(),
    user = useAuthStore((s) => s.user)
  const { wallet, refresh, userId, error: walletError } = useBillingStore()
  const selected = BILLING_PRODUCTS.find((p) => p.code === params.get('plan')) ?? BILLING_PRODUCTS[1]
  const [retry, setRetry] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [providerReady, setProviderReady] = useState<boolean | null>(null)
  const [createdOrder, setCreatedOrder] = useState<{ userId: string; order: BillingOrder } | null>(null)
  const checkoutPanel = useRef<HTMLDivElement>(null)
  const choose = (product: BillingProduct) => {
    const next = new URLSearchParams(params)
    next.set('plan', product.code)
    setParams(next, { replace: true })
    requestAnimationFrame(() =>
      checkoutPanel.current?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'center',
      }),
    )
  }
  const account = userId === user?.id ? wallet : null
  const lifetime = account?.access?.active && account.access.kind === 'UNLIMITED'
  const knownCreated = account?.orders.find((o) => o.id === createdOrder?.order.id)
  const current =
    account?.orders.find((o) => pendingStatuses.includes(o.status)) ??
    (!knownCreated && createdOrder?.userId === user?.id ? createdOrder?.order : undefined)
  const returned = account?.orders.find((o) => o.id === params.get('order'))
  useEffect(() => {
    let alive = true
    setError('')
    setProviderReady(null)
    if (user?.id) void refresh()
    void apiClient
      .get<{ providers: { code: string; enabled: boolean }[] }>('/billing/plans', { auth: false })
      .then((data) => {
        if (alive) setProviderReady(data.providers.some((p) => p.code === 'CLICK' && p.enabled))
      })
      .catch(() => {
        if (alive) setProviderReady(false)
      })
    return () => {
      alive = false
    }
  }, [user?.id, refresh, retry])
  useEffect(() => {
    if (!current) return
    const id = window.setInterval(() => {
      if (!document.hidden) void refresh()
    }, 5000)
    return () => clearInterval(id)
  }, [current?.id, refresh])
  async function checkout() {
    if (!selected || busy || current || lifetime || (user && (!providerReady || !account || walletError)))
      return
    if (!user) {
      navigate('/register?plan=' + selected.code)
      return
    }
    setBusy(true)
    setError('')
    try {
      const quote = await apiClient.get<{ token: string; amountUzs: number }>(
        `/billing/quote?product=${selected.code}&currency=UZS`,
      )
      if (quote.amountUzs !== membershipPrice(selected, true)) {
        throw new Error(
          t(
            'Your price has changed. Review the total before continuing.',
            'Narx yangilandi. Davom etishdan oldin summani tekshiring.',
            'Цена изменилась. Проверьте сумму перед оплатой.',
          ),
        )
      }
      const order = await apiClient.post<{ id: string; url: string }>('/billing/checkout', {
        product: selected.code,
        currency: 'UZS',
        provider: 'CLICK',
        quote: quote.token,
      })
      setCreatedOrder({
        userId: user.id,
        order: {
          id: order.id,
          plan: selected.code,
          currency: 'UZS',
          amountMinor: quote.amountUzs * 100,
          status: 'PENDING',
          method: 'CLICK',
          checkoutUrl: order.url,
          createdAt: new Date().toISOString(),
        },
      })
      await refresh()
      requestAnimationFrame(() =>
        document
          .querySelector('.billing-click-payment')
          ?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
      )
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
      window.dispatchEvent(new Event('billing:payment-canceled'))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not cancel the order.')
    } finally {
      setBusy(false)
    }
  }
  const duration = (months: number) => months + ' ' + t(months === 1 ? 'month' : 'months', 'oy', 'мес.')
  const date = (d: Date) =>
    d.toLocaleDateString(t('en-GB', 'uz-UZ', 'ru-RU'), { year: 'numeric', month: 'short', day: 'numeric' })
  const prices = (list: number, price: number) => (
    <>
      <div className="pm-sale">
        <s>{money(list)} UZS</s>
        <span>{t('50% OFF', '50% chegirma', '−50%')}</span>
      </div>
      <strong>{money(price)} UZS</strong>
    </>
  )
  const retryButton = (
    <button className="pm-retry" onClick={() => setRetry((x) => x + 1)}>
      {t('Try again', 'Qayta urinish', 'Повторить')}
    </button>
  )
  return (
    <div className="pm-screen">
      <div className="ivyCrystal study-top">
        <CrystalHeader exploring />
      </div>
      <main className="pm-body">
        <div className="pm-nav">
          <Link to={account?.access?.active ? '/explore' : '/#plans'}>
            <ArrowLeft />
            {account?.access?.active
              ? t('Back to Explore', 'Bo‘limlarga qaytish', 'К разделам')
              : t('Home', 'Asosiy', 'Главная')}
          </Link>
        </div>
        <h1>
          IvyGoo Premium <img src={crown} alt="" />
        </h1>
        <div className="pm-benefits">
          {[
            t('Unlimited IELTS & SAT tests', 'Cheksiz IELTS va SAT testlari', 'Все тесты IELTS и SAT'),
            t('Writing & Speaking feedback', 'Writing va Speaking tahlili', 'Разбор Writing и Speaking'),
            t('Live AI · 2 hours/day', 'Live AI · kuniga 2 soat', 'Live AI · 2 часа в день'),
          ].map((b) => (
            <span key={b}>
              <Check />
              {b}
            </span>
          ))}
        </div>
        {returned?.status === 'APPROVED' && (
          <p role="status">{t('Payment confirmed.', 'To‘lov tasdiqlandi.', 'Оплата подтверждена.')}</p>
        )}
        {account?.access?.active && (
          <p role="status">
            {account.access.expiresAt
              ? (account.access.kind === 'TRIAL'
                  ? t('Trial until', 'Sinov muddati', 'Пробный доступ до')
                  : t('Premium active until', 'Premium muddati', 'Premium действует до')) +
                ' ' +
                date(new Date(account.access.expiresAt))
              : t(
                  'Your lifetime Premium is active.',
                  'Umrbod Premium faol.',
                  'Ваш бессрочный Premium активен.',
                )}
          </p>
        )}
        {account?.access?.active && (
          <Link className="launch-primary" to="/dashboard?view=plan">
            {t('Open Study Plan', 'Study Plan’ni ochish', 'Открыть план')} <ArrowRight size={17} />
          </Link>
        )}
        {!lifetime && !current && (
          <>
            <div className="pm-plans">
              {BILLING_PRODUCTS.map((p, i) => {
                const active = selected?.code === p.code
                return (
                  <button
                    key={p.code}
                    type="button"
                    aria-pressed={active}
                    disabled={busy}
                    onClick={() => choose(p)}
                  >
                    {p.months === 3 && (
                      <span className="pm-ribbon">{t('Recommended', 'Tavsiya etiladi', 'Рекомендуем')}</span>
                    )}
                    <img alt="" src={[plane, rocket, cup][i]} />
                    <b>{duration(p.months)}</b>
                    {prices(p.listAmountUzs!, membershipPrice(p, true))}
                    <span className="pm-action">
                      {active ? (
                        <>
                          <Check />
                          {t('Selected', 'Tanlangan', 'Выбрано')}
                        </>
                      ) : (
                        t('Select', 'Tanlash', 'Выбрать')
                      )}
                    </span>
                  </button>
                )
              })}
              <a href={GROUP_BOT_URL} target="_blank" rel="noopener noreferrer">
                <img src={caps} alt="" />
                <b>{t('Group lifetime', 'Umrbod guruh', 'Группа навсегда')}</b>
                {prices(GROUP_LIST_UZS, GROUP_LIFETIME_UZS)}
                <small>
                  {t('Per person', 'Kishi boshiga', 'За человека')} · {GROUP_MIN_SIZE}+{' '}
                  {t('learners', 'o‘quvchi', 'участников')}
                </small>
                <span className="pm-action">
                  <Send />
                  Telegram
                </span>
              </a>
            </div>
            {selected && (
              <div ref={checkoutPanel} className="pm-pay">
                <span>
                  <LockKeyhole />
                  {t('Secure payment with CLICK', 'CLICK orqali xavfsiz to‘lov', 'Безопасная оплата CLICK')}
                </span>
                <div aria-live="polite">
                  {duration(selected.months)} · {money(membershipPrice(selected, true))} UZS
                  <small>
                    {t(
                      'If paid today, access through',
                      'Bugun to‘lasangiz, kirish muddati',
                      'При оплате сегодня доступ до',
                    )}{' '}
                    {date(
                      extendBillingExpiry(
                        selected.months,
                        account?.access?.expiresAt ? new Date(account.access.expiresAt) : null,
                        new Date(),
                      ),
                    )}
                  </small>
                </div>
                <button
                  className="pm-action"
                  disabled={busy || Boolean(user && (!providerReady || !account || walletError))}
                  onClick={() => void checkout()}
                >
                  {busy
                    ? t('Opening checkout…', 'To‘lov ochilmoqda…', 'Открываем оплату…')
                    : t('Get my plan', 'Tarifni olish', 'Получить тариф')}
                  <ArrowRight />
                </button>
              </div>
            )}
            {user && providerReady === false && (
              <p role="status">
                {t(
                  'CLICK is temporarily unavailable.',
                  'CLICK vaqtincha ishlamayapti.',
                  'CLICK временно недоступен.',
                )}{' '}
                {retryButton}
              </p>
            )}
          </>
        )}
        {current?.method === 'CLICK' ? (
          <ClickPayment order={current} busy={busy} onRefresh={refresh} onCancel={() => void cancel()} />
        ) : (
          current && (
            <p>
              {t('Existing payment in progress', 'To‘lov jarayonda', 'Оплата в процессе')}{' '}
              <button disabled={busy} onClick={() => void cancel()}>
                {t('Cancel order', 'Bekor qilish', 'Отменить заказ')}
              </button>
            </p>
          )
        )}
        {user && walletError && (
          <p role="alert">
            {walletError} {retryButton}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
      </main>
    </div>
  )
}
