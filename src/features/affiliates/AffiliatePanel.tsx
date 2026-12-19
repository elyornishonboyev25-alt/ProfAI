import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ChevronDown, Copy, Mail, Pause, PencilLine, Play, RefreshCw, TicketPercent, UserPlus, Users, WalletCards } from 'lucide-react'
import { apiClient, ApiError } from '@/lib/apiClient'
import { useBillingText } from '@/features/billing/copy'
import { productLabel, orderStatusLabel } from '@/features/billing/labels'
import { PARTNER_MIN_BUYERS } from './program'
import { useAuthStore } from '@/store/authStore'
import { canEditPartnerCode } from '@/utils/ownerAccess'
import './affiliates.css'

import { useAffiliateAccount, type PartnerSummary as Summary, type AffiliatePartner as Partner, type PartnerEligibility as Eligibility } from './useAffiliateAccount'
export { useAffiliateAccount } from './useAffiliateAccount'
type PartnerRow = Partner & { summary: Summary[]; _count: { referrals: number }; eligibility?: Eligibility }
type Page<T> = { items: T[]; total: number; page: number; pageSize: number }
type Referral = { createdAt: string; user: { id: string; fullName: string; createdAt: string } }
type Sale = { sourceCommissionMinor?: number; id: string; paymentId?: string | null; plan: string; currency: string; amountMinor: number; status: string; createdAt: string; performedAt: string | null;
  affiliateCommissionMinor: number; affiliatePaidAt: string | null; affiliatePayoutStatus: string | null; user: { fullName: string | null } }
const money = (minor: number, currency: string) => new Intl.NumberFormat(currency === 'UZS' ? 'uz-UZ' : 'en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(minor / 100)
const date = (value: string) => new Intl.DateTimeFormat('uz-UZ', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tashkent' }).format(new Date(value))

function usePartnerText() {
  const text = useBillingText()
  return { text, retry: text('Retry', 'Qayta urinish', 'Повторить'), loading: text('Loading…', 'Yuklanmoqda…', 'Загрузка…') }
}

function PayoutNotice() {
  const { text } = usePartnerText()
  return <p className="affiliate-payout-notice">{text('Automatic card payouts await a payout service connection. Confirmed commissions are recorded here; no bank transfer has been made yet.',
    'Kartaga avtomatik o‘tkazish uchun pul o‘tkazish xizmati ulanishi kutilmoqda. Tasdiqlangan komissiyalar shu yerda yig‘iladi; hozircha bank o‘tkazmasi amalga oshirilmaydi.',
    'Для автоматических выплат на карту нужно подключить сервис выплат. Подтверждённые комиссии учитываются здесь; банковские переводы пока не выполняются.')}</p>
}

function WithdrawalProgress({ eligibility }: { eligibility?: Eligibility }) {
  const { text } = usePartnerText()
  const value = eligibility?.qualifiedBuyers ?? 0, required = eligibility?.requiredBuyers ?? PARTNER_MIN_BUYERS
  return <div className="affiliate-withdrawal"><div><strong>{text('Withdrawal progress', 'Pul yechish sharti', 'Условие вывода')}</strong><b>{value} / {required}</b></div><progress value={Math.min(value, required)} max={required} aria-label={text('Unique confirmed buyers', 'Alohida tasdiqlangan xaridorlar', 'Уникальные подтверждённые покупатели')} />
    <p>{text('Your buyers and the direct sales buyers of partners you invited count together. Each buyer counts once.', 'O‘z xaridorlaringiz va bevosita taklif qilgan hamkorlaringizning xaridorlari birgalikda sanaladi. Har bir xaridor bir marta hisoblanadi.', 'Учитываются ваши покупатели и покупатели личных продаж приглашённых вами партнёров. Каждый покупатель считается один раз.')}</p>
    {eligibility?.unlocked && <><button type="button" className="affiliate-withdraw-button" disabled={!eligibility.canWithdraw}>{text('Withdraw to card', 'Kartaga yechish', 'Вывести на карту')}</button>{!eligibility.payoutReady && <p role="status">{text('Your 5-buyer requirement is complete. Card payouts are awaiting the payout service connection; your balance is saved.', '5 ta xaridor sharti bajarildi. Kartaga o‘tkazish xizmati ulanishi kutilmoqda; balansingiz saqlangan.', 'Условие 5 покупателей выполнено. Ожидается подключение выплат на карту; баланс сохранён.')}</p>}</>}
  </div>
}

function Balances({ summary }: { summary: Summary[] }) {
  const { text } = usePartnerText()
  return <div className="affiliate-balances">{summary.map(row => <dl key={row.currency}>
    <div><dt>{text('Earned', 'Hisoblangan', 'Начислено')} ({row.currency})</dt><dd>{money(row.earned, row.currency)}</dd></div>
    {row.ownEarned !== undefined && <div><dt>{text('Your sales', 'O‘z savdongiz', 'Ваши продажи')}</dt><dd>{money(row.ownEarned, row.currency)}</dd></div>}
    {row.bonusEarned !== undefined && <div><dt>{text('Direct partner bonus', 'Bevosita hamkor bonusi', 'Бонус прямых партнёров')}</dt><dd>{money(row.bonusEarned, row.currency)}</dd></div>}
    <div><dt>{text('Transferred', 'O‘tkazilgan', 'Переведено')}</dt><dd>{money(row.paid, row.currency)}</dd></div>
    <div><dt>{text('Balance', 'Balans', 'Баланс')}</dt><dd>{money(row.pending, row.currency)}</dd></div>
  </dl>)}</div>
}

function CodeShare({ code }: { code: string }) {
  const { text } = usePartnerText()
  const [feedback, setFeedback] = useState('')
  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); setFeedback(text('Copied', 'Nusxalandi', 'Скопировано')) }
    catch { setFeedback(text('Select and copy the code below.', 'Quyidagi kodni belgilab nusxalang.', 'Выделите и скопируйте код ниже.')) }
  }
  return <div className="affiliate-code"><span>{text('Promo code', 'Promokod', 'Промокод')}</span><code data-long-code={code.length > 12}>{code}</code>
    <button type="button" onClick={() => void copy(code)}><Copy size={15} />{text('Copy code', 'Kodni nusxalash', 'Копировать код')}</button>
    <button type="button" onClick={() => void copy(`${window.location.origin}/premium?promo=${code}`)}>{text('Copy buyer link', 'Xaridor havolasini nusxalash', 'Ссылка для покупателя')}</button>
    <button type="button" onClick={() => void copy(`${window.location.origin}/partners?via=${code}`)}>{text('Invite a partner', 'Hamkor taklif qilish', 'Пригласить партнёра')}</button>
    {feedback && <small role="status">{feedback}</small>}
  </div>
}

function Pagination({ data, page, change }: { data: { total: number; pageSize: number } | null; page: number; change: (value: number) => void }) {
  const { text } = usePartnerText()
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / (data?.pageSize ?? 20)))
  if (pages === 1) return null
  return <div className="affiliate-pagination"><button type="button" disabled={!data || page <= 1} onClick={() => change(page - 1)}>{text('Previous', 'Oldingi', 'Назад')}</button><span>{page} / {pages}</span><button type="button" disabled={!data || page >= pages} onClick={() => change(page + 1)}>{text('Next', 'Keyingi', 'Далее')}</button></div>
}

export function AffiliateActivity({ partnerId, owner = false, revision = 0, onChanged }: { partnerId: string; owner?: boolean; revision?: number; onChanged?: () => void }) {
  const { text, loading, retry } = usePartnerText()
  const [tab, setTab] = useState<'activity' | 'sales' | 'bonuses'>('activity')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<Page<Referral | Sale> | null>(null)
  const [failed, setFailed] = useState(false)
  const [reload, setReload] = useState(0)
  useEffect(() => {
    let alive = true
    setData(null); setFailed(false)
    const path = owner ? `/owner/${encodeURIComponent(partnerId)}` : '/me'
    void apiClient.get<Page<Referral | Sale>>(`/billing/affiliates${path}/${tab}?page=${page}`).then(value => {
      if (!alive) return
      const max = Math.max(1, Math.ceil(value.total / value.pageSize))
      if (page > max) setPage(max)
      else setData(value)
    }).catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [owner, partnerId, tab, page, reload, revision])
  return <div className="affiliate-activity">
    <div className="affiliate-tabs"><button type="button" aria-pressed={tab === 'activity'} onClick={() => { setTab('activity'); setPage(1) }}>{text('People who used your code', 'Kodni qo‘llaganlar', 'Применили код')}</button><button type="button" aria-pressed={tab === 'sales'} onClick={() => { setTab('sales'); setPage(1) }}>{text('Purchases', 'Xaridlar', 'Покупки')}</button><button type="button" aria-pressed={tab === 'bonuses'} onClick={() => { setTab('bonuses'); setPage(1) }}>{text('Partner bonuses', 'Hamkor bonuslari', 'Бонусы партнёров')}</button><button type="button" aria-label={text('Refresh activity', 'Faollikni yangilash', 'Обновить активность')} onClick={() => setReload(value => value + 1)}><RefreshCw size={16} /></button></div>
    <p className="affiliate-note">{text('Dates use Tashkent time (UTC+5).', 'Vaqt Toshkent bo‘yicha (UTC+5).', 'Время указано по Ташкенту (UTC+5).')}</p>
    {failed ? <p role="alert">{text('Could not load activity.', 'Faollik yuklanmadi.', 'Не удалось загрузить активность.')} <button type="button" onClick={() => setReload(value => value + 1)}>{retry}</button></p> : !data ? <p role="status">{loading}</p> : !data.items.length ? <p className="affiliate-empty">{text('No activity yet. Share your promo code to invite people.', 'Hozircha ma’lumot yo‘q. Odamlarni taklif qilish uchun promokodingizni ulashing.', 'Пока нет данных. Поделитесь промокодом, чтобы пригласить людей.')}</p> : <div className="affiliate-table-scroll"><table>
      <thead><tr><th>{tab === 'bonuses' ? text('Partner', 'Hamkor', 'Партнёр') : text('Person', 'Foydalanuvchi', 'Пользователь')}</th><th>{tab === 'activity' ? text('Joined', 'Ro‘yxatdan o‘tgan', 'Регистрация') : text('Order created', 'Buyurtma yaratilgan', 'Заказ создан')}</th>{tab === 'activity' ? <th>{text('Code applied', 'Kod qo‘llangan', 'Код применён')}</th> : <><th>{text('Plan', 'Tarif', 'Тариф')}</th><th>{text('Paid amount', 'To‘lov summasi', 'Сумма оплаты')}</th>{tab === 'bonuses' && <th>{text('Partner commission', 'Hamkor komissiyasi', 'Комиссия партнёра')}</th>}<th>{tab === 'bonuses' ? text('Your bonus', 'Sizga bonus', 'Ваш бонус') : text('Commission', 'Komissiya', 'Комиссия')}</th><th>{text('Status / date', 'Holat / sana', 'Статус / дата')}</th></>}</tr></thead>
      <tbody>{data.items.map(item => 'plan' in item ? <tr key={item.id}>
        <td data-label={tab === 'bonuses' ? text('Partner', 'Hamkor', 'Партнёр') : text('Person', 'Foydalanuvchi', 'Пользователь')}>{item.user.fullName ?? text('Deleted account', 'O‘chirilgan hisob', 'Удалённый аккаунт')}</td><td data-label={text('Date', 'Sana', 'Дата')}>{date(item.createdAt)}</td><td data-label={text('Plan', 'Tarif', 'Тариф')}>{productLabel(item.plan, text)}</td><td data-label={text('Paid amount', 'To‘lov summasi', 'Сумма оплаты')}>{money(item.amountMinor, item.currency)}</td>{tab === 'bonuses' && <td data-label={text('Partner commission', 'Hamkor komissiyasi', 'Комиссия партнёра')}>{money(item.sourceCommissionMinor ?? 0, item.currency)}</td>}<td data-label={tab === 'bonuses' ? text('Your bonus', 'Sizga bonus', 'Ваш бонус') : text('Commission', 'Komissiya', 'Комиссия')}>{money(item.affiliateCommissionMinor, item.currency)}</td>
        <td data-label={text('Status / date', 'Holat / sana', 'Статус / дата')}>{item.status === 'REVERSED' ? text('Reversed', 'Bekor qilingan', 'Отменено') : orderStatusLabel(item.status, text)}{item.performedAt && <small>{date(item.performedAt)}</small>}{item.status === 'APPROVED' && <small>{item.affiliatePaidAt ? text('Transferred', 'O‘tkazilgan', 'Переведено') : text('Awaiting payout connection', 'O‘tkazma ulanishi kutilmoqda', 'Ожидает подключения выплат')}</small>}{owner && tab === 'sales' && item.status === 'APPROVED' && !item.affiliatePaidAt && <CommissionReversal referenceId={item.paymentId ?? item.id} onChanged={() => { setReload(value => value + 1); onChanged?.() }} />}</td>
      </tr> : <tr key={item.user.id}><td data-label={text('Person', 'Foydalanuvchi', 'Пользователь')}>{item.user.fullName}</td><td data-label={text('Joined', 'Ro‘yxatdan o‘tgan', 'Регистрация')}>{date(item.user.createdAt)}</td><td data-label={text('Code applied', 'Kod qo‘llangan', 'Код применён')}>{date(item.createdAt)}</td></tr>)}</tbody>
    </table></div>}
    <Pagination data={data} page={page} change={setPage} />
  </div>
}

function CommissionReversal({ referenceId, onChanged }: { referenceId: string; onChanged: () => void }) {
  const { text } = usePartnerText()
  const [open, setOpen] = useState(false), [reference, setReference] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault(); if (busy || reference.trim().length < 3) return
    if (!window.confirm(text('Confirm that the payment provider has already refunded this purchase. This action only reverses the related commission and bonus.', 'To‘lov provayderi xarid pulini allaqachon qaytarganini tasdiqlang. Bu amal faqat tegishli komissiya va bonusni bekor qiladi.', 'Подтвердите, что платёжный провайдер уже вернул деньги. Действие отменяет только комиссию и бонус.'))) return
    setBusy(true); setError(false)
    try { await apiClient.post(`/billing/affiliates/owner/commissions/${encodeURIComponent(referenceId)}/reverse`, { reference: reference.trim() }); setOpen(false); onChanged() }
    catch { setError(true) } finally { setBusy(false) }
  }
  if (!open) return <button type="button" className="affiliate-reversal-toggle" onClick={() => setOpen(true)}>{text('Record a confirmed refund', 'Tasdiqlangan qaytarishni qayd etish', 'Зафиксировать возврат')}</button>
  return <form className="affiliate-reversal-form" onSubmit={event => void submit(event)}><label>{text('Refund reference', 'Qaytarish tasdiq raqami', 'Номер подтверждения возврата')}<input required minLength={3} maxLength={160} value={reference} onChange={event => setReference(event.target.value)} /></label><small>{text('This does not send a bank refund.', 'Bu amal bankdan pul qaytarmaydi.', 'Это действие не возвращает деньги из банка.')}</small><button type="submit" disabled={busy}>{text('Record reversal', 'Bekor qilishni qayd etish', 'Зафиксировать отмену')}</button><button type="button" onClick={() => setOpen(false)}>{text('Cancel', 'Yopish', 'Закрыть')}</button>{error && <small role="alert">{text('Could not record the reversal. Check whether the commission has already been transferred.', 'Qayd etilmadi. Komissiya allaqachon o‘tkazilmaganini tekshiring.', 'Не удалось зафиксировать. Проверьте, не выплачена ли комиссия.')}</small>}</form>
}

export function AffiliateAccount({ account }: { account: ReturnType<typeof useAffiliateAccount> }) {
  const { text, retry } = usePartnerText()
  if (account.failed) return <section id="partner" className="affiliate-panel"><p role="alert">{text('Could not check partner access.', 'Hamkorlik ma’lumotlari yuklanmadi.', 'Не удалось проверить доступ партнёра.')} <button type="button" onClick={account.refresh}>{retry}</button></p></section>
  const partner = account.data?.partner
  if (!partner) return null
  return <section id="partner" className="affiliate-panel mt-6 scroll-mt-24">
    <div className="affiliate-heading"><h2><TicketPercent size={23} />{text('Partner dashboard', 'Hamkor kabineti', 'Кабинет партнёра')}</h2><button type="button" onClick={account.refresh}><RefreshCw size={16} />{text('Refresh', 'Yangilash', 'Обновить')}</button></div>
    <p>{text('Your code gives a 20% discount. You earn 20% of the amount actually paid.', 'Kodingiz xaridorga 20% chegirma beradi. Sizga haqiqiy to‘langan summaning 20% ulushi hisoblanadi.', 'Ваш код даёт скидку 20%. Вам начисляется 20% от фактически оплаченной суммы.')}</p>
    {!partner.active && <p role="status" className="affiliate-payout-notice">{text('Your code is paused. Previous earnings remain visible.', 'Kodingiz to‘xtatilgan. Avvalgi daromadlar ko‘rinib turadi.', 'Код приостановлен. Предыдущие начисления доступны.')}</p>}
    <CodeShare code={partner.code} />
    <p className="affiliate-people"><Users size={17} />{text('People who applied your code', 'Kodingizni qo‘llaganlar', 'Применили ваш код')}: <strong>{account.data?.referrals ?? 0}</strong></p>
    <Balances summary={account.data?.summary ?? []} />
    <WithdrawalProgress eligibility={account.data?.eligibility} />
    <PartnerTeam partnerId={partner.id} revision={account.revision} />
    <AffiliateActivity key={partner.id} partnerId={partner.id} revision={account.revision} />
  </section>
}

type TeamMember = { id: string; name: string | null; active: boolean; joinedAt: string; referrals: number; sales: number; directEarned?: Array<{ currency: string; amountMinor: number }>; bonus: Array<{ currency: string; amountMinor: number }> }
function PartnerTeam({ partnerId, owner = false, revision = 0 }: { partnerId: string; owner?: boolean; revision?: number }) {
  const { text, loading, retry } = usePartnerText()
  const [page, setPage] = useState(1), [reload, setReload] = useState(0)
  const [data, setData] = useState<Page<TeamMember> | null>(null), [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true; setData(null); setFailed(false)
    const prefix = owner ? `/owner/${encodeURIComponent(partnerId)}` : '/me'
    void apiClient.get<Page<TeamMember>>(`/billing/affiliates${prefix}/partners?page=${page}`).then(value => { if (alive) setData(value) }).catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [partnerId, owner, page, reload, revision])
  return <section className="affiliate-team"><div className="affiliate-heading"><h3>{text('Partners you invited', 'Taklif qilgan hamkorlaringiz', 'Приглашённые вами партнёры')}</h3><button type="button" onClick={() => setReload(v => v + 1)} aria-label={text('Refresh partners', 'Hamkorlarni yangilash', 'Обновить партнёров')}><RefreshCw size={16} /></button></div><p>{text('You receive 10% of their direct sales commission. Their partner bonuses and further referrals do not generate a bonus for you.', 'Ularning o‘z savdo komissiyasidan 10% olasiz. Ularning hamkorlik bonuslari va keyingi pog‘onadagi takliflaridan sizga ulush hisoblanmaydi.', 'Вы получаете 10% их комиссии от личных продаж. Их партнёрские бонусы и последующие приглашения не дают вам начислений.')}</p>
    {failed ? <p role="alert">{text('Could not load partners.', 'Hamkorlar yuklanmadi.', 'Не удалось загрузить партнёров.')} <button type="button" onClick={() => setReload(v => v + 1)}>{retry}</button></p> : !data ? <p role="status">{loading}</p> : !data.items?.length ? <p className="affiliate-empty">{text('Use “Invite a partner” to share your partner invitation link.', 'Hamkorlik havolangizni ulashish uchun “Hamkor taklif qilish” tugmasidan foydalaning.', 'Поделитесь ссылкой с помощью кнопки «Пригласить партнёра».')}</p> : <div className="affiliate-table-scroll"><table><thead><tr><th>{text('Partner', 'Hamkor', 'Партнёр')}</th><th>{text('Joined', 'Qo‘shilgan sana', 'Дата вступления')}</th><th>{text('Buyers / paid purchases', 'Xaridorlar / to‘langan xaridlar', 'Покупатели / покупки')}</th><th>{text('Their sales earnings', 'Uning savdo daromadi', 'Доход от личных продаж')}</th><th>{text('Your bonus', 'Sizga bonus', 'Ваш бонус')}</th></tr></thead><tbody>{data.items.map(member => <tr key={member.id}><td data-label={text('Partner', 'Hamkor', 'Партнёр')}>{member.name ?? text('Partner', 'Hamkor', 'Партнёр')}<small>{member.active ? text('Active', 'Faol', 'Активен') : text('Paused', 'To‘xtatilgan', 'Приостановлен')}</small></td><td data-label={text('Joined', 'Qo‘shilgan sana', 'Дата вступления')}>{date(member.joinedAt)}</td><td data-label={text('Buyers / paid purchases', 'Xaridorlar / xaridlar', 'Покупатели / покупки')}>{member.referrals} / {member.sales}</td><td data-label={text('Their sales earnings', 'Uning savdo daromadi', 'Доход от продаж')}>{member.directEarned?.length ? member.directEarned.map(row => <small key={row.currency}>{money(row.amountMinor, row.currency)}</small>) : '—'}</td><td data-label={text('Your bonus', 'Sizga bonus', 'Ваш бонус')}>{member.bonus.length ? member.bonus.map(row => <small key={row.currency}>{money(row.amountMinor, row.currency)}</small>) : '—'}</td></tr>)}</tbody></table></div>}
    <Pagination data={data} page={page} change={setPage} />
  </section>
}

function PartnerCodeEditor({ partner, onChanged }: { partner: Partner; onChanged: (code: string) => void }) {
  const { text } = usePartnerText()
  const [open, setOpen] = useState(false), [draft, setDraft] = useState(partner.code)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [saved, setSaved] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const normalized = draft.trim().toUpperCase()
  const valid = /^[A-Z0-9]{5,20}$/.test(normalized)
  useEffect(() => { if (open) inputRef.current?.select() }, [open])
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!valid || busy || normalized === partner.code) return
    setBusy(true); setError('')
    try {
      const result = await apiClient.patch<{ code: string }>(`/billing/affiliates/owner/${encodeURIComponent(partner.id)}/code`, { code: normalized, expectedCode: partner.code })
      onChanged(result.code); setOpen(false); setSaved(true)
    } catch (cause) {
      setError(cause instanceof ApiError && cause.code === 'PROMO_EXISTS'
        ? text('This code is already in use. Choose another code.', 'Bu kod band. Boshqa kod kiriting.', 'Этот код уже занят. Введите другой.')
        : cause instanceof ApiError && cause.code === 'CODE_CHANGED'
        ? text('This code was changed in another window. Refresh the partner list before editing.', 'Kod boshqa oynada o‘zgartirilgan. Hamkorlar ro‘yxatini yangilab, qayta tahrirlang.', 'Код изменён в другом окне. Обновите список партнёров перед редактированием.')
        : cause instanceof ApiError && cause.status === 403
        ? text('Only Elyor000 can change partner codes.', 'Hamkor kodini faqat Elyor000 o‘zgartira oladi.', 'Менять код партнёра может только Elyor000.')
        : text('Could not save the code. Your entry is kept; please retry.', 'Kod saqlanmadi. Kiritgan kodingiz saqlangan, qayta urinib ko‘ring.', 'Не удалось сохранить код. Введённый код сохранён в форме; повторите попытку.'))
    } finally { setBusy(false) }
  }
  return <div className="affiliate-code-editor">
    {!open ? <><button type="button" className="affiliate-edit-code" onClick={() => { setDraft(partner.code); setError(''); setSaved(false); setOpen(true) }}><PencilLine size={15} />{text('Edit promo code', 'Promokodni o‘zgartirish', 'Изменить промокод')}</button>
      {saved && <p role="status" className="affiliate-code-saved">{text('Promo code updated. Previously shared links still work.', 'Promokod yangilandi. Avval ulashilgan havolalar ham ishlaydi.', 'Промокод обновлён. Ранее отправленные ссылки продолжают работать.')}</p>}</>
    : <form onSubmit={event => void save(event)} onKeyDown={event => { if (event.key === 'Escape' && !busy) setOpen(false) }}>
      <label htmlFor={`partner-code-${partner.id}`}>{text('New promo code', 'Yangi promokod', 'Новый промокод')}</label>
      <span className="affiliate-code-current">{text('Current code', 'Joriy kod', 'Текущий код')}: <code>{partner.code}</code></span>
      <div className="affiliate-code-editor-controls"><input ref={inputRef} id={`partner-code-${partner.id}`} value={draft} onChange={event => { setDraft(event.target.value); setError('') }} pattern="\s*[A-Za-z0-9]{5,20}\s*" autoComplete="off" autoCapitalize="characters" spellCheck={false} disabled={busy} aria-invalid={normalized.length > 20 || /[^A-Z0-9]/.test(normalized) || undefined} aria-describedby={`partner-code-help-${partner.id} partner-code-length-${partner.id}`} autoFocus required />
        <button type="submit" className="affiliate-code-save" disabled={busy || !valid || normalized === partner.code}>{busy ? text('Saving…', 'Saqlanmoqda…', 'Сохранение…') : text('Save code', 'Kodni saqlash', 'Сохранить код')}</button>
        <button type="button" onClick={() => setOpen(false)} disabled={busy}>{text('Cancel', 'Bekor qilish', 'Отмена')}</button>
      </div>
      <small id={`partner-code-help-${partner.id}`}>{text('Use 5–20 letters or numbers. Older links remain valid.', '5–20 ta harf yoki raqam kiriting. Eski havolalar ishlashda davom etadi.', 'Введите 5–20 букв или цифр. Старые ссылки останутся рабочими.')}</small>
      <small id={`partner-code-length-${partner.id}`} className="affiliate-code-length" role="status">{normalized.length} / 20{normalized.length > 20 && ` · ${text('Shorten to 20 characters to save.', 'Saqlash uchun 20 ta belgigacha qisqartiring.', 'Для сохранения сократите до 20 символов.')}`}{/[^A-Z0-9]/.test(normalized) && ` · ${text('Use Latin letters and numbers only.', 'Faqat lotin harflari va raqam kiriting.', 'Используйте только латинские буквы и цифры.')}`}</small>
      {!partner.active && <small>{text('This code is paused. Activate it to enable the discount.', 'Kod to‘xtatilgan. Chegirma ishlashi uchun uni ham faollashtiring.', 'Код приостановлен. Активируйте его, чтобы включить скидку.')}</small>}
      {error && <p className="affiliate-error" role="alert">{error}</p>}
    </form>}
  </div>
}

export default function OwnerAffiliates({ revision = 0 }: { revision?: number }) {
  const { text, loading, retry } = usePartnerText()
  const canEditCodes = useAuthStore(state => canEditPartnerCode(state.user?.email))
  const [email, setEmail] = useState('')
  const [data, setData] = useState<Page<PartnerRow> | null>(null)
  const [page, setPage] = useState(1)
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [failed, setFailed] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    setData(null); setFailed(false)
    void apiClient.get<Page<PartnerRow>>(`/billing/affiliates/owner?page=${page}`).then(value => {
      if (alive) { const max = Math.max(1, Math.ceil(value.total / value.pageSize)); if (page > max) setPage(max); else setData(value) }
    }).catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [page, reload, revision])
  async function add(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    try { await apiClient.post('/billing/affiliates/owner', { email: email.trim().toLowerCase() }); setEmail(''); setPage(1); setReload(value => value + 1) }
    catch (error) { setError(error instanceof ApiError && error.code === 'PARTNER_EXISTS' ? text('This Gmail is already a partner.', 'Bu Gmail allaqachon hamkor sifatida qo‘shilgan.', 'Этот Gmail уже добавлен.') : text('Could not add the partner. Check the Gmail address and retry.', 'Hamkor qo‘shilmadi. Gmail manzilini tekshirib, qayta urining.', 'Не удалось добавить партнёра. Проверьте Gmail и повторите.')) }
    finally { setBusy(false) }
  }
  async function toggle(partner: Partner) {
    if (busy) return
    setBusy(true); setError('')
    try { await apiClient.patch(`/billing/affiliates/owner/${encodeURIComponent(partner.id)}`, { active: !partner.active }); setReload(value => value + 1) }
    catch { setError(text('Could not update the partner.', 'Hamkor holati yangilanmadi.', 'Не удалось обновить партнёра.')) }
    finally { setBusy(false) }
  }
  return <section className="affiliate-panel affiliate-owner-panel" aria-labelledby="owner-affiliates-title">
    <div className="affiliate-heading"><h2 id="owner-affiliates-title"><Users size={23} />{text('Partners', 'Hamkorlar', 'Партнёры')}</h2><button type="button" onClick={() => setReload(value => value + 1)}><RefreshCw size={16} />{text('Refresh', 'Yangilash', 'Обновить')}</button></div>
    <div className="affiliate-owner-intro">
    <div className="affiliate-owner-invite-copy"><h3><UserPlus size={19} />{text('Add a partner', 'Hamkor qo‘shish', 'Добавить партнёра')}</h3>
    <p>{text('Invite a partner by Gmail. They can see their code, referrals and earnings in Account → Partner dashboard after signing in with that Gmail.', 'Hamkorni Gmail orqali qo‘shing. U shu Gmail bilan kirgach, Hisob → Hamkor kabinetida o‘z kodi, taklif qilganlari va daromadini ko‘radi.', 'Добавьте партнёра по Gmail. После входа с этим Gmail он увидит код, приглашённых и начисления в разделе Аккаунт → Кабинет партнёра.')}</p>
    </div><form className="affiliate-invite" onSubmit={event => void add(event)}><label htmlFor="affiliate-email">Gmail</label><div><input id="affiliate-email" type="email" autoComplete="email" required maxLength={254} pattern="[^@\s]+@gmail\.com" placeholder="hamkor@gmail.com" value={email} onChange={event => setEmail(event.target.value.toLowerCase())} disabled={busy} /><button type="submit" disabled={busy}><UserPlus size={16} />{text('Add partner', 'Hamkor qo‘shish', 'Добавить партнёра')}</button></div></form>
    </div>
    <div className="affiliate-owner-payout"><WalletCards size={20} aria-hidden="true" /><PayoutNotice /></div>
    {error && <p role="alert" className="affiliate-error">{error}</p>}
    <div className="affiliate-owner-directory"><h3>{text('Partner directory', 'Hamkorlar ro‘yxati', 'Список партнёров')}</h3>{data && <span>{text('Total partners', 'Jami hamkorlar', 'Всего партнёров')}: <strong>{data.total}</strong></span>}</div>
    {failed ? <div className="affiliate-owner-state" role="alert"><p>{text('Could not load partners.', 'Hamkorlar yuklanmadi.', 'Не удалось загрузить партнёров.')}</p><button type="button" onClick={() => setReload(value => value + 1)}>{retry}</button></div> : !data ? <div className="affiliate-owner-state" role="status"><RefreshCw size={22} /><p>{loading}</p></div> : <div className="affiliate-partners">{data.items.map(partner => <article key={partner.id} className={`affiliate-owner-card${partner.active ? '' : ' is-paused'}`}>
      <div className="affiliate-heading affiliate-owner-identity"><div className="affiliate-owner-person"><span className="affiliate-owner-avatar" aria-hidden="true"><Mail size={21} /></span><div><h3>{partner.email}</h3><span className="affiliate-owner-referrals"><Users size={14} /><span>{text('Referred users', 'Taklif qilingan foydalanuvchilar', 'Приглашённые пользователи')}: <strong>{partner._count.referrals}</strong></span></span></div></div><span className={partner.active ? 'affiliate-active' : 'affiliate-paused'}>{partner.active ? text('Active', 'Faol', 'Активен') : text('Paused', 'To‘xtatilgan', 'Приостановлен')}</span></div>
      <div className="affiliate-owner-card-body">
      <CodeShare code={partner.code} />
      {canEditCodes && <PartnerCodeEditor partner={partner} onChanged={code => setData(value => value && ({ ...value, items: value.items.map(row => row.id === partner.id ? { ...row, code } : row) }))} />}
      <h4 className="affiliate-owner-finance-title"><WalletCards size={17} />{text('Earnings and balance', 'Daromad va balans', 'Начисления и баланс')}</h4><Balances summary={partner.summary} />
      <div className="affiliate-actions affiliate-owner-card-actions"><button type="button" disabled={busy} onClick={() => void toggle(partner)}>{partner.active ? <Pause size={15} /> : <Play size={15} />}{partner.active ? text('Pause code', 'Kodni to‘xtatish', 'Приостановить код') : text('Activate code', 'Kodni faollashtirish', 'Активировать код')}</button><button type="button" className="affiliate-owner-details-button" aria-expanded={selected === partner.id} aria-controls={`partner-details-${partner.id}`} onClick={() => setSelected(value => value === partner.id ? null : partner.id)}>{text('View people and purchases', 'Foydalanuvchi va xaridlarni ko‘rish', 'Посмотреть пользователей и покупки')}<ChevronDown size={16} /></button></div>
      {selected === partner.id && <div className="affiliate-owner-details" id={`partner-details-${partner.id}`}><WithdrawalProgress eligibility={partner.eligibility} /><PartnerTeam partnerId={partner.id} owner revision={reload + revision} /><AffiliateActivity key={partner.id} partnerId={partner.id} owner revision={reload + revision} onChanged={() => setReload(value => value + 1)} /></div>}
      </div>
    </article>)}{!data.items.length && <div className="affiliate-owner-state"><Users size={28} /><p className="affiliate-empty">{text('No partners yet. Add the first Gmail above.', 'Hali hamkorlar yo‘q. Yuqoridan birinchi Gmail manzilini qo‘shing.', 'Партнёров пока нет. Добавьте первый Gmail выше.')}</p></div>}</div>}
    <Pagination data={data} page={page} change={setPage} />
  </section>
}
