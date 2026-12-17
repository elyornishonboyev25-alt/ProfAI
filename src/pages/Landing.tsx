import UiText from '@/components/common/UiText'
import { BrandLogo } from '@/components/brand/BrandLogo'
import DeviceShowcase from '@/components/landing/DeviceShowcase'
import catalogStats from '@/components/landing/catalogStats.json'
import { SilverIeltsObject, SilverSatObject } from '@/components/landing/SilverObjects'
import LandingPlans from '@/features/billing/LandingPlans'
import { type CSSProperties, type ReactNode, type Ref, useEffect, useRef, useState, useCallback } from 'react'
import { motion, useInView, useMotionValue, useReducedMotion, useSpring } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, ArrowUpRight, Check, ChevronDown, Flame, Menu, Send, ShieldCheck, Sparkles, Target, X } from 'lucide-react'
import LanguageSelector from '@/components/layout/LanguageSelector'
import GoogleOneTap from '@/components/auth/GoogleOneTap'
import Testimonials from '@/components/landing/Testimonials'
import { tourFeatures, type Copy, type TourFeature } from '@/components/landing/productTour'
import { useCopy } from '@/i18n/interface'
import { useLandingTour } from '@/hooks/useLandingTour'
import '@/styles/landing-arena.css'
import '@/styles/landing-showcase.css'
import '@/styles/landing-presentation.css'
import { ProgramLandingSection } from '@/features/affiliates/ProgramPublic'

const SUPPORT_TELEGRAM = 'https://t.me/nishonboyev7'
const EASE = [0.22, 1, 0.36, 1] as const
const faqs = [
  { question: 'Can I prepare for both IELTS and SAT?', answer: 'Yes. Both exam arenas live in one account, with practice, full tests, results and review.' },
  { question: 'Is Ivygoo free to use?', answer: 'Yes. The Free plan is $0 forever, with monthly IELTS, SAT and AI allowances. Pro is $5.99/month and Max is $11.99/month for more tests, mocks and AI feedback. Classes require a paid plan. Saved results and vocabulary stay available.' },
  { question: 'Does Ivygoo support IELTS General Training?', answer: 'Yes. IELTS Academic and General Training preparation are both available.' },
  { question: 'Does Ivygoo submit university applications?', answer: 'No. Ivygoo helps you prepare and organize your plan. You submit applications through each university’s official process.' },
]
const insideStats: { value: number; suffix?: string; label: Copy }[] = [
  { value: catalogStats.ieltsFullMocks, label: ['IELTS full mock exams', 'IELTS to‘liq mock imtihonlari', 'полных пробных IELTS'] },
  { value: catalogStats.satFullMocks, label: ['Digital SAT full mocks', 'Digital SAT to‘liq mocklari', 'полных пробных Digital SAT'] },
  { value: catalogStats.vocabularyTerms, label: ['unique IELTS & SAT words', 'takrorlanmas IELTS va SAT so‘zlari', 'уникальных слов IELTS и SAT'] },
  { value: catalogStats.universities, label: ['universities to explore', 'o‘rganish uchun universitetlar', 'университетов в каталоге'] },
  { value: catalogStats.podcastEpisodes, label: ['English podcast episodes', 'inglizcha podkast epizodlari', 'эпизодов подкастов'] },
  { value: catalogStats.admissionLessons, label: ['study-abroad lessons', 'xorijda o‘qish darslari', 'уроков о поступлении'] },
]

function useLandingText() {
  const { i18n } = useTranslation()
  const language = (i18n.resolvedLanguage ?? i18n.language ?? 'en').slice(0, 2)
  const index = language === 'uz' ? 1 : language === 'ru' ? 2 : 0
  return (copy: Copy) => copy[index]
}

/** One full-viewport chapter. The page pages between these on larger screens. */
function Screen({ id, label, className = '', children, sectionRef, style }: { id: string; label: string; className?: string; children: ReactNode; sectionRef?: Ref<HTMLElement>; style?: CSSProperties }) {
  return <section ref={sectionRef} id={id} data-lx-screen={label} className={`lx-screen ${className}`} style={style}>{children}</section>
}

function BrowserFrame({ src, alt, address, className = '', children, eager = false, style }: { src: string; alt: string; address: string; className?: string; children?: ReactNode; eager?: boolean; style?: CSSProperties }) {
  return <div className={`lx-browser ${className}`} style={style}>
    <div className="lx-browser-bar" aria-hidden="true"><span /><span /><span /><em>{address}</em></div>
    <div className="lx-browser-view">
      <img src={src} alt={alt} width={1800} height={1125} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} />
      {children}
    </div>
  </div>
}

function Hero({ onExplore }: { onExplore: () => void }) {
  const t = useLandingText()
  return <Screen id="top" label={t(['Home', 'Bosh sahifa', 'Главная'])} className="lx-hero">
    <h1 className="sr-only">BUT WHY?</h1>
    <picture className="lx-hero-scene">
      <source media="(max-width: 640px)" srcSet="/assets/landing/but-why-winter-mobile.jpg" width={941} height={1672} />
      <img
        src="/assets/landing/but-why-winter-hero.jpg"
        alt={t([
          'BUT WHY? Huge ice letters stand in the snow as a lone penguin walks through a freezing Antarctic storm toward the IvyGoo logo beyond the mountains.',
          'BUT WHY? Qor ustidagi ulkan muz harflari yonidan yolg‘iz pengvin qahraton bo‘ronda tog‘lar ortidagi IvyGoo logosi tomon yurmoqda.',
          'BUT WHY? Огромные ледяные буквы стоят в снегу, а одинокий пингвин идёт сквозь антарктическую метель к логотипу IvyGoo за горами.',
        ])}
        width={1672}
        height={941}
        loading="eager"
        fetchPriority="high"
        decoding="async"
        draggable={false}
      />
    </picture>
    <button type="button" className="lx-cover-next" onClick={onExplore} aria-controls="intro"><span>{t(['Explore IvyGoo', 'IvyGoo bilan tanishing', 'Знакомство с IvyGoo'])}</span><ChevronDown size={17} aria-hidden="true" /></button>
  </Screen>
}

function ProductIntro({ onStart, onExplore }: { onStart: () => void; onExplore: () => void }) {
  const t = useLandingText()
  const navigate = useNavigate()
  const reducedMotion = useReducedMotion()
  const rise = (delay: number) => reducedMotion ? {} : { initial: { opacity: 0, y: 26 }, animate: { opacity: 1, y: 0 }, transition: { duration: .8, delay, ease: EASE } }
  return <Screen id="intro" label={t(['Prepare with purpose', 'Maqsad bilan tayyorlaning', 'Готовьтесь с целью'])} className="lx-intro">
    <div className="lx-intro-grid">
      <div className="lx-intro-copy">
        <motion.span className="lx-kicker lx-kicker-spaced" {...rise(0)}>{t(['PREPARE WITH PURPOSE', 'MAQSAD BILAN TAYYORLANING', 'ГОТОВЬТЕСЬ С ЦЕЛЬЮ'])}</motion.span>
        <motion.h2 {...rise(.08)}>{t(['Your next score.', 'Keyingi balingiz.', 'Ваш следующий балл.'])}<br />{t(['Your next', 'Keyingi', 'Ваша следующая'])} <em>{t(['chapter.', 'bosqichingiz.', 'глава.'])}</em></motion.h2>
        <motion.p {...rise(.16)}>{t(['IELTS and SAT preparation, in one clear workspace.', 'IELTS va SATga tayyorgarlik — bitta qulay platformada.', 'Подготовка к IELTS и SAT — в одном понятном пространстве.'])}</motion.p>
        <motion.div className="lx-intro-actions" {...rise(.24)}>
          <button type="button" className="lx-btn lx-btn-red" onClick={onStart}>{t(['Start free', 'Bepul boshlash', 'Начать бесплатно'])} <ArrowRight size={19} /></button>
          <button type="button" className="lx-btn lx-btn-glass" onClick={onExplore}>{t(['Explore IELTS & SAT', 'IELTS va SATni ko‘rish', 'Смотреть IELTS и SAT'])} <ArrowRight size={19} /></button>
        </motion.div>
        <motion.div className="lx-intro-trust" {...rise(.32)}>
          <span><Check size={15} /> {t(['IELTS Academic & General', 'IELTS Academic va General', 'IELTS Academic и General'])}</span>
          <span><Check size={15} /> <UiText text={"Digital SAT"} /></span>
          <span><Check size={15} /> {t(['Free plan · $0', 'Bepul tarif · $0', 'Бесплатный тариф · $0'])}</span>
        </motion.div>
      </div>
      <motion.div className="lx-intro-stage" initial={reducedMotion ? false : { opacity: 0, rotateY: -18, rotateX: 8, y: 50 }} animate={{ opacity: 1, rotateY: -6, rotateX: 3, y: 0 }} transition={{ duration: 1.1, delay: .15, ease: EASE }}>
        <BrowserFrame src="/assets/landing/dashboard-ivygoo-v2.jpg?v=20261129-arctic" alt={t(['Ivygoo learning dashboard', 'Ivygoo boshqaruv paneli', 'Панель Ivygoo'])} address="ivygoo.com/dashboard" eager />
        <div className="lx-float lx-float-a"><Target size={17} /><span><small>{t(['Target score', 'Maqsadli ball', 'Целевой балл'])}</small><strong>IELTS 8.5</strong></span></div>
        <div className="lx-float lx-float-b"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" /><circle cx="22" cy="22" r="18" pathLength="100" strokeDasharray="93 100" /></svg><span><strong>93%</strong><small>{t(['Toward target', 'Maqsad sari', 'К цели'])}</small></span></div>
        <div className="lx-float lx-float-c"><Flame size={17} /><span><strong>46</strong><small>{t(['day streak', 'kunlik seriya', 'дней подряд'])}</small></span></div>
      </motion.div>
    </div>
    <div className="lx-exam-cards">
      {[
        { key: 'ielts', kicker: ['GLOBAL OPPORTUNITIES', 'GLOBAL IMKONIYATLAR', 'ГЛОБАЛЬНЫЕ ВОЗМОЖНОСТИ'] as Copy, title: 'IELTS', body: ['Build the skills, strategy and confidence for a higher IELTS score.', 'Yuqori IELTS bali uchun ko‘nikma, strategiya va ishonch hosil qiling.', 'Навыки, стратегия и уверенность для высокого балла IELTS.'] as Copy, cta: ['Explore IELTS', 'IELTSni ko‘rish', 'Смотреть IELTS'] as Copy, path: '/ielts', visual: <SilverIeltsObject /> },
        { key: 'sat', kicker: ['TOP UNIVERSITY PATHWAYS', 'NUFUZLI UNIVERSITETLARGA YO‘L', 'ПУТЬ В ТОП-УНИВЕРСИТЕТЫ'] as Copy, title: 'Digital SAT', body: ['Practice smarter. Build the reasoning skills for what’s next.', 'Aqlli mashq qiling. Kelajak uchun mantiqiy fikrlashni kuchaytiring.', 'Тренируйтесь умнее. Развивайте мышление для следующего шага.'] as Copy, cta: ['Explore Digital SAT', 'Digital SATni ko‘rish', 'Смотреть Digital SAT'] as Copy, path: '/sat', visual: <SilverSatObject /> },
      ].map((card, index) => <motion.article key={card.key} className="lx-glass lx-exam-card" initial={reducedMotion ? false : { opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .8, delay: .42 + index * .1, ease: EASE }}>
        <div className="lx-exam-card-copy">
          <span className="lx-kicker lx-kicker-line">{t(card.kicker)}</span>
          <h2>{card.title}</h2>
          <p>{t(card.body)}</p>
          <button type="button" className="lx-btn lx-btn-red lx-btn-compact" onClick={() => navigate(card.path)}>{t(card.cta)} <ArrowRight size={17} /></button>
        </div>
        <div className="lx-exam-card-visual">{card.visual}</div>
      </motion.article>)}
    </div>
    <button type="button" className="lx-scroll-cue" onClick={onExplore} aria-label={t(['Scroll to the product tour', 'Platforma bo‘ylab sayohatga o‘tish', 'Перейти к обзору платформы'])}><span /></button>
  </Screen>
}

function StatCard({ value, label, index, active }: { value: number; label: string; index: number; active: boolean }) {
  const reducedMotion = useReducedMotion()
  return <motion.div className="lx-glass lx-stat" initial={reducedMotion ? false : { opacity: 0, y: 30, scale: .96 }} animate={active || reducedMotion ? { opacity: 1, y: 0, scale: 1 } : undefined} transition={{ duration: .7, delay: index * .08, ease: EASE }}>
    <strong>{value.toLocaleString('en-US')}</strong><span>{label}</span>
  </motion.div>
}

function Inside() {
  const t = useLandingText()
  const reducedMotion = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { amount: .35, once: true })
  return <Screen id="inside" label={t(['Inside Ivygoo', 'Ivygoo ichida', 'Внутри Ivygoo'])} className="lx-inside">
    <div ref={ref} className="lx-inside-inner">
      <motion.div className="lx-section-head" initial={reducedMotion ? false : { opacity: 0, y: 30 }} animate={inView || reducedMotion ? { opacity: 1, y: 0 } : undefined} transition={{ duration: .8, ease: EASE }}>
        <span className="lx-kicker"><Sparkles size={15} /> {t(['INSIDE IVYGOO', 'IVYGOO ICHIDA', 'ВНУТРИ IVYGOO'])}</span>
        <h2>{t(['Everything you need.', 'Kerakli hamma narsa.', 'Всё, что нужно.'])} <em>{t(['Nothing you don’t.', 'Ortiqcha hech narsa yo‘q.', 'Ничего лишнего.'])}</em></h2>
        <p>{t(['Six connected workspaces. Real product screens on laptop and phone. Choose a chapter and see how it works.', 'O‘zaro bog‘langan oltita bo‘lim. Noutbuk va telefondagi haqiqiy ekranlar. Bo‘limni tanlang va qanday ishlashini ko‘ring.', 'Шесть связанных разделов. Настоящие экраны на ноутбуке и телефоне. Выберите раздел и узнайте, как он работает.'])}</p>
      </motion.div>
      <div className="lx-stat-grid">{insideStats.map((stat, index) => <StatCard key={index} value={stat.value} label={t(stat.label)} index={index} active={inView} />)}</div>
      <motion.div className="lx-chapter-chips" aria-label={t(['Explore six workspaces', 'Oltita bo‘lim bilan tanishing', 'Знакомство с шестью разделами'])} initial={reducedMotion ? false : { opacity: 0 }} animate={inView || reducedMotion ? { opacity: 1 } : undefined} transition={{ delay: .6, duration: .8 }}>
        {tourFeatures.map((feature, index) => <a key={feature.id} href={`#tour-${feature.id}`}><b>{String(index + 1).padStart(2, '0')}</b>{t(feature.label)}</a>)}
      </motion.div>
    </div>
  </Screen>
}

/** Each chapter keeps real desktop and mobile screens visible while its explanation changes. */
function FeatureScreen({ feature, index, onStart, onScrollTo }: { feature: TourFeature; index: number; onStart: () => void; onScrollTo: (top: number) => void }) {
  const t = useLandingText()
  const reducedMotion = useReducedMotion()
  const sectionRef = useRef<HTMLElement>(null)
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { amount: .15, once: true })
  const count = feature.steps.length
  const { active, pinned, select } = useLandingTour(sectionRef, count, onScrollTo)
  const number = String(index + 1).padStart(2, '0')
  return <Screen id={`tour-${feature.id}`} sectionRef={sectionRef} label={t(feature.label)} className={`lx-product-chapter ${pinned ? 'is-scroll-tour' : ''}`} style={{ '--lx-stops': count } as CSSProperties}>
    <div className="lx-pin">
    <div className="lx-product-inner" ref={ref}>
      <span className="lx-product-watermark" aria-hidden="true">{number}</span>
      <div className="lx-product-heading"><span className="lx-chapter-index">{number}<small>/ 06</small></span><span className="lx-kicker">{t(feature.label)}</span></div>
      <div className="lx-product-layout">
        <motion.div className="lx-product-copy" initial={reducedMotion ? false : { opacity: 0, y: 24 }} animate={inView || reducedMotion ? { opacity: 1, y: 0 } : undefined} transition={{ duration: .7, ease: EASE }}>
          <span className="lx-product-eyebrow">{t(feature.kicker)}</span>
          <h2>{t(feature.title)}</h2>
          <p>{t(feature.body)}</p>
          <div className="lx-product-points" aria-label={t(feature.label)}>
            {feature.steps.map((step, stepIndex) => <button type="button" key={stepIndex} className={active === stepIndex ? 'is-active' : ''} aria-current={active === stepIndex ? 'step' : undefined} aria-expanded={!pinned || active === stepIndex} aria-controls={`detail-${feature.id}-${stepIndex}`} onClick={() => select(stepIndex)}>
              <span className="lx-point-mark" aria-hidden="true"><Check size={14} /></span>
              <span><strong>{t(step.title)}</strong><span id={`detail-${feature.id}-${stepIndex}`} className="lx-point-description" hidden={pinned && active !== stepIndex}>{t(step.body)}</span></span>
            </button>)}
          </div>
          <button type="button" className="lx-btn lx-btn-red lx-product-try" onClick={onStart}>{t(['Try it free', 'Bepul sinab ko‘ring', 'Попробовать бесплатно'])}</button>
        </motion.div>
        <motion.div className="lx-product-devices" initial={reducedMotion ? false : { opacity: 0, y: 35 }} animate={inView || reducedMotion ? { opacity: 1, y: 0 } : undefined} transition={{ duration: .9, delay: .1, ease: EASE }}><DeviceShowcase feature={feature} text={t} /></motion.div>
      </div>
    </div>
    </div>
  </Screen>
}

function ScrollRail({ label }: { label: string }) {
  const [screens, setScreens] = useState<{ id: string; label: string }[]>([])
  const [active, setActive] = useState('top')
  useEffect(() => {
    const elements = [...document.querySelectorAll<HTMLElement>('[data-lx-screen]')]
    setScreens(elements.map(element => ({ id: element.id, label: element.dataset.lxScreen ?? '' })))
    // The chapter crossing a thin band at 45% of the viewport is the current one.
    const observer = new IntersectionObserver(entries => {
      const crossing = entries.find(entry => entry.isIntersecting)
      if (crossing) setActive(crossing.target.id)
    }, { rootMargin: '-45% 0px -54% 0px' })
    elements.forEach(element => observer.observe(element))
    return () => observer.disconnect()
  }, [label])
  return <nav className="lx-rail" aria-label={label}>
    {screens.map(screen => <a key={screen.id} href={`#${screen.id}`} className={active === screen.id ? 'is-active' : ''} aria-current={active === screen.id ? 'true' : undefined}><span>{screen.label}</span><i /></a>)}
  </nav>
}

export default function Landing() {
  const { c } = useCopy()
  const t = useLandingText()
  const navigate = useNavigate()
  const reducedMotion = useReducedMotion()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [scrolled, setScrolled] = useState(false)
  const scrollYProgress = useMotionValue(0)
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: .3 })

  useEffect(() => {
    // Cache geometry on resize, not on every scroll frame.
    let max = 0
    let frame = 0
    const update = () => {
      frame = 0
      scrollYProgress.set(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0)
    }
    const measure = () => { max = document.documentElement.scrollHeight - window.innerHeight; update() }
    const onScroll = () => { if (!frame) frame = window.requestAnimationFrame(update) }
    const observer = new ResizeObserver(measure)
    observer.observe(document.querySelector('.lx-page')!)
    measure()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', measure)
    }
  }, [scrollYProgress])

  useEffect(() => {
    // Only crossing the threshold re-renders the page; every scroll frame used to re-render the whole landing.
    let frame = 0
    let current: boolean | null = null
    const update = () => {
      frame = 0
      const next = window.scrollY > 16
      if (next !== current) { current = next; setScrolled(next) }
    }
    const onScroll = () => { if (!frame) frame = window.requestAnimationFrame(update) }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); window.cancelAnimationFrame(frame) }
  }, [])
  // Wheel and touch stay on the browser compositor; only section links animate.
  // Decorative loops only run in the chapters on screen.
  useEffect(() => {
    const observer = new IntersectionObserver(entries => entries.forEach(entry => entry.target.toggleAttribute('data-live', entry.isIntersecting)), { rootMargin: '10% 0px' })
    document.querySelectorAll('.lx-screen').forEach(screen => observer.observe(screen))
    return () => observer.disconnect()
  }, [])
  const start = () => navigate('/register')
  const scrollToPosition = useCallback((top: number) => {
    window.scrollTo({ top, behavior: reducedMotion ? 'instant' : 'smooth' })
  }, [reducedMotion])
  // A lazy route may mount after the browser's initial fragment lookup.
  useEffect(() => {
    if (!window.location.hash) return
    const frame = requestAnimationFrame(() => document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' }))
    return () => cancelAnimationFrame(frame)
  }, [])
  const scrollTo = (id: string) => {
    setMobileMenuOpen(false)
    const target = document.getElementById(id)
    if (!target) return
    target.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth' })
  }
  const navItems: { label: string; id: string }[] = [
    { label: c('IELTS & SAT'), id: 'intro' },
    { label: t(['Features', 'Imkoniyatlar', 'Возможности']), id: `tour-${tourFeatures[0].id}` },
    { label: c('Comments'), id: 'voices' },
    { label: c('Plans'), id: 'plans' },
    { label: t(['Partnership', 'Hamkorlik', 'Партнёрство']), id: 'partners' },
    { label: c('FAQ'), id: 'faq' },
  ]

  return <div className="landing-arena-page lx-page" onClick={event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="#"]') : null
    const id = anchor?.getAttribute('href')?.slice(1)
    if (!id || !document.getElementById(id)) return
    event.preventDefault()
    scrollTo(id)
  }}>
    <GoogleOneTap />
    <motion.div className="lx-progress" style={{ scaleX: progress }} aria-hidden="true" />
    <div className="lx-backdrop" aria-hidden="true"><i /><i /><i /></div>
    <header className={`lx-header ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="lx-nav">
        <button type="button" className="lx-logo" aria-label={c('Ivygoo home')} onClick={() => scrollTo('top')}><BrandLogo height={44} className="brand-logo--landing" /></button>
        <nav className="lx-nav-links" aria-label={c('Main navigation')}>{navItems.map(({ label, id }) => <button type="button" key={id} onClick={() => scrollTo(id)}>{label}</button>)}</nav>
        <div className="lx-nav-actions">
          <div className="lx-language"><LanguageSelector /></div>
          <button type="button" className="lx-signin" onClick={() => navigate('/login')}>{c('Sign in')}</button>
          <button type="button" className="lx-btn lx-btn-red lx-btn-small" onClick={start}>{c('Start free')}</button>
          <button type="button" className="lx-menu-toggle" aria-label={c(mobileMenuOpen ? 'Close menu' : 'Open menu')} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(value => !value)}>{mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
      </div>
      {mobileMenuOpen && <nav className="lx-mobile-menu" aria-label={c('Mobile navigation')}>{navItems.map(({ label, id }) => <button type="button" key={id} onClick={() => scrollTo(id)}>{label}</button>)}<div className="lx-mobile-language"><LanguageSelector /></div><button type="button" onClick={() => { setMobileMenuOpen(false); navigate('/login') }}>{c('Sign in')}</button><button type="button" className="is-primary" onClick={start}>{c('Start free')} <ArrowRight size={17} /></button></nav>}
    </header>
    <ScrollRail label={t(["Page sections", "Sahifa bo‘limlari", "Разделы страницы"])} />

    <main>
      <Hero onExplore={() => scrollTo('intro')} />
      <ProductIntro onStart={start} onExplore={() => scrollTo('inside')} />
      <Inside />
      {tourFeatures.map((feature, index) => <FeatureScreen key={feature.id} feature={feature} index={index} onStart={start} onScrollTo={scrollToPosition} />)}

      <Screen id="voices" label={c('Comments')} className="lx-voices"><Testimonials /></Screen>
      <Screen id="plans" label={c('Plans')} className="lx-plans"><div className="lx-plans-inner"><LandingPlans /></div></Screen>
      <ProgramLandingSection />

      <Screen id="faq" label={c('FAQ')} className="lx-final">
        <div className="lx-faq lx-glass">
          <div className="lx-faq-intro">
            <span className="lx-kicker"><ShieldCheck size={15} /> {c('GOOD TO KNOW')}</span>
            <h2>{c('Questions before you begin?')}</h2>
            <p>{c('Get a clear picture of what Ivygoo offers, then take your first step.')}</p>
            <a href={SUPPORT_TELEGRAM} target="_blank" rel="noopener noreferrer" className="lx-support"><Send size={16} /> {c('Contact support')} <ArrowUpRight size={16} /></a>
          </div>
          <div className="lx-faq-list">{faqs.map(({ question, answer }, index) => <div className={`lx-faq-item${openFaq === index ? ' is-open' : ''}`} key={question}>
            <h3><button id={`landing-faq-question-${index}`} type="button" aria-expanded={openFaq === index} aria-controls={`landing-faq-${index}`} onClick={() => setOpenFaq(openFaq === index ? null : index)}><span>{c(question)}</span><ChevronDown size={19} /></button></h3>
            <motion.div id={`landing-faq-${index}`} role="region" aria-labelledby={`landing-faq-question-${index}`} aria-hidden={openFaq !== index} initial={false} animate={{ height: openFaq === index ? 'auto' : 0, opacity: openFaq === index ? 1 : 0 }} transition={{ duration: reducedMotion ? 0 : .3, ease: EASE }} className="lx-faq-answer"><p>{c(answer)}</p></motion.div>
          </div>)}</div>
        </div>
        <div className="lx-cta">
          <div><span className="lx-kicker">{c('READY WHEN YOU ARE')}</span><h2>{c('Your next chapter starts with one step.')}</h2><p>{c('Build momentum in IELTS, SAT and everything that comes after.')}</p></div>
          <button type="button" onClick={start} className="lx-btn lx-btn-light">{c('Get started free')} <ArrowRight size={19} /></button>
        </div>
        <footer className="lx-footer">
          <div className="lx-footer-brand"><BrandLogo height={44} className="brand-logo--landing" /><small>{c('Preparation and planning for the journey ahead.')}</small></div>
          <nav aria-label={c('Footer navigation')}>{navItems.map(({ label, id }) => <button type="button" key={id} onClick={() => scrollTo(id)}>{label}</button>)}<button type="button" onClick={() => navigate('/about')}>{t(['About IvyGoo', 'IvyGoo haqida', 'Об IvyGoo'])}</button><a href={SUPPORT_TELEGRAM} target="_blank" rel="noopener noreferrer">Telegram</a></nav>
          <p>© {new Date().getFullYear()} Ivygoo. {c('All rights reserved.')} · {c('Independent platform · Not affiliated with IELTS, College Board or any university.')}</p>
        </footer>
      </Screen>
    </main>
  </div>
}
