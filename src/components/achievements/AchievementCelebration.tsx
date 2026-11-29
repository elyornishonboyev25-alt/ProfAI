import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import { useEffect, useMemo, useRef } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Share2, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useCelebrationStore } from '@/store/celebrationStore'
import { useToastStore } from '@/store/toastStore'
import { useMotionPreferences } from '@/hooks/useMotionPreferences'
import { playAchievementFanfare } from '@/utils/sound'
import SkillBadge from './SkillBadge'
import { TRACK_META, TIER_NAME, formatAchievementScore, nextAchievementThreshold, tierForAchievement } from './badgeMeta'

const COLORS = ['#e2e8f0', 'rgb(var(--ivy-primary-500-rgb)/1)', '#ffffff', '#aeb9cc']
const GLOW: Record<number, string> = { 6: '#d8a178', 7: '#e8bd65', 8: '#cbd3df', 9: '#a8dce8' }

export default function AchievementCelebration() {
  const { c: uiCopy } = useCopy()
  const current = useCelebrationStore((state) => state.current)
  const dismiss = useCelebrationStore((state) => state.dismiss)
  const pushToast = useToastStore((state) => state.pushToast)
  const navigate = useNavigate()
  const { minimalMotion } = useMotionPreferences()
  const dialogRef = useRef<HTMLElement>(null)

  useEffect(() => { if (current) playAchievementFanfare() }, [current])
  useEffect(() => {
    if (!current) return
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss()
      if (event.key !== 'Tab') return
      const controls = dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
      if (!controls?.length) return
      const first = controls[0]
      const last = controls[controls.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [current, dismiss])

  const confetti = useMemo(() => Array.from({ length: minimalMotion ? 0 : 38 }, (_, id) => ({
    id, x: Math.round((Math.random() - .5) * 690), rotate: Math.round(Math.random() * 620 - 310),
    delay: Math.random() * .6, duration: 1.7 + Math.random() * 1.5, color: COLORS[id % COLORS.length],
  })), [current?.id, minimalMotion])

  if (!current) return null
  const meta = TRACK_META[current.track]
  const tier = tierForAchievement(current.track, current.band) ?? 7
  const next = nextAchievementThreshold(current.track, tier)
  const start = tier === 7 ? (meta.group === 'IELTS' ? 7 : current.track === 'SAT_OVERALL' ? 1400 : 700)
    : tier === 8 ? (meta.group === 'IELTS' ? 8 : current.track === 'SAT_OVERALL' ? 1550 : 750)
      : current.band
  const progress = next ? Math.min(100, Math.max(0, (current.band - start) / (next - start) * 100)) : 100
  const gap = next === null ? 0 : Math.max(0, next - current.band)

  const share = async () => {
    const message = `I unlocked ${meta.title} · Tier ${tier} with ${meta.group === 'IELTS' ? 'band' : 'score'} ${formatAchievementScore(current.track, current.band)} on Ivygoo.`
    try {
      if (navigator.share) await navigator.share({ title: 'Ivygoo Achievement', text: message, url: window.location.origin })
      else {
        await navigator.clipboard.writeText(`${message} ${window.location.origin}`)
        pushToast({ type: 'success', title: 'Copied', message: 'Achievement link is ready to share.' })
      }
    } catch { /* Native share may be dismissed. */ }
  }

  return (
    <AnimatePresence>
      <motion.div key={current.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="fixed inset-0 z-[300] flex items-center justify-center overflow-y-auto bg-[#161b28]/65 p-3 backdrop-blur-md sm:p-5"
        onClick={dismiss}>
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {confetti.map((piece) => <motion.span key={piece.id} className="absolute left-1/2 top-0 h-2 w-3 rounded-sm"
            style={{ background: piece.color }} initial={{ x: piece.x, y: -20, opacity: 0, rotate: 0 }}
            animate={{ y: '95vh', opacity: [0, 1, 1, 0], rotate: piece.rotate }}
            transition={{ delay: piece.delay, duration: piece.duration, ease: 'easeIn' }} />)}
        </div>
        <motion.section ref={dialogRef} role="dialog" aria-modal="true" aria-label={uiCopy("{{value1}} achievement unlocked", { value1: String(meta.title) })}
          initial={minimalMotion ? { opacity: 0 } : { opacity: 0, scale: .83, y: 25 }}
          animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: .94 }}
          transition={{ type: 'spring', stiffness: 230, damping: 22 }} onClick={(event) => event.stopPropagation()}
          className="achievement-dialog relative my-auto w-full max-w-[600px] overflow-hidden rounded-[2rem] border border-white/65 px-5 pb-7 pt-8 text-center text-white sm:px-11">
          <div style={{ backgroundColor: GLOW[tier] }} className="pointer-events-none absolute left-1/2 top-28 h-72 w-72 -translate-x-1/2 rounded-full opacity-30 blur-[65px]" />
          <button type="button" onClick={dismiss} aria-label={uiCopy("Close achievement")} className="absolute right-4 top-4 z-10 rounded-full border border-white/30 bg-white/10 p-2 text-white/80 transition hover:bg-white/20 hover:text-white"><X className="h-4 w-4" /></button>
          <p className="relative text-[11px] font-bold uppercase tracking-[.28em] text-white/85"><UiText text={"Ivygoo Honors"} /></p>
          <h2 className="relative mt-2 text-[clamp(1.8rem,5.5vw,3rem)] font-black leading-tight tracking-[-.05em] drop-shadow-[0_3px_12px_rgba(0,0,0,.3)]"><UiText text={"Achievement Unlocked!"} /></h2>
          <motion.div className="relative mx-auto mt-1 flex justify-center drop-shadow-[0_18px_22px_rgba(0,0,0,.32)]"
            initial={minimalMotion ? undefined : { scale: .5, rotate: -15 }} animate={{ scale: 1, rotate: 0 }}
            transition={{ delay: .16, type: 'spring', stiffness: 170, damping: 15 }}>
            <SkillBadge track={current.track} band={current.band} size={250} />
          </motion.div>
          <p className="relative mt-1 text-xl font-extrabold tracking-tight"><UiText text={meta.title} /></p>
          <p className="relative mt-1 text-xs font-semibold text-white/85">{TIER_NAME[tier]} <UiText text={"medal · Tier"} /> {tier} · <UiText text={meta.label} /></p>
          <p className="relative mt-3 text-3xl font-black tracking-tight">{formatAchievementScore(current.track, current.band)} <span className="text-sm font-semibold tracking-normal text-white/80">{meta.group === 'IELTS' ? <UiText text={"band"} /> : <UiText text={"score"} />}</span></p>
          <div className="relative mx-auto mt-6 max-w-md">
            <div className="flex items-center justify-between gap-3 text-xs font-semibold text-white/85">
              <span>{next === null ? <UiText text={"Highest tier achieved"} /> : <UiText text={"Progress to Tier {{value1}}"} values={{ value1: String(tier + 1) }} />}</span>
              <span>{next === null ? <UiText text={"Complete"} /> : <UiText text={"{{value1}} target"} values={{ value1: String(formatAchievementScore(current.track, next)) }} />}</span>
            </div>
            <div className="mt-2 h-3 overflow-hidden rounded-full border border-white/45 bg-white/30 shadow-inner">
              <motion.div initial={{ width: 0 }} animate={{ width: `${progress}%` }} transition={{ delay: .5, duration: .8 }}
                className="h-full rounded-full bg-[linear-gradient(90deg,rgb(var(--ivy-primary-700-rgb)/1),rgb(var(--ivy-primary-500-rgb)/1),rgb(var(--ivy-primary-300-rgb)/1))] shadow-[0_0_12px_rgb(var(--ivy-primary-400-rgb)/0.6)]" />
            </div>
            <p className="mt-2 text-sm text-white/85">{next === null ? <UiText text={"You reached the highest honor for this exam."} /> : <UiText text={"{{value1}} more {{value2}} to Tier {{value3}}"} values={{ value1: String(formatAchievementScore(current.track, gap)), value2: String(meta.group === 'IELTS' ? 'band points' : 'points'), value3: String(tier + 1) }} />}</p>
          </div>
          <div className="relative mt-7 grid gap-3 sm:grid-cols-2">
            <button type="button" onClick={() => { dismiss(); navigate('/account#achievements') }}
              className="achievement-btn">
              <UiText text={"View collection"} /> <ArrowRight className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => void share()}
              className="achievement-btn achievement-btn--red">
              <Share2 className="h-4 w-4" /> <UiText text={"Share"} />
            </button>
          </div>
        </motion.section>
      </motion.div>
    </AnimatePresence>
  )
}
