import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, ChartNoAxesCombined, Search } from 'lucide-react'
import UiText from '@/components/common/UiText'
import { useCopy } from '@/i18n/interface'
import '@/styles/library-layout.css'
import { useCatalogCardRendering } from '@/hooks/useCatalogCardRendering'

type Props = { query?: string; onQueryChange?: (value: string) => void }

export default function SATCatalogHeader({ query = '', onQueryChange }: Props) {
  const { c } = useCopy()
  const searchInput = useRef<HTMLInputElement>(null)
  useCatalogCardRendering(searchInput)
  useEffect(() => {
    if (!onQueryChange) return
    const focusSearch = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchInput.current?.focus()
      }
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [onQueryChange])

  return <header className="library-sat-header">
    <div className="library-sat-title"><span>Digital SAT</span><h1><UiText text="Test Library" /></h1><p><UiText text="Practice smarter, track your progress, and master the Digital SAT." /></p></div>
    <div className="library-sat-tools">
      {onQueryChange && <label className="library-sat-search ss-glass"><Search size={20} aria-hidden="true" /><input ref={searchInput} type="search" placeholder={c('Search SAT tests')} aria-label={c('Search SAT tests')} aria-keyshortcuts="Control+k Meta+k" value={query} onChange={event => onQueryChange(event.target.value)} /><kbd>Ctrl K</kbd></label>}
      <Link to="/profile" className="library-sat-results ss-dark"><ChartNoAxesCombined size={20} aria-hidden="true" /><UiText text="My Results" /><ArrowUpRight size={17} aria-hidden="true" /></Link>
    </div>
  </header>
}
