import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { useRef, useState } from 'react'
import { ArrowDown, ArrowUpRight, AudioLines } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useBillingText } from '@/features/billing/copy'

export default function ScoreHero() {
  const t = useBillingText()
  const [exam, setExam] = useState<'IELTS' | 'SAT'>('IELTS')
  const hero = useRef<HTMLElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({target: hero, offset: ['start start', 'end start']})
  const drift = useTransform(scrollYProgress, [0, 1], [0, 56])
  const counterDrift = useTransform(scrollYProgress, [0, 1], [0, -42])
  return <section ref={hero} className="studio-hero" id="top">
    <div className="studio-intro">
      <div className="studio-label"><i /> IELTS &amp; Digital SAT</div>
      <h1>{t('Everything in', 'Hammasi', 'Всё в')} <em>{t('one place.', 'bir joyda.', 'одном месте.')}</em></h1>
      <p>{t('Sit a mock. Unpack a tricky answer. Find someone to speak English with. Build your own study routine with IvyGoo.',
        'Mock ishlang, murakkab javobni tahlil qiling yoki inglizcha suhbatdosh toping. IvyGoo bilan o‘zingizga mos tarzda tayyorlaning.',
        'Пройдите пробный экзамен, разберите сложный ответ или найдите собеседника. Занимайтесь в своём ритме с IvyGoo.')}</p>
      <div className="studio-actions">
        <Link className="launch-primary" to="/register" state={{ exam }}>{t('Start preparing', 'Tayyorgarlikni boshlash', 'Начать подготовку')} <ArrowUpRight size={18} /></Link>
        <a href="#study-atlas">{t('Explore the tools', 'Vositalarni ko‘rish', 'Все инструменты')} <ArrowDown size={16} /></a>
      </div>
    </div>
    <div className="studio-scene">
      <motion.div style={{y: reduce ? 0 : drift}}><img src="/assets/landing/studio-welcome-bird.webp" alt="" width="1000" height="1000" fetchPriority="high" /></motion.div>
      <div className="studio-schools" aria-hidden="true"><motion.span style={{y: reduce ? 0 : counterDrift, rotate:-9}}>Oxford</motion.span><motion.span style={{y: reduce ? 0 : drift, rotate:8}}>Stanford</motion.span></div>
      <div className="studio-goal">
        <div className="score-target" aria-live="polite"><small>{t('Your target', 'Maqsadingiz', 'Ваша цель')}</small><strong>{exam === 'IELTS' ? '9.0' : '1600'}</strong></div>
        <div className="score-switch" role="group" aria-label={t('Target exam', 'Imtihon tanlash', 'Выбор экзамена')}>{(['IELTS','SAT'] as const).map(name => <button key={name} type="button" aria-pressed={exam === name} onClick={() => setExam(name)}>{name}</button>)}</div>
      </div>
    </div>
    <div className="studio-rail"><AudioLines size={19} /><a href="#study-atlas">IELTS</a><i/><a href="#digital-sat">Digital SAT</a><i/><a href="#daily-english">{t('Everyday English','Kundalik ingliz tili','Английский каждый день')}</a><i/><a href="#platform">Nova AI</a></div>
  </section>
}
