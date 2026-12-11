import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, Copy, Crown, Loader2, Plus, TicketPercent, Trash2 } from 'lucide-react'
import { ApiError, apiClient } from '@/lib/apiClient'
import { ownerText, type OwnerLanguage } from '@/i18n/owner'

type Promo = { key: string; code: string; kind: 'DISCOUNT' | 'PREMIUM'; percent: number | null; duration: string | null; active: boolean; createdAt: string; _count: { redemptions: number } }
type PromoPage = { items: Promo[]; total: number; page: number; pageSize: number }
const durations: Record<string, string> = { WEEK: '1 week', MONTH: '1 month', QUARTER: '3 months', UNLIMITED: 'Unlimited' }

export default function OwnerPromoCodes({ language, reload }: { language: OwnerLanguage; reload: number }) {
  const t = (key: string, params?: Record<string, string | number>) => ownerText(key, language, params)
  const [code, setCode] = useState('')
  const [percent, setPercent] = useState('')
  const [duration, setDuration] = useState('')
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [data, setData] = useState<PromoPage | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [copied, setCopied] = useState('')
  const submitting = useRef(false)
  useEffect(() => {
    let alive = true
    setData(null); setLoadError(false)
    void apiClient.get<PromoPage>(`/billing/owner/promo-codes?page=${page}`).then(result => {
      if (!alive) return
      const last = Math.max(1, Math.ceil(result.total / result.pageSize))
      if (page > last) setPage(last)
      else setData(result)
    }).catch(() => { if (alive) setLoadError(true) })
    return () => { alive = false }
  }, [page, revision, reload])
  const valid = code.replace(/_/g, '').length >= 3 && Boolean(percent || duration)
  const benefit = (promo: Pick<Promo, 'kind' | 'percent' | 'duration'>) => promo.kind === 'DISCOUNT'
    ? t('{percent}% discount', { percent: promo.percent ?? 0 }) : `${t(durations[promo.duration ?? ''] ?? '')} Premium`
  async function activate(event: FormEvent) {
    event.preventDefault()
    if (!valid || submitting.current) return
    submitting.current = true; setBusy('create'); setError(''); setNotice('')
    try {
      const result = await apiClient.post<Promo>('/billing/owner/promo-codes', percent
        ? { code, kind: 'DISCOUNT', percent: Number(percent) } : { code, kind: 'PREMIUM', duration })
      setNotice(t('{code} is active and ready to use.', { code: result.code }))
      setCode(''); setPage(1); setRevision(value => value + 1)
    } catch (error) {
      setError(t(error instanceof ApiError && error.code === 'PROMO_EXISTS' ? 'This code already exists. Choose another code.' : 'Could not activate the promo code. Try again.'))
    } finally { submitting.current = false; setBusy(null) }
  }
  async function toggle(promo: Promo) {
    if (submitting.current) return
    submitting.current = true; setBusy(promo.key); setError(''); setNotice('')
    try {
      await apiClient.patch(`/billing/owner/promo-codes/${encodeURIComponent(promo.code)}`, { active: !promo.active })
      setNotice(t(promo.active ? '{code} has been deactivated.' : '{code} is active and ready to use.', { code: promo.code }))
      setRevision(value => value + 1)
    } catch { setError(t('Could not update the promo code. Try again.')) }
    finally { submitting.current = false; setBusy(null) }
  }
  async function copyCode(code: string) {
    try { await navigator.clipboard.writeText(code); setCopied(code) }
    catch { setError(t('Could not copy the code.')) }
  }
  async function deleteCode(promo: Promo) {
    if (submitting.current) return
    submitting.current = true; setBusy(`delete:${promo.key}`); setError(''); setNotice('')
    try {
      await apiClient.delete(`/billing/owner/promo-codes/${encodeURIComponent(promo.code)}`)
      setNotice(t('{code} has been deleted.', { code: promo.code }))
      if (copied === promo.code) setCopied('')
      setRevision(value => value + 1)
    } catch { setError(t('Could not delete the promo code. Try again.')) }
    finally { submitting.current = false; setBusy(null) }
  }
  const dates = new Intl.DateTimeFormat(language === 'uz' ? 'uz-UZ' : language === 'ru' ? 'ru-RU' : 'en-US', { dateStyle: 'medium', timeZone: 'Asia/Tashkent' })
  const maxPage = Math.max(1, Math.ceil((data?.total ?? 0) / (data?.pageSize ?? 20)))
  return <section className="owner-promo-codes" aria-labelledby="owner-promo-title">
    <div className="owner-promo-heading">
      <span className="owner-promo-icon"><TicketPercent size={25} /></span>
      <div><p className="owner-eyebrow">{t('Owner dashboard')}</p><h2 id="owner-promo-title">{t('Promocode')}</h2><p>{t('Create a code. Choose a reward. Activate it instantly.')}</p></div>
    </div>
    <form className="owner-promo-form" onSubmit={event => void activate(event)}>
      <h3>{t('New promo code')}</h3>
      <p>{t('Choose a discount or free Premium access for each code.')}</p>
      <fieldset disabled={busy !== null} className="owner-promo-fields">
        <label className="owner-promo-code-field"><span>{t('Promo code')}</span><input name="code" aria-describedby="owner-promo-code-help" value={code} onChange={event => { setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 24)); setError(''); setNotice('') }} placeholder="IVYGOO2026" maxLength={24} autoComplete="off" autoCapitalize="characters" spellCheck={false} required /></label>
        <label><span><TicketPercent size={15} />{t('Discount')}</span><select name="percent" value={percent} onChange={event => { setPercent(event.target.value); if (event.target.value) setDuration('') }}><option value="">{t('Choose discount')}</option>{[10, 20, 30].map(value => <option key={value} value={value}>{value}%</option>)}</select></label>
        <label><span><Crown size={15} />{t('Premium duration')}</span><select name="duration" value={duration} onChange={event => { setDuration(event.target.value); if (event.target.value) setPercent('') }}><option value="">{t('Choose duration')}</option>{Object.entries(durations).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
      </fieldset>
      <p id="owner-promo-code-help" className="owner-promo-help">{t('3–24 letters, numbers or underscores. Codes are not case-sensitive.')}</p>
      <div className="owner-promo-form-footer"><p>{percent ? t('The discount applies at checkout.') : duration ? t('Premium starts when the user redeems the code. Each account can redeem it once.') : t('Select one reward to activate your code.')}</p><button type="submit" className="owner-promo-activate" disabled={!valid || busy !== null}>{busy === 'create' ? <Loader2 size={17} className="animate-spin" /> : <Plus size={17} />}{t(busy === 'create' ? 'Activating…' : 'Activate promo code')}</button></div>
    </form>
    {error && <p role="alert" className="owner-promo-message is-error">{error}</p>}
    {notice && <p role="status" className="owner-promo-message"><Check size={17} />{notice}</p>}
    <div className="owner-promo-list-heading"><h3>{t('Created promo codes')}{data && <span className="owner-count">{data.total}</span>}</h3><span>{t('Available immediately after activation')}</span></div>
    {loadError ? <p role="alert" className="owner-promo-empty">{t('Could not load promo codes.')} <button type="button" className="underline" onClick={() => setRevision(value => value + 1)}>{t('Retry')}</button></p> : !data ? <p role="status" className="owner-promo-empty">{t('Loading data…')}</p> : data.items.length === 0 ? <div className="owner-promo-empty"><TicketPercent size={28} /><strong>{t('No promo codes yet.')}</strong><p>{t('Your first code will appear here after activation.')}</p></div> : <div className="owner-promo-list">{data.items.map(promo => <article key={promo.key} className="owner-promo-row">
      <div className="owner-promo-name"><code>{promo.code}</code><small>{dates.format(new Date(promo.createdAt))}</small></div>
      <span className={`owner-promo-benefit ${promo.kind === 'PREMIUM' ? 'is-premium' : ''}`}>{promo.kind === 'DISCOUNT' ? <TicketPercent size={15} /> : <Crown size={15} />}{benefit(promo)}</span>
      <div className="owner-promo-state"><span className={`owner-presence ${promo.active ? 'is-online' : ''}`}>{t(promo.active ? 'Active' : 'Inactive')}</span>{promo.kind === 'PREMIUM' && <small>{t('{count} redemptions', { count: promo._count.redemptions })}</small>}</div>
      <div className="owner-promo-actions"><button type="button" className="owner-secondary" aria-label={t('Copy {code}', { code: promo.code })} onClick={() => void copyCode(promo.code)}>{copied === promo.code ? <Check size={16} /> : <Copy size={16} />}</button><button type="button" className="owner-secondary" disabled={busy !== null} onClick={() => void toggle(promo)}>{busy === promo.key ? <Loader2 size={15} className="animate-spin" /> : t(promo.active ? 'Deactivate' : 'Activate')}</button><button type="button" className="owner-secondary owner-promo-delete" aria-label={t('Delete {code}', { code: promo.code })} title={t('Delete promo code')} disabled={busy !== null} onClick={() => void deleteCode(promo)}>{busy === `delete:${promo.key}` ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}</button></div>
    </article>)}</div>}
    {maxPage > 1 && <div className="owner-promo-pagination"><button type="button" className="owner-secondary" disabled={!data || page <= 1} onClick={() => setPage(value => value - 1)}>{t('Previous')}</button><span>{page} / {maxPage}</span><button type="button" className="owner-secondary" disabled={!data || page >= maxPage} onClick={() => setPage(value => value + 1)}>{t('Next')}</button></div>}
  </section>
}
