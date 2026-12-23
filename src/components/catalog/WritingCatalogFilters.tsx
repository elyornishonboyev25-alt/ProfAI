import { ArrowLeftRight, ChartNoAxesCombined, Check, CircleHelp, GitBranch, Layers3, Map, MessagesSquare, Minus, PenLine, Scale, Sparkles, TrendingUp, Workflow, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useId } from 'react'
import { useCopy } from '@/i18n/interface'
import { writingCategories, type WritingCatalogMode, type WritingCategoryId } from '@/utils/writingCatalogCategories'
import '@/styles/writing-catalog.css'

const icons: Record<WritingCategoryId, LucideIcon> = {
  'change-chart': TrendingUp, 'comparative-chart': ChartNoAxesCombined, map: Map,
  processes: Workflow, mixed: Layers3, opinion: PenLine, discussion: MessagesSquare,
  'advantages-disadvantages': Scale, 'problem-solution': GitBranch,
  'two-part': CircleHelp, 'positive-negative': ArrowLeftRight, 'causes-effects': Sparkles,
}

type Props = {
  mode: WritingCatalogMode
  category: WritingCategoryId | 'all'
  counts: Record<string, number>
  modeCounts: Record<WritingCatalogMode, number>
  onChange: (mode: WritingCatalogMode, category: WritingCategoryId | 'all') => void
}

export default function WritingCatalogFilters({ mode, category, counts, modeCounts, onChange }: Props) {
  const { c } = useCopy()
  const headingId = useId()
  const categories = writingCategories(mode)
  const selected = categories.find(item => item.id === category)
  const modes = [
    { id: 'full', label: 'Full Test', detail: 'Both tasks · 60 min', icon: Layers3 },
    { id: 'task1', label: 'Task 1', detail: 'Visual report · 20 min', icon: ChartNoAxesCombined },
    { id: 'task2', label: 'Task 2', detail: 'Essay · 40 min', icon: PenLine },
  ] as const

  return <section className="writing-filters" aria-labelledby={headingId}>
    <div className="writing-filters-heading">
      <div><h3 id={headingId}>{c('Choose your writing practice')}</h3><p>{c('Choose a task, then focus on a question type.')}</p></div>
      {(mode !== 'full' || category !== 'all') && <button className="writing-filter-clear" type="button" onClick={() => onChange('full', 'all')}><X size={14} aria-hidden="true" />{c('Clear selection')}</button>}
    </div>
    <div className="writing-mode-switch" role="group" aria-label={c('Writing practice')}>
      {modes.map(({ id, label, detail, icon: Icon }) => <button key={id} type="button" aria-pressed={mode === id} onClick={() => onChange(id, 'all')}>
        <Icon className="writing-mode-icon" size={23} strokeWidth={1.6} aria-hidden="true" />
        <span><strong>{c(label)}</strong><small>{c(detail)}</small></span>
        <b aria-label={c('{{value1}} tests', { value1: String(modeCounts[id]) })}>{modeCounts[id]}</b>
      </button>)}
    </div>
    {mode === 'full' ? <p className="writing-full-note"><Layers3 size={16} aria-hidden="true" />{c('Practice both tasks together, or choose Task 1 or Task 2 to browse by type.')}</p> : <>
      <div className="writing-type-heading">
        <span>{c(mode === 'task1' ? 'Task 1 question types' : 'Task 2 essay types')}</span>
        <button type="button" className="writing-all-types" aria-pressed={category === 'all'} onClick={() => onChange(mode, 'all')}>
          {category === 'all' && <Check size={13} aria-hidden="true" />}{c('All types')}<b>{modeCounts[mode]}</b>
        </button>
      </div>
      <div className={`writing-type-grid writing-type-grid--${mode}`} role="group" aria-label={c(mode === 'task1' ? 'Task 1 question types' : 'Task 2 essay types')}>
        {categories.map(item => {
          const Icon = icons[item.id]
          return <button key={item.id} type="button" className="writing-type-button" aria-pressed={category === item.id} onClick={() => onChange(mode, item.id)}>
            <span className="writing-type-icon"><Icon size={21} strokeWidth={1.6} aria-hidden="true" /></span>
            <span className="writing-type-name">{c(item.label)}</span><b>{counts[item.id] ?? 0}</b>
            <span className="writing-type-mark" aria-hidden="true">{category === item.id ? <Check size={12} /> : <Minus size={12} />}</span>
          </button>
        })}
      </div>
      <p className="writing-selection-note" role="status">{selected ? <><strong>{c(selected.label)}</strong><span>{c(selected.description)}</span></> : c(mode === 'task1' ? 'All visual report types. Counts show the available tasks in each category.' : 'All essay types. Counts show the available tasks in each category.')}</p>
    </>}
  </section>
}
