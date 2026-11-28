import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, ChartNoAxesCombined, ChevronDown, CircleHelp, Settings, ShieldCheck } from 'lucide-react'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { BrandLogo } from '@/components/brand/BrandLogo'
import UiText from '@/components/common/UiText'
import '@/styles/sat-studio.css'

export function SATGlobalHeader({ setup = false }: { setup?: boolean }) {
  const { i18n } = useTranslation()
  const [security, setSecurity] = useState(false)
  return <><header className={`ss-header${setup ? ' ss-header--setup' : ''}`}>
    <Link to="/sat/mocks" className="ss-brand" aria-label="ivyGoo Digital SAT"><BrandLogo height={44} /><span>Digital SAT</span></Link>
    <div className="ss-utilities">
      <button className="ss-icon" aria-label="Help" onClick={() => window.dispatchEvent(new Event('profai:report-issue'))}><CircleHelp size={21} /></button>
      <button className="ss-icon" aria-label="Test security" onClick={() => setSecurity(true)}><ShieldCheck size={21} /></button>
      <label className="ss-language"><span className="sr-only">Interface language</span><select value={i18n.resolvedLanguage?.split('-')[0] || 'en'} onChange={e => void i18n.changeLanguage(e.target.value)}><option value="en">English</option><option value="uz">O‘zbekcha</option><option value="ru">Русский</option></select><ChevronDown size={17} /></label>
      <Link className="ss-icon" to="/account" aria-label="Account settings"><Settings size={21} /></Link>
      <Link to="/profile" className="ss-results ss-dark" aria-label="My Results"><ChartNoAxesCombined size={23} /><span><UiText text="My Results" /></span><ArrowUpRight size={19} /></Link>
    </div>
  </header><ConfirmDialog open={security} title="Test security" description="Your answers and saved progress are stored with your account. Exam Mode uses official module timing. SAT scores are practice estimates." confirmLabel="Got it" cancelLabel="Close" onConfirm={() => setSecurity(false)} onClose={() => setSecurity(false)} /></>
}

export function SATLibraryTitle() {
  return <div className="ss-library-title"><span>Digital SAT</span><h1><UiText text="Test Library" /></h1><p>Practice smarter, track your progress, and master the Digital SAT.</p></div>
}

export function SATProgressRing({ completed, total }: { completed: number; total: number }) {
  const percent = total ? Math.round(completed / total * 100) : 0
  return <span className="ss-ring" aria-label={`${percent}% completed`}><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="31" /><circle cx="40" cy="40" r="31" pathLength="100" strokeDasharray={`${percent} 100`} style={{ opacity: percent ? 1 : 0 }} /></svg><strong>{percent}%</strong></span>
}
