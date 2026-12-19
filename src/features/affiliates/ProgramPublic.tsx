import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, ShieldCheck, Users, Wallet } from 'lucide-react'
import { BrandLogo } from '@/components/brand/BrandLogo'
import LanguageSelector from '@/components/layout/LanguageSelector'
import { useBillingText } from '@/features/billing/copy'
import { useAuthStore } from '@/store/authStore'
import { ApiError, apiClient } from '@/lib/apiClient'
import { PARTNER_TERMS_VERSION, clearPartnerInvitation, partnerInvitation } from './program'
import { EXAMPLE_PREMIUM_PRICE_MINOR, MAX_EXAMPLE_BUYERS, partnerEarningsExample } from './programExample'
import './program.css'

export function PublicFrame({ children }: { children: ReactNode }) {
  const t = useBillingText()
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (!hash) return
    const frame = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView?.({ behavior: 'instant' }))
    return () => cancelAnimationFrame(frame)
  }, [pathname, hash])
  return <div className="program-public"><header className="program-public-nav"><Link to="/" aria-label="IvyGoo"><BrandLogo height={40} /></Link><nav aria-label={t('Site information', 'Sayt ma’lumotlari', 'Информация о сайте')}><Link to="/about">{t('About IvyGoo', 'IvyGoo haqida', 'Об IvyGoo')}</Link><Link to="/partners">{t('Partnership', 'Hamkorlik', 'Партнёрство')}</Link><Link to="/premium">{t('Plans', 'Tariflar', 'Тарифы')}</Link></nav><LanguageSelector /></header>{children}<footer className="program-public-footer"><Link to="/about#ai">{t('AI and your data', 'AI va ma’lumotlaringiz', 'AI и ваши данные')}</Link><Link to="/partners#rules">{t('Partner rules', 'Hamkorlik qoidalari', 'Правила партнёрства')}</Link><a href="https://t.me/nishonboyev7" target="_blank" rel="noopener noreferrer">{t('Contact support', 'Yordam bilan bog‘lanish', 'Связаться с поддержкой')}</a><Link to="/privacy">{t('Your data', 'Ma’lumotlaringiz', 'Ваши данные')}</Link><Link to="/terms">{t('Terms of use', 'Foydalanish qoidalari', 'Правила использования')}</Link><small>© {new Date().getFullYear()} IvyGoo</small></footer></div>
}

export function ProgramExample({ compact = false }: { compact?: boolean }) {
  const t = useBillingText()
  const [countInput, setCountInput] = useState('10')
  const calculation = partnerEarningsExample(Number(countInput))
  const { buyers, paidPerBuyer, earnedPerBuyer, bonusPerBuyer, paidTotal, earnedTotal, bonusTotal } = calculation
  const money = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100)
  const sliderId = compact ? 'program-example-compact' : 'program-example'
  const countId = `${sliderId}-count`
  return <div className={`program-receipt ${compact ? 'is-compact' : ''}`}>
    <div className="program-receipt-title"><Wallet size={20} /><h3>{t('Calculate your Premium earnings', 'Premium daromadingizni hisoblang', 'Рассчитайте доход от Premium')}</h3></div>
    <div className="program-buyer-control"><label htmlFor={countId}>{t('Premium buyers', 'Premium xaridorlari soni', 'Количество покупателей Premium')}</label>
      <input id={countId} type="number" inputMode="numeric" min={0} max={MAX_EXAMPLE_BUYERS} step={1} value={countInput}
        onChange={event => setCountInput(event.target.value === '' ? '' : String(partnerEarningsExample(Number(event.target.value)).buyers))}
        onBlur={() => setCountInput(String(buyers))} />
    </div>
    <input id={sliderId} aria-label={t('Adjust the number of Premium buyers', 'Premium xaridorlari sonini surib tanlash', 'Выберите количество покупателей Premium')} type="range" min={0} max={MAX_EXAMPLE_BUYERS} step={1} value={buyers} onChange={event => setCountInput(event.target.value)} />
    <div className="program-buyer-range" aria-hidden="true"><span>0</span><span>{MAX_EXAMPLE_BUYERS.toLocaleString('en-US')}</span></div>
    <dl><div><dt>{t('Premium per buyer (example)', 'Bir xaridor uchun Premium (misol)', 'Premium на покупателя (пример)')}</dt><dd>{money(EXAMPLE_PREMIUM_PRICE_MINOR)}</dd></div>
      <div><dt>{t('Buyer discount', 'Xaridor chegirmasi', 'Скидка покупателю')}</dt><dd>−20%</dd></div>
      <div><dt>{t('Each buyer pays', 'Har bir xaridor to‘laydi', 'Каждый покупатель платит')}</dt><dd>{money(paidPerBuyer)}</dd></div>
      <div className="program-receipt-total"><dt>{t('Total paid by buyers', 'Xaridorlarning jami to‘lovi', 'Общая сумма покупок')}<small>{buyers} × {money(paidPerBuyer)}</small></dt><dd>{money(paidTotal)}</dd></div>
      <div className="program-receipt-earning"><dt>{t('You earn in total', 'Sizga jami hisoblanadi', 'Ваш общий доход')} <span>20%</span><small>{buyers} × {money(earnedPerBuyer)}</small></dt><dd aria-live="polite" aria-atomic="true">{money(earnedTotal)}</dd></div>
      <div className="program-receipt-bonus"><dt>{t('Your inviter receives', 'Sizni taklif qilgan hamkor oladi', 'Ваш пригласивший получает')} <span>10%</span><small>{buyers} × {money(bonusPerBuyer)}</small></dt><dd>{money(bonusTotal)}</dd></div>
    </dl>
    <p>{t('Example based on a $6 monthly Premium plan. The actual price is shown at checkout. Only confirmed payments earn commission; each purchase is rounded down to cents. IvyGoo pays the inviter bonus separately.', 'Misol uchun oylik Premium narxi $6 deb olingan. Haqiqiy narx to‘lov oynasida ko‘rsatiladi. Faqat tasdiqlangan to‘lovlar daromad beradi; har bir xarid ulushi sentgacha pastga yaxlitlanadi. Taklif bonusini IvyGoo qo‘shimcha hisoblaydi.', 'Пример для месячного Premium за $6. Актуальная цена указана при оплате. Доход начисляется за подтверждённые платежи с округлением каждого начисления вниз до цента. Бонус пригласившему IvyGoo выплачивает отдельно.')}</p>
  </div>
}

export function ProgramLandingSection() {
  const t = useBillingText()
  return <section id="partners" data-lx-screen={t('Partnership', 'Hamkorlik', 'Партнёрство')} className="lx-screen program-landing">
    <div className="program-landing-copy"><Users size={30} /><h2>{t('Share IvyGoo. Earn from confirmed purchases.', 'IvyGoo’ni tavsiya qiling. Tasdiqlangan xaridlardan ulush oling.', 'Рекомендуйте IvyGoo и получайте комиссию с покупок.')}</h2><p>{t('Join with your Gmail, get your own code and see every commission in your partner dashboard.', 'Gmail bilan qo‘shiling, shaxsiy kodingizni oling va komissiyalarni hamkor kabinetida kuzating.', 'Присоединяйтесь через Gmail, получите свой код и следите за начислениями в кабинете.')}</p><div className="program-inline-rates"><span><strong>20%</strong>{t('Buyer discount', 'Xaridorga chegirma', 'Скидка покупателю')}</span><span><strong>20%</strong>{t('Your sales commission', 'Sizga savdo ulushi', 'Ваша комиссия')}</span><span><strong>10%</strong>{t('Direct partner bonus', 'Bevosita hamkor bonusi', 'Бонус за прямого партнёра')}</span></div><Link className="program-primary" to="/partners">{t('Explore the partner program', 'Hamkorlik bilan tanishish', 'Открыть партнёрскую программу')}<ArrowRight size={18} /></Link></div><ProgramExample compact />
  </section>
}

export default function PartnerProgram() {
  const t = useBillingText(), location = useLocation(), navigate = useNavigate()
  const user = useAuthStore(s => s.user)
  const [sponsor, setSponsor] = useState(() => partnerInvitation(location.search))
  const [accepted, setAccepted] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('')
  useEffect(() => { setSponsor(partnerInvitation(location.search)) }, [location.search])
  const title = t('IvyGoo partner program', 'IvyGoo hamkorlik dasturi', 'Партнёрская программа IvyGoo')
  useEffect(() => { const old = document.title; document.title = title; return () => { document.title = old } }, [title])
  async function join(event: FormEvent) {
    event.preventDefault()
    if (busy || !accepted) return
    if (!user) { navigate('/register', { state: { from: { pathname: '/partners', search: sponsor ? `?via=${sponsor}` : '', hash: '#join' } } }); return }
    setBusy(true); setError('')
    try {
      await apiClient.post('/billing/affiliates/join', { accepted: true, termsVersion: PARTNER_TERMS_VERSION, ...(sponsor ? { sponsorCode: sponsor } : {}) })
      clearPartnerInvitation(); navigate('/partner')
    } catch (cause) {
      setError(cause instanceof ApiError && cause.code === 'INVALID_SPONSOR' ? t('This invitation is inactive. You can join independently below.', 'Bu taklif faol emas. Quyidan mustaqil qo‘shilishingiz mumkin.', 'Приглашение неактивно. Вы можете присоединиться самостоятельно.') : cause instanceof ApiError && cause.code === 'SELF_REFERRAL' ? t('You cannot use your own partner invitation.', 'O‘zingizning hamkorlik taklifingizdan foydalana olmaysiz.', 'Нельзя использовать собственное приглашение.') : t('Could not join. Your account is unchanged. Please retry.', 'Qo‘shilish amalga oshmadi. Hisobingiz saqlangan. Qayta urining.', 'Не удалось присоединиться. Попробуйте ещё раз.'))
    } finally { setBusy(false) }
  }
  const rules = [
    [t('Join independently', 'Mustaqil qo‘shiling', 'Присоединяйтесь самостоятельно'), t('Joining is free. An invitation or a paid plan is not required.', 'Qo‘shilish bepul. Taklif va pullik tarif talab qilinmaydi.', 'Участие бесплатно. Приглашение и платный тариф не обязательны.')],
    [t('Share the right link', 'Kerakli havolani ulashing', 'Делитесь нужной ссылкой'), t('Use the buyer link for a discount and the partner link for someone who wants to join the program.', 'Chegirma uchun xaridor havolasini, hamkor bo‘lishni istaganlar uchun hamkorlik havolasini ulashing.', 'Ссылка покупателя даёт скидку, партнёрская ссылка приглашает в программу.')],
    [t('Track confirmed sales', 'Tasdiqlangan savdoni kuzating', 'Следите за подтверждёнными продажами'), t('A signup alone earns nothing. Your commission is 20% of the actual amount paid.', 'Ro‘yxatdan o‘tishning o‘zi daromad bermaydi. Komissiya haqiqiy to‘langan summaning 20%i.', 'Регистрация сама по себе не приносит доход. Комиссия — 20% фактической оплаты.')],
  ]
  return <PublicFrame><main className="program-main"><Link to="/" className="program-back"><ArrowLeft size={16} />{t('Home', 'Bosh sahifa', 'Главная')}</Link><section className="program-hero"><div><h1>{t('Recommend the tools you study with.', 'O‘zingiz foydalanadigan platformani tavsiya qiling.', 'Рекомендуйте платформу, на которой учитесь.')}</h1><p>{t('Your buyers save 20%. You earn 20% of confirmed payments. Invite a partner and receive 10% of their direct sales commission.', 'Xaridoringiz 20% tejaydi. Siz tasdiqlangan to‘lovdan 20% olasiz. Hamkor taklif qilsangiz, uning bevosita savdo komissiyasidan 10% bonus olasiz.', 'Покупатели экономят 20%, вы получаете 20% подтверждённой оплаты. За приглашённого партнёра начисляется 10% его комиссии от личных продаж.')}</p><a href="#join" className="program-primary">{t('Become a partner', 'Hamkor bo‘lish', 'Стать партнёром')}<ArrowRight size={18} /></a><small>{t('Free to join. Earnings depend on actual purchases.', 'Qo‘shilish bepul. Daromad haqiqiy xaridlarga bog‘liq.', 'Участие бесплатно. Доход зависит от реальных покупок.')}</small></div><ProgramExample /></section>
    <section className="program-steps">{rules.map(([title, body], i) => <article key={title}><span>{i + 1}</span><h2>{title}</h2><p>{body}</p></article>)}</section>
    <section id="rules" className="program-rules"><div><h2>{t('One direct connection. A clear bonus.', 'Bevosita taklif. Aniq bonus.', 'Прямое приглашение. Понятный бонус.')}</h2><p>{t('If you invite B and B invites C, you receive a bonus only from B’s own sales. You receive nothing from C’s sales or B’s partner bonuses.', 'Siz B’ni, B esa C’ni taklif qilsa, siz faqat B’ning o‘z savdosidan bonus olasiz. C’ning savdosi va B’ning hamkorlik bonuslari sizga qo‘shilmaydi.', 'Если вы пригласили B, а B пригласил C, вы получаете бонус только от личных продаж B. Продажи C и партнёрские бонусы B вам не начисляются.')}</p><div className="program-chain" aria-label={t('You invite B, B invites C. Only B’s direct sales earn you a bonus.', 'Siz B’ni, B C’ni taklif qiladi. Sizga faqat B’ning o‘z savdosidan bonus keladi.', 'Вы пригласили B, B пригласил C. Вам начисляется бонус только с личных продаж B.')}><span>{t('You', 'Siz', 'Вы')}</span><ArrowRight /><span>B</span><ArrowRight /><span>C</span></div></div><div><h2>{t('Withdraw after 5 unique buyers', '5 ta alohida xaridordan so‘ng yechish', 'Вывод после 5 уникальных покупателей')}</h2><p>{t('Your own buyers and buyers from your directly invited partners count together. The same buyer counts once. Unpaid and reversed purchases do not count.', 'O‘z xaridorlaringiz va bevosita taklif qilgan hamkorlaringizning xaridorlari birgalikda sanaladi. Bir xaridor bir marta hisoblanadi. To‘lanmagan va qaytarilgan xaridlar hisobga kirmaydi.', 'Учитываются ваши покупатели и покупатели личных продаж ваших прямых партнёров. Один покупатель считается один раз. Неоплаченные и отменённые покупки не учитываются.')}</p><p className="program-rule-note">{t('Card payouts also require a connected payout service. Until then, confirmed earnings remain in your balance.', 'Kartaga o‘tkazish uchun payout xizmati ham ulangan bo‘lishi kerak. Ungacha tasdiqlangan daromad balansda saqlanadi.', 'Для перевода на карту нужен подключённый сервис выплат. До подключения начисления сохраняются на балансе.')}</p></div></section>
    <section id="join" className="program-join"><div><ShieldCheck size={26} /><h2>{t('Your next step', 'Keyingi qadamingiz', 'Ваш следующий шаг')}</h2><p>{t('Use your existing IvyGoo account or verify your Gmail to create one. Your learning progress stays in the same account.', 'Mavjud IvyGoo hisobingizdan foydalaning yoki Gmail’ni tasdiqlab hisob oching. O‘qish natijalaringiz shu hisobda saqlanadi.', 'Используйте существующий аккаунт или подтвердите Gmail для регистрации. Учебные результаты остаются в том же аккаунте.')}</p></div><form onSubmit={event => void join(event)}>
      {sponsor && <p className="program-invitation">{t('Partner invitation', 'Hamkorlik taklifi', 'Приглашение партнёра')}: <code>{sponsor}</code><button type="button" onClick={() => { clearPartnerInvitation(); setSponsor(''); navigate('/partners#join', { replace: true }) }}>{t('Join independently', 'Mustaqil qo‘shilish', 'Присоединиться самостоятельно')}</button></p>}
      {user && <p className="program-signed-in"><CheckCircle2 size={17} />{user.email}</p>}
      <p className="program-sharing-note">{t('Your inviter can see your name, join date, sales counts and direct sales earnings. Buyer contact details stay private.', 'Taklif qiluvchingiz ismingiz, qo‘shilgan sana, savdolar soni va o‘z savdo daromadingizni ko‘radi. Xaridorlarning aloqa ma’lumotlari ko‘rsatilmaydi.', 'Пригласивший видит ваше имя, дату вступления, количество продаж и доход от личных продаж. Контактные данные покупателей не раскрываются.')}</p>
      <label className="program-consent"><input type="checkbox" required checked={accepted} onChange={event => setAccepted(event.target.checked)} /><span>{t('I accept the partner rules above and understand the 5-buyer withdrawal requirement.', 'Yuqoridagi hamkorlik qoidalarini va pul yechish uchun 5 ta xaridor shartini qabul qilaman.', 'Я принимаю правила программы и условие 5 покупателей для вывода.')}</span></label>
      <button type="submit" className="program-primary" disabled={busy}>{busy ? t('Joining…', 'Qo‘shilmoqda…', 'Подключение…') : user ? t('Open my partner dashboard', 'Hamkor kabinetimni ochish', 'Открыть мой кабинет') : t('Continue with Gmail', 'Gmail bilan davom etish', 'Продолжить через Gmail')}<ArrowRight size={18} /></button>
      {error && <p role="alert" className="program-error">{error}</p>}<small>{t('Rules version', 'Qoidalar versiyasi', 'Версия правил')}: {PARTNER_TERMS_VERSION}</small>
    </form></section>
    <section className="program-faq"><h2>{t('Before you share', 'Taklif qilishdan oldin', 'Перед приглашением')}</h2>{[
      [t('Do I need to buy a plan?', 'Tarif sotib olishim kerakmi?', 'Нужно ли покупать тариф?'), t('Joining the partner program is free and does not require buying a plan.', 'Hamkorlik dasturiga qo‘shilish bepul, tarif sotib olish talab qilinmaydi.', 'Участие в программе бесплатно, покупка тарифа не требуется.')],
      [t('Can my inviter change?', 'Taklif qiluvchini almashtirish mumkinmi?', 'Можно ли изменить пригласившего?'), t('Your inviter is fixed when you first join. Later links do not replace that connection.', 'Taklif qiluvchi dasturga birinchi qo‘shilganda belgilanadi. Keyingi havolalar uni almashtirmaydi.', 'Пригласивший фиксируется при первом вступлении. Другие ссылки его не заменяют.')],
      [t('What happens to returned payments?', 'Qaytarilgan to‘lovda nima bo‘ladi?', 'Что происходит при возврате?'), t('The related sales commission and inviter bonus are reversed when a confirmed refund is recorded.', 'Tasdiqlangan qaytarish qayd etilganda tegishli savdo komissiyasi va taklif bonusi bekor qilinadi.', 'При фиксации подтверждённого возврата комиссия и связанный бонус отменяются.')],
    ].map(([q,a]) => <details key={q}><summary>{q}<ChevronDown size={17} /></summary><p>{a}</p></details>)}</section>
  </main></PublicFrame>
}
