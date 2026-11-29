import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import { useEffect, useRef, type KeyboardEvent } from 'react'
import { Layers3, Flame, Clock3, FileSearch, BookOpenText, Calculator } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import '@/styles/exam-catalog.css'
import '@/styles/sat-studio.css'
import SATCatalogHeader from './SATCatalogHeader'
import '@/styles/library-layout.css'

const primaryTabs = [
  { id: 'mocks', label: 'Full Mocks', detail: 'Complete SAT practice tests', icon: Layers3 },
  { id: 'question-bank', label: 'Question Bank', detail: 'Practice by topic and skill', icon: FileSearch },
  { id: 'hard-questions', label: 'Hard Questions', detail: 'Challenging, high-difficulty items', icon: Flame },
] as const


// Keep saved-attempt and section URLs available without duplicating the status filter.
export const SAT_SECTION_TABS = [...primaryTabs,
  { id: 'in-process', label: 'In Progress', detail: 'Continue your saved tests', icon: Clock3 },
  { id: 'reading-writing', label: 'Reading & Writing', detail: 'Both English modules', icon: BookOpenText },
  { id: 'math', label: 'Math', detail: 'Both Math modules', icon: Calculator },
] as const
type TabId = (typeof primaryTabs)[number]['id']
export default function SATSectionTabs({ section, embedded = false }: { section: TabId | 'in-process' | 'reading-writing' | 'math'; embedded?: boolean }) {
  const { c: uiCopy } = useCopy()
  const navigate = useNavigate()
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const reveal = () => {
      const current = document.getElementById(`sat-tab-${section}`)
      if (list.current && current) list.current.scrollLeft = current.offsetLeft - list.current.offsetLeft
    }
    reveal()
    window.addEventListener('resize', reveal)
    return () => window.removeEventListener('resize', reveal)
  }, [section])
  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, tab: TabId) => {
    const index = primaryTabs.findIndex((item) => item.id === tab)
    const nextIndex = event.key === 'ArrowRight' ? (index + 1) % primaryTabs.length
      : event.key === 'ArrowLeft' ? (index - 1 + primaryTabs.length) % primaryTabs.length
        : event.key === 'Home' ? 0
          : event.key === 'End' ? primaryTabs.length - 1 : -1
    if (nextIndex < 0) return
    event.preventDefault()
    const nextTab = primaryTabs[nextIndex].id
    navigate(`/sat/${nextTab}`)
    document.getElementById(`sat-tab-${nextTab}`)?.focus()
  }

  return (
    <>
      {!embedded && <div className="ss-secondary-chrome"><SATCatalogHeader /></div>}
      <div ref={list} className="ss-primary-nav ss-glass library-sat-nav">
          <div role="tablist" aria-label={uiCopy("SAT test sections")} className="ss-primary-tabs">
            {primaryTabs.map(({ id, label, detail, icon: Icon }) => (
              <button key={id} id={`sat-tab-${id}`} type="button" role="tab" tabIndex={section === id ? 0 : -1}
                aria-selected={section === id} aria-controls="sat-test-panel"
                onKeyDown={(event) => handleTabKeyDown(event, id)} onClick={() => navigate(`/sat/${id}`)}
                className={section === id ? 'ss-dark' : ''}>
                <Icon aria-hidden="true" />
                <span><strong><UiText text={label} /></strong><small>{detail}</small></span>
              </button>
            ))}
          </div>
        </div>
    </>
  )
}
