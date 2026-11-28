import type { CSSProperties } from 'react'
import { useCopy } from '@/i18n/interface'
import paths from './penguin-paths.json'
import './brand-loader.css'

/** Decorative motion inside an existing status boundary; never schedules loading. */
export function PenguinMotion({ size = 56 }: { size?: number }) {
  return <svg className="arctic-penguin" style={{ '--penguin-size': `${size}px` } as CSSProperties} width={size} height={size} viewBox="88 62 110 160" aria-hidden="true" focusable="false">
    <ellipse className="arctic-penguin-shadow" cx="143" cy="211" rx="36" ry="4" />
    <g className="arctic-penguin-body">
      <path d={paths.body} fill="currentColor" /><path d={paths.belly} fill="#F1F5FC" /><path d={paths.flipper} fill="currentColor" /><circle cx="157" cy="85" r="2.4" fill="#F1F5FC" />
    </g>
    <path className="arctic-penguin-foot arctic-penguin-foot--left" d="M117 201L109 208L133 209L137 203Z" />
    <path className="arctic-penguin-foot arctic-penguin-foot--right" d="M145 202L144 208L174 208L165 201Z" />
  </svg>
}

/** Compact action indicator. Parents can provide their own status announcement. */
export function InlineLoader({ size = 16, className = '', decorative = false }: { size?: number; className?: string; decorative?: boolean }) {
  const { c } = useCopy()
  return <span className={`arctic-inline-loader ${className}`} style={{ width: size, height: size }} role={decorative ? undefined : 'status'} aria-label={decorative ? undefined : c('Loading')} aria-hidden={decorative || undefined}>
    <svg viewBox="0 0 24 24" width={size} height={size} focusable="false" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.5" opacity=".2" /><path d="M12 3a9 9 0 0 1 9 9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>
  </span>
}
