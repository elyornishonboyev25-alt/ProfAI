import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, CreditCard, Loader2, ShieldCheck, TicketPercent, X } from 'lucide-react'
import { ApiError, apiClient } from '@/lib/apiClient'
import { useAuthStore } from '@/store/authStore'
import PricingCards, { formatBillingMoney } from './PricingCards'
import PlanDuration from './PlanDuration'
import PromoCode from './PromoCode'
import ClickPayment from './ClickPayment'
import PlanComparison from './PlanComparison'
import { useWheelDiscount } from './useWheelDiscount'
import { discountedAmount } from './catalog'
import { BILLING_PRODUCTS, type BillingProduct } from './catalog'
import { useBillingStore } from './store'
import { useBillingText } from './copy'
import { orderStatusLabel, productLabel } from './labels'
import { useAccountAccess } from './useAccountAccess'
import { normalizePromoInput, promoFailure, promoMessage, resolvePromoInput, type PromoFailure, type PromoNotice } from './checkoutPromo'
import './billing.css'
import './membership.css'

type Provider = { code: 'CLICK' | 'PAYME' | 'STRIPE'; currency: 'UZS' | 'USD'; enabled: boolean }
type Catalog = { products: BillingProduct[]; providers: Provider[] }
type Quote = { partnerPromo?: boolean; product: string; currency: 'USD' | 'UZS'; promoCode: string; amountUsd: number; amountUzs: number; subtotalUsd: number; subtotalUzs: number; promoDiscountUsd: number; promoDiscountUzs: number; rate: number; date: string; expiresAt: number; token: string }

export default function Membership() {
  const text = useBillingText()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const user = useAuthStore(s => s.user)
  const { wallet: storedWallet, userId: walletUserId, refresh, error: walletError } = useBillingStore()
  const wallet = user?.id === walletUserId ? storedWallet : null
  const access = useAccountAccess()
  const wheel = useWheelDiscount()
  const wheelPercent = wheel.discount?.percent ?? 0
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [catalogError, setCatalogError] = useState('')
  const [months, setMonths] = useState(1)
  const [selected, setSelected] = useState<BillingProduct | null>(null)
  const [provider, setProvider] = useState<Provider['code']>('PAYME')
  const [quote, setQuote] = useState<Quote | null>(null)
  const [quoteError, setQuoteError] = useState(false)
  const [quoteVersion, setQuoteVersion] = useState(0)
  const [promoInput, setPromoInput] = useState(normalizePromoInput(params.get('promo') ?? ''))
  const [appliedPromo, setAppliedPromo] = useState('')
  const [appliedPartner, setAppliedPartner] = useState(false)
  const [promoError, setPromoError] = useState<PromoFailure | null>(null)
  const [promoNotice, setPromoNotice] = useState<PromoNotice | null>(null)
  const [promoResolving, setPromoResolving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const checkoutRef = useRef<HTMLElement>(null)
  const paymentRequestRef = useRef(false)
  const promoInteraction = useRef(0)
  const restoreReferral = useRef(true)
  const currency = provider === 'STRIPE' ? 'USD' : 'UZS'
  const products = catalog?.products ?? BILLING_PRODUCTS
  const providers = catalog?.providers ?? []
  const providerReady = providers.some(p => p.code === provider && p.enabled)
  const needsQuote = currency === 'UZS' || !!appliedPromo
  const quoteMatches = quote !== null && quote.product === selected?.code && quote.currency === currency && quote.promoCode === appliedPromo && quote.expiresAt > Date.now()
  const activePromoError = promoError ?? (promoNotice && promoNotice.reason !== 'RESTORED' ? promoNotice.reason : null)
  const quoteReady = !promoResolving && !activePromoError && (!needsQuote || quoteMatches)
  const finalUsd = quoteMatches ? quote.amountUsd : selected ? discountedAmount(selected.amountUsd, wheelPercent) : 0
  const free = quoteReady && finalUsd === 0 && (currency === 'USD' || quote?.amountUzs === 0)
  const openOrder = wallet?.orders.find(order => ['PENDING', 'SUBMITTED', 'PROCESSING'].includes(order.status))
  const returnedOrder = wallet?.orders.find(order => order.id === params.get('order'))
  const watchedOrder = openOrder?.method === 'CLICK' ? openOrder : returnedOrder
  const watchedOrderId = watchedOrder?.id ?? params.get('order')
  const watchedOrderStatus = watchedOrder?.status
  const watchClickPayment = watchedOrder?.method === 'CLICK'
  const partnerPromo = appliedPartner || (quoteMatches && quote?.partnerPromo === true)
  const partnerPricing = !!appliedPromo && partnerPromo && !activePromoError && !promoResolving
  const cardDiscountPercent = partnerPricing ? 20 : wheelPercent
  const promoParam = params.get('promo') ?? ''
  const affiliateAccountId = user?.id
  const promoAccount = useRef(affiliateAccountId)
  useEffect(() => {
    if (promoAccount.current === affiliateAccountId) return
    promoAccount.current = affiliateAccountId
    promoInteraction.current++; restoreReferral.current = true
    setPromoNotice(null); setAppliedPromo(''); setAppliedPartner(false); setPromoError(null); setQuote(null)
    setPromoInput(normalizePromoInput(promoParam))
  }, [affiliateAccountId, promoParam])
  const requestedProduct = params.get('product') ?? ''
  useEffect(() => {
    if (!affiliateAccountId || !catalog || !requestedProduct) return
    const product = catalog.products.find(item => item.code === requestedProduct)
    if (!product) return
    setSelected(product); setMonths(product.months)
    setProvider(catalog.providers.find(item => item.enabled && item.currency === 'UZS')?.code ?? catalog.providers.find(item => item.enabled)?.code ?? 'PAYME')
  }, [affiliateAccountId, catalog, requestedProduct])

  // Save invitations before purchase and restore their discount after reload.
  useEffect(() => {
    if (!affiliateAccountId) return
    let alive = true
    const initialInteraction = promoInteraction.current
    const current = () => alive && useAuthStore.getState().user?.id === affiliateAccountId && promoInteraction.current === initialInteraction
    const raw = normalizePromoInput(promoParam)
    if (raw) {
      setPromoNotice(null); setPromoInput(raw); setAppliedPromo(''); setAppliedPartner(false); setQuote(null); setPromoResolving(true)
      void resolvePromoInput(raw).then(result => {
        if (current()) {
          setPromoInput(result.code); setAppliedPromo(result.code); setAppliedPartner(result.partner); setQuoteVersion(value => value + 1)
          setPromoNotice(result.restored ? { reason: 'RESTORED', code: result.code } : null)
        }
      }).catch(error => { if (current()) setPromoNotice({ reason: promoFailure(error), attemptedCode: raw }) })
        .finally(() => { if (alive) setPromoResolving(false) })
    } else if (restoreReferral.current) {
      setPromoResolving(true)
      void apiClient.get<{ code: string | null }>('/billing/affiliates/referral').then(result => {
        if (current() && result.code) { setPromoInput(result.code); setAppliedPromo(result.code); setAppliedPartner(true) }
      }).catch(() => undefined).finally(() => { if (alive) setPromoResolving(false) })
    }
    return () => { alive = false }
  }, [affiliateAccountId, promoParam])

  async function loadCatalog() {
    setCatalogError('')
    try { setCatalog(await apiClient.get<Catalog>('/billing/plans', { auth: false })) }
    catch (error) { setCatalogError(error instanceof Error ? error.message : 'Could not load plans.') }
  }
  useEffect(() => { void loadCatalog() }, [])
  useEffect(() => {
    if (!watchedOrderId || !user || (watchedOrderStatus && !['PENDING', 'SUBMITTED', 'PROCESSING'].includes(watchedOrderStatus))) return
    let count = 0
    let pending = false
    let alive = true
    const poll = async () => {
      if (document.hidden || pending || !alive) return
      pending = true
      try { await refresh() } finally { pending = false }
      if (!watchClickPayment && ++count >= 12) window.clearInterval(timer)
    }
    const timer = window.setInterval(() => void poll(), 5000)
    const resume = () => { if (!document.hidden) void poll() }
    window.addEventListener('focus', resume)
    document.addEventListener('visibilitychange', resume)
    return () => { alive = false; window.clearInterval(timer); window.removeEventListener('focus', resume); document.removeEventListener('visibilitychange', resume) }
  }, [watchedOrderId, watchedOrderStatus, watchClickPayment, user?.id, refresh])
  useEffect(() => {
    setQuote(null); setQuoteError(false); setPromoError(null)
    if (!selected || !user || !needsQuote) return
    let alive = true
    let timer: number | undefined
    const query = new URLSearchParams({ product: selected.code, currency })
    if (appliedPromo) query.set('promoCode', appliedPromo)
    void apiClient.get<Quote>(`/billing/quote?${query}`).then(value => {
      if (!alive) return
      setQuote(value)
      timer = window.setTimeout(() => { setQuote(null); setQuoteVersion(v => v + 1) }, Math.max(0, value.expiresAt - Date.now()))
    }).catch(error => {
      if (!alive) return
      if (error instanceof ApiError && ['INVALID_PROMO_CODE', 'PROMO_EXPIRED', 'SELF_REFERRAL', 'PARTNER_CODE_INACTIVE', 'ALREADY_CLAIMED'].includes(error.code ?? '')) setPromoError(promoFailure(error))
      else setQuoteError(true)
    })
    return () => { alive = false; window.clearTimeout(timer) }
  }, [selected?.code, currency, quoteVersion, user?.id, wheel.discount?.id, wheelPercent, appliedPromo, needsQuote])

  async function applyPromo(event: FormEvent) {
    event.preventDefault()
    await applyCode(promoInput)
  }
  async function applyCode(raw: string) {
    if (busy || promoResolving || raw.length < 3) return
    const interaction = ++promoInteraction.current, accountId = user?.id
    restoreReferral.current = false
    setBusy(true); setPromoNotice(null)
    try {
      const result = await resolvePromoInput(raw)
      if (interaction !== promoInteraction.current || useAuthStore.getState().user?.id !== accountId) return
      setPromoInput(result.code); setAppliedPromo(result.code); setAppliedPartner(result.partner); setQuote(null); setQuoteError(false); setPromoError(null); setError('')
      setPromoNotice(result.restored ? { reason: 'RESTORED', code: result.code } : null)
      setQuoteVersion(value => value + 1)
    } catch (error) {
      if (interaction === promoInteraction.current && useAuthStore.getState().user?.id === accountId) setPromoNotice({ reason: promoFailure(error), attemptedCode: raw })
    } finally {
      setBusy(false)
    }
  }
  function removePromo() {
    promoInteraction.current++; restoreReferral.current = false
    setPromoNotice(null); setPromoResolving(false)
    setAppliedPromo(''); setAppliedPartner(false); setPromoInput(''); setQuote(null); setPromoError(null); setQuoteError(false); setError('')
    setQuoteVersion(value => value + 1)
    setParams(previous => { const next = new URLSearchParams(previous); next.delete('promo'); return next }, { replace: true })
  }

  function choose(product: BillingProduct) {
    if (!user) { const next = new URLSearchParams(params); next.set('product', product.code); navigate('/register', { state: { from: { pathname: '/premium', search: `?${next}` } } }); return }
    setQuote(null); setQuoteError(false); setSelected(product); setError('')
    setProvider(providers.find(p => p.enabled && p.currency === 'UZS')?.code ?? providers.find(p => p.enabled)?.code ?? 'PAYME')
    setQuoteVersion(v => v + 1)
    window.setTimeout(() => checkoutRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 20)
  }
  async function pay() {
    if (!user || !selected || busy || paymentRequestRef.current || !quoteReady || (!providerReady && !free)) return
    const initiatingUserId = user.id
    paymentRequestRef.current = true
    setBusy(true); setError('')
    try {
      const result = await apiClient.post<{ id: string; url?: string; status?: string }>('/billing/checkout', { product: selected.code, currency, provider, quote: needsQuote ? quote?.token : undefined, ...(appliedPromo ? { promoCode: appliedPromo } : {}) })
      if (useAuthStore.getState().user?.id !== initiatingUserId) return
      if (provider === 'CLICK' && result.url && result.status !== 'APPROVED') {
        setSelected(null)
        setParams(previous => { const next = new URLSearchParams(previous); next.set('order', result.id); return next }, { replace: true })
        await refresh()
        return
      }
      await refresh()
      if (result.status === 'APPROVED') { setSelected(null); removePromo() }
      else if (result.url) window.location.assign(result.url)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not open checkout.')
      if (needsQuote) { setQuote(null); setQuoteVersion(v => v + 1) }
    } finally { paymentRequestRef.current = false; setBusy(false) }
  }
  async function cancelOrder(id: string) {
    setBusy(true); setError('')
    try { await apiClient.delete(`/billing/requests/${encodeURIComponent(id)}`); await refresh() }
    catch (error) { setError(error instanceof Error ? error.message : 'Could not cancel order.') }
    finally { setBusy(false) }
  }
  return <main className="workspace-page billing-page billing-simple-page"><div className="billing-content">
    <ol className="billing-purchase-steps" aria-label={text('Purchase steps', 'Xarid bosqichlari', 'Шаги покупки')}><li data-complete={!!user}><span>1</span>{text('Verify Gmail', 'Gmail’ni tasdiqlash', 'Подтвердить Gmail')}</li><li data-complete={!!selected}><span>2</span>{text('Plan and promo code', 'Tarif va promokod', 'Тариф и промокод')}</li><li data-complete={returnedOrder?.status === 'APPROVED'}><span>3</span>{text('Pay and activate', 'To‘lash va faollashtirish', 'Оплатить и активировать')}</li></ol>
    {promoResolving && <p className="billing-promo-checking" role="status">{text('Checking your promo code…', 'Promokod tekshirilmoqda…', 'Проверяем промокод…')}<button type="button" onClick={removePromo}>{text('Continue without a code', 'Kodsiz davom etish', 'Продолжить без кода')}</button></p>}
    {promoNotice && <div className={`billing-promo-notice ${promoNotice.reason === 'RESTORED' ? 'is-success' : ''}`} role={promoNotice.reason === 'RESTORED' ? 'status' : 'alert'} data-reason={promoNotice.reason}>
      <span className="billing-promo-notice-icon" aria-hidden="true">{promoNotice.reason === 'RESTORED' ? <CheckCircle2 size={20} /> : <TicketPercent size={20} />}</span>
      <p>{promoNotice.reason === 'RESTORED' ? text(`Your account already has a partner. Your saved code ${promoNotice.code} was applied with 20% off.`, `Hisobingiz avval hamkorga biriktirilgan. Saqlangan ${promoNotice.code} kodingiz bilan 20% chegirma qo‘llandi.`, `Ваш аккаунт уже связан с партнёром. Сохранённый код ${promoNotice.code} применён со скидкой 20%.`) : promoMessage(promoNotice.reason, text)}</p>
      <div className="billing-promo-notice-actions">{promoNotice.reason === 'SELF_REFERRAL' && <Link to="/partner">{text('Open my partner dashboard', 'Hamkor kabinetimni ochish', 'Открыть мой кабинет')}</Link>}
        {promoNotice.reason === 'LOGIN_REQUIRED' && <button type="button" onClick={() => {
          const next = new URLSearchParams(params); next.set('promo', promoNotice.attemptedCode)
          if (selected) next.set('product', selected.code)
          navigate('/login', { state: { from: { pathname: '/premium', search: `?${next}` } } })
        }}>{text('Sign in again', 'Qayta kirish', 'Войти снова')}</button>}
        {promoNotice.reason === 'UNAVAILABLE' && <button type="button" disabled={busy || promoResolving} onClick={() => void applyCode(promoNotice.attemptedCode)}>{text('Retry code', 'Kodni qayta tekshirish', 'Проверить код снова')}</button>}
        {promoNotice.reason !== 'RESTORED' && <button type="button" onClick={removePromo}>{text('Continue without a code', 'Kodsiz davom etish', 'Продолжить без кода')}</button>}
      </div>
    </div>}
    <div className="billing-page-nav"><Link to="/dashboard" className="billing-text-button"><ArrowLeft size={17} />{text('Dashboard', 'Bosh sahifa', 'Главная')}</Link><span><ShieldCheck size={15} />{text('No auto-renewal', 'Avtomatik uzaytirilmaydi', 'Без автопродления')}</span></div>
    {user && access?.active && <div className="billing-status is-success" role="status"><CheckCircle2 size={20} />{text(`${access.tier === 'MAX' ? 'IvyGoo Elite' : 'IvyGoo Pro'} is active${access.expiresAt ? ` until ${new Date(access.expiresAt).toLocaleDateString()}` : ''}.`, `${access.tier === 'MAX' ? 'IvyGoo Elite' : 'IvyGoo Pro'} faol${access.expiresAt ? ` — ${new Date(access.expiresAt).toLocaleDateString()} gacha` : ''}.`, `${access.tier === 'MAX' ? 'IvyGoo Elite' : 'IvyGoo Pro'} активен${access.expiresAt ? ` до ${new Date(access.expiresAt).toLocaleDateString()}` : ''}.`)}</div>}
    {walletError && <div className="billing-error" role="alert">{walletError}<button onClick={() => void refresh()}>{text('Retry', 'Qayta urinish', 'Повторить')}</button></div>}
    {returnedOrder && <div className={`billing-status ${returnedOrder.status === 'APPROVED' ? 'is-success' : ''}`} role="status"><CheckCircle2 size={20} />{returnedOrder.status === 'APPROVED' ? text('Payment confirmed. Your Premium access is ready.', 'To‘lov tasdiqlandi. Premium imkoniyatlar ochiq.', 'Оплата подтверждена. Premium доступ открыт.') : text('Payment status', 'To‘lov holati', 'Статус оплаты') + ': ' + orderStatusLabel(returnedOrder.status, text)}<button className="billing-text-button" onClick={() => void refresh()}>{text('Refresh', 'Yangilash', 'Обновить')}</button></div>}
    {wallet && wallet.subscriptions.length > 1 && <div className="billing-active-plans">{wallet.subscriptions.map(plan => <span key={plan.audience}><CheckCircle2 size={15} />{productLabel(plan.plan, text)} · {text('until', 'gacha', 'до')} {new Date(plan.expiresAt).toLocaleDateString()}</span>)}</div>}

    <section className="membership-plans" aria-labelledby="billing-plans-title">
      <div className="billing-section-heading"><h1 id="billing-plans-title">{text('Choose a plan', 'Tarifni tanlang', 'Выберите тариф')}</h1><PlanDuration products={products} months={months} onChange={value => { setMonths(value); setSelected(null) }} /></div>
      {catalogError && <div role="alert" className="billing-error">{catalogError}<button onClick={() => void loadCatalog()}>{text('Reload plans', 'Qayta yuklash', 'Обновить тарифы')}</button></div>}
      <PricingCards products={products} months={months} onChoose={choose} disabled={busy || !catalog} discountPercent={cardDiscountPercent} discountSource={partnerPricing ? 'promo' : 'wheel'} />
      <div className="membership-included"><CheckCircle2 size={17} /><p>{text('On every plan: free articles, podcasts, shadowing and personal vocabulary. AI scoring is included in your available tests.', 'Barcha tariflarda: maqola, podcast, shadowing va shaxsiy lug‘at bepul. Ochiq testlaringizda AI baholashi ham mavjud.', 'На любом тарифе: бесплатные статьи, подкасты, шэдоуинг и личный словарь. AI-оценка входит в доступные вам тесты.')}</p></div>
    </section>

    {selected && <section ref={checkoutRef} className="billing-glass billing-checkout" aria-labelledby="checkout-title">
      <div className="billing-section-heading"><div><span className="billing-eyebrow"><CreditCard size={15} />{text('PAYMENT', 'TO‘LOV', 'ОПЛАТА')}</span><h2 id="checkout-title">{text('Review your purchase', 'To‘lovni tekshiring', 'Проверьте покупку')}</h2></div><button type="button" className="billing-round-link" aria-label={text('Close checkout', 'To‘lov oynasini yopish', 'Закрыть оплату')} onClick={() => setSelected(null)}><X size={18} /></button></div>
      <div className="billing-checkout-grid"><div>
        <div className="billing-checkout-summary"><ShieldCheck size={24} /><div><strong>{productLabel(selected.code, text)}</strong><span>{text(`${selected.months} months of Premium access`, `${selected.months} oy Premium`, `${selected.months} мес. Premium`)}</span></div><strong>{(wheelPercent > 0 || (quoteMatches && quote.promoDiscountUsd > 0)) && <s className="plans-old-price">{formatBillingMoney(selected.amountUsd, 'USD')}</s>}{appliedPromo && !quoteReady ? '—' : formatBillingMoney(finalUsd, 'USD')}</strong></div>
        {wheelPercent > 0 && !partnerPromo && <p className="billing-checkout-discount">🎡 {text(`Wheel discount −${wheelPercent}% applied`, `Baraban chegirmasi −${wheelPercent}% qo‘llandi`, `Скидка с колеса −${wheelPercent}% применена`)}</p>}
        <p>{text('One payment for the full period. No automatic charges.', 'Butun muddat uchun bir martalik to‘lov. Avtomatik pul yechilmaydi.', 'Один платёж за весь срок. Без автоматических списаний.')}</p>
        <form className="billing-checkout-promo" onSubmit={applyPromo} aria-busy={!!appliedPromo && !quoteReady && !quoteError && !activePromoError}>
          <label htmlFor="checkout-promo-code"><TicketPercent size={16} />{text('Promo code', 'Promokod', 'Промокод')}</label>
          <div className="billing-checkout-promo-input"><input id="checkout-promo-code" value={promoInput} onChange={event => { promoInteraction.current++; setPromoInput(normalizePromoInput(event.target.value)) }} placeholder={text('Enter promo code', 'Promokodni kiriting', 'Введите промокод')} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} disabled={busy} aria-describedby={activePromoError ? 'checkout-promo-error' : undefined} aria-invalid={!!activePromoError} />
            <button type="submit" className="billing-secondary" disabled={busy || promoResolving || promoInput.length < 3 || (!!appliedPromo && !quoteReady && !quoteError && !activePromoError)}>{!!appliedPromo && !quoteReady && !quoteError && !activePromoError ? <Loader2 size={15} className="animate-spin" /> : text('Apply', 'Qo‘llash', 'Применить')}</button>
          </div>
          {appliedPromo && <div className="billing-checkout-promo-applied">{quoteReady && <CheckCircle2 size={15} />}<span>{appliedPromo}{quoteReady ? ` · ${text('Applied', 'Qo‘llandi', 'Применён')}` : ''}</span><button type="button" className="billing-text-button" onClick={removePromo} disabled={busy}>{text('Remove', 'Olib tashlash', 'Удалить')}</button></div>}
          {activePromoError && <div className="billing-checkout-promo-help"><p id="checkout-promo-error" className="billing-checkout-promo-error" role="alert">{promoMessage(activePromoError, text)}</p>
            {activePromoError === 'UNAVAILABLE' && <button type="button" disabled={busy || promoResolving} onClick={() => void applyCode(promoInput)}>{text('Retry code', 'Kodni qayta tekshirish', 'Проверить код снова')}</button>}
            <button type="button" disabled={busy} onClick={removePromo}>{text('Continue without a code', 'Kodsiz davom etish', 'Продолжить без кода')}</button>
          </div>}
        </form>
        <div className="billing-checkout-amount" aria-live="polite" aria-busy={!quoteReady && !quoteError && !activePromoError}>
          {quoteMatches && quote.promoCode && <div className="billing-checkout-breakdown"><div><span>{text('Subtotal', 'Jami narx', 'Стоимость')}</span><b>{formatBillingMoney(currency === 'USD' ? quote.subtotalUsd : quote.subtotalUzs, currency)}</b></div><div className="billing-checkout-promo-saving"><span>{text('Promo discount', 'Promokod chegirmasi', 'Скидка по промокоду')}</span><b>−{formatBillingMoney(currency === 'USD' ? quote.promoDiscountUsd : quote.promoDiscountUzs, currency)}</b></div></div>}
          <span>{text('Amount to pay', 'To‘lanadigan summa', 'К оплате')}</span><strong>{quoteReady ? formatBillingMoney(currency === 'USD' ? finalUsd : quote!.amountUzs, currency) : quoteError || activePromoError ? '—' : text('Calculating…', 'Hisoblanmoqda…', 'Рассчитываем…')}</strong>
          {currency === 'UZS' && quoteReady && quote && <small>{text('Central Bank rate', 'Markaziy bank kursi', 'Курс Центрального банка')} · {quote.date}<br />$1 = {formatBillingMoney(quote.rate, 'UZS')}</small>}
          {quoteError && <p className="billing-error">{currency === 'USD' ? text('Could not calculate the total. Please retry.', 'Yakuniy narxni hisoblab bo‘lmadi. Qayta urinib ko‘ring.', 'Не удалось рассчитать сумму. Попробуйте снова.') : text('Rate unavailable. Retry or choose USD payment.', 'Kursni olish imkoni bo‘lmadi. Qayta urining yoki USD to‘lovini tanlang.', 'Курс недоступен. Повторите или выберите оплату в USD.')}<button type="button" onClick={() => setQuoteVersion(v => v + 1)}>{text('Retry', 'Qayta urinish', 'Повторить')}</button></p>}
        </div>
      </div><div>
        <label className="billing-provider-label">{text('Payment method', 'To‘lov usuli', 'Способ оплаты')}<select value={provider} disabled={busy} onChange={event => { setProvider(event.target.value as Provider['code']); setError('') }}>
          {(['PAYME', 'CLICK', 'STRIPE'] as const).map(code => <option key={code} value={code}>{code === 'STRIPE' ? text('International card · USD', 'Xalqaro karta · USD', 'Международная карта · USD') : `${code === 'PAYME' ? 'Payme' : 'Click'} · UZS`}{!providers.some(p => p.code === code && p.enabled) ? ` · ${text('Coming soon', 'Tez orada', 'Скоро')}` : ''}</option>)}
        </select></label>
        {!providerReady && !free && <p className="billing-provider-notice">{text('Online payments are being connected. Contact support for plan activation.', 'Onlayn to‘lovlar ulanmoqda. Tarifni faollashtirish uchun yordamga murojaat qiling.', 'Онлайн-оплата подключается. Для активации тарифа обратитесь в поддержку.')}</p>}
        <button type="button" className="billing-primary billing-checkout-pay" disabled={busy || !!openOrder || (!providerReady && !free) || !quoteReady} onClick={() => void pay()}>{busy ? text('Opening payment…', 'To‘lov ochilmoqda…', 'Открываем оплату…') : free ? text('Activate plan', 'Tarifni faollashtirish', 'Активировать тариф') : text('Continue to payment', 'To‘lovga o‘tish', 'Перейти к оплате')}<ArrowRight size={17} /></button>
      </div></div>
    </section>}
    {openOrder?.method === 'CLICK' ? <ClickPayment order={openOrder} busy={busy} onRefresh={refresh} onCancel={() => void cancelOrder(openOrder.id)} /> : openOrder && <section className="billing-glass billing-open-order" aria-label={text('Current payment', 'Joriy to‘lov', 'Текущая оплата')}><CreditCard size={23} /><div><strong>{text('Your open order', 'Ochiq buyurtmangiz', 'Ваш текущий заказ')}</strong><p>{productLabel(openOrder.plan, text)} · {formatBillingMoney(openOrder.currency === 'UZS' ? openOrder.amountMinor / 100 : openOrder.amountMinor, openOrder.currency)}</p></div>{openOrder.checkoutUrl && <a className="billing-secondary" href={openOrder.checkoutUrl}>{text('Continue payment', 'To‘lovni davom ettirish', 'Продолжить оплату')}<ArrowRight size={16} /></a>}{openOrder.status !== 'PROCESSING' && <button type="button" className="billing-text-button" disabled={busy} onClick={() => void cancelOrder(openOrder.id)}>{text('Cancel order', 'Bekor qilish', 'Отменить')}</button>}<button className="billing-text-button" onClick={() => void refresh()}>{text('Refresh status', 'Holatni yangilash', 'Обновить статус')}</button></section>}
    {error && <div role="alert" className="billing-error">{error}</div>}

    <PlanComparison />
    <details className="billing-glass membership-offers">
      <summary><span>{text('Discounts & promo codes', 'Chegirmalar va promokodlar', 'Скидки и промокоды')}{cardDiscountPercent > 0 && <small>−{cardDiscountPercent}%</small>}</span><ChevronDown size={18} /></summary>
      <div className="membership-offers-content"><PromoCode wheel={wheel} partnerApplied={partnerPricing} onRedeemed={() => void refresh()} onDiscount={(code, partner) => { promoInteraction.current++; restoreReferral.current = false; setPromoNotice(null); setPromoResolving(false); setPromoInput(code); setAppliedPromo(code); setAppliedPartner(!!partner); setQuote(null); setPromoError(null); setQuoteVersion(value => value + 1) }} /></div>
    </details>
    {!!wallet?.orders.length && <section className="billing-glass billing-history"><details><summary><CreditCard size={19} />{text('Your payments', 'To‘lovlaringiz', 'Ваши платежи')}<ChevronDown size={17} /></summary><div className="billing-payment-list">{wallet.orders.length ? wallet.orders.map(order => <div className="billing-history-row" key={order.id}><span><strong>{productLabel(order.plan, text)}</strong><small>{new Date(order.createdAt).toLocaleDateString()} · {order.method}</small></span><b>{orderStatusLabel(order.status, text)}</b></div>) : <p>{text('Your payments will appear here.', 'To‘lovlaringiz shu yerda ko‘rinadi.', 'Здесь появятся ваши платежи.')}</p>}</div></details></section>}
  </div></main>
}
