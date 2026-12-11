import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, CalendarDays, X } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { useAiAssistantStore } from '@/store/aiAssistantStore'
import { DECEMBER_PREDICTION_CAMPAIGN, DECEMBER_PREDICTION_END, decemberPredictionInvitationActive } from './decemberPrediction'
import '@/features/productRelease/nova-release.css'

const dismissed = new Set<string>()
const storageKey = (owner: string) => `ivygoo:${DECEMBER_PREDICTION_CAMPAIGN}:${owner}:dismissed`
function hasDismissed(owner: string) {
  try { if (localStorage.getItem(storageKey(owner)) === '1') return true } catch { /* Memory still scopes this visit. */ }
  return dismissed.has(owner)
}

const copy = {
  en: { title: 'Your December SAT challenge', body: 'Try December Prediction 1, 2 and 3: three demanding practice mocks with worked explanations.', action: 'Explore the three mocks', close: 'Dismiss December SAT recommendation' },
  uz: { title: 'Dekabrdagi SAT uchun tayyorgarlik', body: 'December Prediction 1, 2 va 3: murakkab savollar va yechim izohlari bilan uchta mockni sinab ko‘ring.', action: 'Uchta mockni ko‘rish', close: 'December SAT tavsiyasini yopish' },
  ru: { title: 'Подготовка к декабрьскому SAT', body: 'Попробуйте December Prediction 1, 2 и 3: три сложных пробных теста с объяснениями решений.', action: 'Посмотреть три теста', close: 'Закрыть рекомендацию December SAT' },
}

/** A nonmodal invitation for both new and existing authenticated accounts. */
export default function DecemberPredictionInvitation({ enabled }: { enabled: boolean }) {
  const owner = useAuthStore(state => state.user?.id)
  const hydrated = useAuthStore(state => state.hydrated)
  const authenticated = useAuthStore(state => Boolean(state.accessToken))
  const talkOpen = useAiAssistantStore(state => state.talkOpen)
  const sending = useAiAssistantStore(state => state.isSending)
  const examActive = useAiAssistantStore(state => state.isExamModeActive)
  const [visibleOwner, setVisibleOwner] = useState<string | null>(null)
  const [active, setActive] = useState(() => decemberPredictionInvitationActive())
  const { i18n } = useTranslation()
  const text = copy[(i18n.resolvedLanguage ?? i18n.language ?? 'en').slice(0, 2) as keyof typeof copy] ?? copy.en
  const navigate = useNavigate()
  const allowed = enabled && hydrated && authenticated && !talkOpen && !sending && !examActive && active
  const close = useCallback(() => {
    if (owner) {
      dismissed.add(owner)
      try { localStorage.setItem(storageKey(owner), '1') } catch { /* Avoid repeating within this visit. */ }
    }
    setVisibleOwner(null)
  }, [owner])

  useEffect(() => {
    const update = () => setActive(decemberPredictionInvitationActive())
    const timer = window.setInterval(update, 30_000)
    // Close at the exact deadline, even when the learner keeps the tab open.
    const remaining = DECEMBER_PREDICTION_END - Date.now()
    const expiry = remaining > 0 && remaining < 2_147_483_647 ? window.setTimeout(update, remaining) : undefined
    document.addEventListener('visibilitychange', update)
    window.addEventListener('focus', update)
    return () => { window.clearInterval(timer); window.clearTimeout(expiry); document.removeEventListener('visibilitychange', update); window.removeEventListener('focus', update) }
  }, [])

  useEffect(() => {
    setVisibleOwner(null)
    if (!allowed || !owner || hasDismissed(owner)) return
    let timer = 0
    let cancelled = false
    const show = () => {
      if (cancelled || hasDismissed(owner) || !decemberPredictionInvitationActive() || useAuthStore.getState().user?.id !== owner) return
      const occupied = document.hidden || document.querySelector('[role="dialog"], [role="alertdialog"], dialog[open]') ||
        document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')
      if (occupied) { timer = window.setTimeout(show, 1000); return }
      setVisibleOwner(owner)
    }
    timer = window.setTimeout(show, 2500)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [allowed, owner])

  if (!allowed || !owner || visibleOwner !== owner) return null
  return <aside role="region" aria-labelledby="december-prediction-invitation-title" className="nova-release-card !fixed bottom-5 right-4 z-[150] !m-0 !w-[calc(100%-2rem)] !max-w-sm !p-6 !text-left" data-december-prediction-invitation>
    <button type="button" className="nova-release-close" aria-label={text.close} onClick={close}><X size={18} /></button>
    <CalendarDays size={28} className="mb-4 text-ivy-700" aria-hidden="true" />
    <h2 id="december-prediction-invitation-title" className="!mb-3 !max-w-none !pr-8 !text-xl">{text.title}</h2>
    <p className="mb-5 text-sm leading-relaxed text-slate-600" aria-live="polite">{text.body}</p>
    <button type="button" className="nova-release-action" onClick={() => { close(); navigate('/sat/mocks?collection=december-prediction#december-predictions') }}>{text.action}<ArrowUpRight size={18} aria-hidden="true" /></button>
  </aside>
}
