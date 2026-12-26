import { Layers3 } from 'lucide-react'
import { useId } from 'react'
import { useCopy } from '@/i18n/interface'
import { writingCategories, type WritingCatalogMode, type WritingCategoryId } from '@/utils/writingCatalogCategories'
import '@/styles/writing-catalog.css'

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
  const typeId = useId()
  const categories = writingCategories(mode)
  return <section className="writing-filters" aria-labelledby={headingId}>
    <h3 id={headingId}>{c('Practice content')}</h3>
    <div className="writing-mode-switch" role="group" aria-label={c('Writing practice')}>
      {([{ id: 'full', label: 'Full Test' }, { id: 'task1', label: 'Task 1' }, { id: 'task2', label: 'Task 2' }] as const).map(({ id, label }) =>
        <button key={id} type="button" aria-pressed={mode === id} onClick={() => onChange(id, 'all')}><strong>{c(label)}</strong></button>)}
    </div>
    {mode !== 'full' && <label className="writing-type-field" htmlFor={typeId}>
      <span>{c(mode === 'task1' ? 'Task 1 question types' : 'Task 2 essay types')}</span>
      <select id={typeId} value={category} onChange={event => onChange(mode, event.target.value as WritingCategoryId | 'all')}>
        <option value="all">{c('All types')} ({modeCounts[mode]})</option>
        {categories.map(item => <option key={item.id} value={item.id}>{c(item.label)} ({counts[item.id] ?? 0})</option>)}
      </select>
    </label>}
    {mode === 'full' && <p className="writing-full-note"><Layers3 size={13} aria-hidden="true" />{c('Both tasks · 60 min')}</p>}
  </section>
}
