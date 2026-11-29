import { Link } from 'react-router-dom'
import { ArrowUpRight, ChartNoAxesCombined } from 'lucide-react'
import UiText from '@/components/common/UiText'
import '@/styles/sat-studio.css'
import '@/styles/test-library-responsive.css'

export function SATGlobalHeader({ setup = false }: { setup?: boolean }) {
  return <header className={`ss-header${setup ? ' ss-header--setup' : ''}`}>
    <div className="ss-utilities">
      <Link to="/profile" className="ss-results ss-dark" aria-label="My Results"><ChartNoAxesCombined size={23} /><span><UiText text="My Results" /></span><ArrowUpRight size={19} /></Link>
    </div>
  </header>
}

export function SATLibraryTitle() {
  return <div className="ss-library-title"><span>Digital SAT</span><h1><UiText text="Test Library" /></h1><p>Practice smarter, track your progress, and master the Digital SAT.</p></div>
}

export function SATProgressRing({ completed, total }: { completed: number; total: number }) {
  const percent = total ? Math.round(completed / total * 100) : 0
  return <span className="ss-ring" aria-label={`${percent}% completed`}><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="31" /><circle cx="40" cy="40" r="31" pathLength="100" strokeDasharray={`${percent} 100`} style={{ opacity: percent ? 1 : 0 }} /></svg><strong>{percent}%</strong></span>
}
