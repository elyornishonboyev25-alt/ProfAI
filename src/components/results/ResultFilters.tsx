import { BookOpen, Headphones, Layers3, Mic, PenLine, Sigma, Trophy } from 'lucide-react'
import { useCopy } from '@/i18n/interface'
import type { ResultRecord } from '@/utils/resultsHistory'

export const RESULT_FILTERS = [
  { key: 'all', exam: 'all', label: 'All results', icon: Layers3 },
  { key: 'ielts', exam: 'IELTS', label: 'IELTS', icon: BookOpen },
  { key: 'sat', exam: 'SAT', label: 'SAT', icon: Sigma },
  { key: 'reading', exam: 'IELTS', label: 'Reading', icon: BookOpen },
  { key: 'listening', exam: 'IELTS', label: 'Listening', icon: Headphones },
  { key: 'writing', exam: 'IELTS', label: 'Writing', icon: PenLine },
  { key: 'speaking', exam: 'IELTS', label: 'Speaking', icon: Mic },
  { key: 'mock', exam: 'IELTS', label: 'Full mocks', icon: Trophy },
  { key: 'sat-reading-writing', exam: 'SAT', label: 'English', icon: BookOpen },
  { key: 'sat-math', exam: 'SAT', label: 'Math', icon: Sigma },
  { key: 'sat-mock', exam: 'SAT', label: 'Full mocks', icon: Trophy },
] as const

export type ResultFilterKey = typeof RESULT_FILTERS[number]['key']

const RESULT_CARD_KEYS = ['all', 'reading', 'listening', 'writing', 'speaking', 'mock', 'sat-math', 'sat-reading-writing', 'sat-mock'] as const

export function matchesResultFilter(record: ResultRecord, key: ResultFilterKey) {
  if (key === 'all') return true
  if (key === 'ielts' || key === 'sat') return record.exam === (key === 'ielts' ? 'IELTS' : 'SAT')
  if (key.startsWith('sat-')) {
    const section = key === 'sat-mock' ? 'full' : key === 'sat-math' ? 'math' : 'reading-writing'
    return record.exam === 'SAT' && record.satSection === section
  }
  return record.exam === 'IELTS' && record.skill === key
}

export default function ResultFilters({ records, value, onChange }: {
  records: ResultRecord[]
  value: ResultFilterKey
  onChange: (value: ResultFilterKey) => void
}) {
  const { c } = useCopy()
  const renderFilter = (item: typeof RESULT_FILTERS[number]) => {
    const matching = records.filter(record => matchesResultFilter(record, item.key))
    const latest = item.key === 'all' ? null : [...matching].sort((a, b) => b.completedAt - a.completedAt).find(record => record.score)
    const active = value === item.key
    const Icon = item.icon
    const label = item.exam === 'SAT' ? `SAT ${c(item.label)}` : c(item.label)
    return <button
      type="button"
      key={item.key}
      data-exam-filter={item.key === 'all' ? item.key : undefined}
      data-result-filter={item.key === 'all' ? undefined : item.key}
      data-result-exam={item.exam}
      aria-pressed={active}
      className={`mr-glass mr-filter${item.key === 'all' ? ' mr-all-results' : ''}${active ? ' is-active' : ''}`}
      onClick={() => onChange(item.key)}
    >
      <span className="mr-filter-icon"><Icon aria-hidden="true" /></span>
      <span className="mr-filter-copy">
        <small>{item.key === 'all' ? 'IELTS + SAT' : item.exam}</small>
        <strong>{label}</strong>
      </span>
      <span className="mr-filter-meta">
        <b>{matching.length}</b>
        <small>{latest?.score ? `${c('Latest')} ${latest.score.value}` : c(matching.length === 1 ? 'result' : 'results')}</small>
      </span>
    </button>
  }

  return <section aria-label={c('Filter results')}>
    <div className="mr-filters" role="group" aria-label={c('Filter results')}>
      {RESULT_CARD_KEYS.map(key => renderFilter(RESULT_FILTERS.find(item => item.key === key)!))}
    </div>
  </section>
}
