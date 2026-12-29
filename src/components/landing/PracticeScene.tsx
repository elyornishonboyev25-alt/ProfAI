import ProductObject from '@/components/brand/ProductObject'
import { useRef, type CSSProperties } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { useBillingText } from '@/features/billing/copy'
import './practice-scenes.css'

type Scene = 'listening' | 'math' | 'writing' | 'conversation'

export default function PracticeScene({ kind, label }: { kind: Scene; label: string }) {
  const stage = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: stage, offset: ['start end', 'end start'] })
  const lift = useTransform(scrollYProgress, [0, 1], [44, -38])
  const turn = useTransform(scrollYProgress, [0, 1], [-14, 12])
  const progress = useTransform(scrollYProgress, [.05, .58], [.08, 1])
  const t = useBillingText()
  return <div ref={stage} className={'practice-scene scene-' + kind}>
    <span className="scene-label">{label}</span>
    <motion.div aria-hidden="true" className="scene-object" style={reduce ? {} : { y: lift, rotate: turn }}><ProductObject kind={kind === 'math' ? 'sat' : kind === 'writing' ? 'writing' : kind === 'conversation' ? 'speaking' : 'listening'}/></motion.div>
    {kind === 'listening' && <div className="transcript-strip">
      <div aria-hidden="true" className="studio-wave">{Array.from({length:36}, (_, i) => <i key={i} style={{'--bar': (18 + Math.abs(Math.sin(i * .64) * Math.cos(i * .19)) * 82) + '%','--delay': (-i * .09) + 's'} as CSSProperties}/>)}</div>
      <small>{t('Transcript','Transkript','Транскрипт')}</small>
      <p>“The library is <mark>opposite the station.</mark>”</p>
    </div>}
    {kind === 'math' && <div className="math-plot"><span>y = x²</span><svg viewBox="0 0 240 140" aria-hidden="true">
      <path className="plot-axis" d="M8 125H232 M120 137V5"/>
      <motion.path className="plot-curve" d="M22 18 Q120 232 218 18" style={{ pathLength: reduce ? 1 : progress }}/>
      <circle cx="120" cy="125" r="4" fill="#25499b"/>
    </svg></div>}
    {kind === 'writing' && <div className="revision-sheet">
      <small>{t('Lexical precision','So‘z tanlovi','Точность лексики')}</small>
      <p>Public transport can <del>make life better<motion.i aria-hidden="true" className="revision-strike" style={{scaleX:reduce ? 1 : progress}}/></del> <ins>reduce commuting costs.</ins></p>
      <motion.div aria-hidden="true" className="revision-underline" style={{scaleX:reduce ? 1 : progress}}/>
    </div>}
    {kind === 'conversation' && <div className="conversation-lines"><p>“How was your day?”</p><p>“Let me tell you…”</p></div>}
  </div>
}
