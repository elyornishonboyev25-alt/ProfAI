import { BookOpen, Headphones, Layers3, Mic, PenLine, Sigma, Trophy } from 'lucide-react'
import { useCopy } from '@/i18n/interface'
import type { ResultRecord } from '@/utils/resultsHistory'
import '@/styles/result-filters.css'

export const RESULT_FILTERS = [
  { key: 'all', exam: 'all', label: 'All results', icon: Layers3 },
  { key: 'ielts', exam: 'IELTS', label: 'IELTS', icon: BookOpen },
  { key: 'sat', exam: 'SAT', label: 'SAT', icon: Sigma },
  { key: 'reading', exam: 'IELTS', label: 'Reading', icon: BookOpen },
  { key: 'listening', exam: 'IELTS', label: 'Listening', icon: Headphones },
  { key: 'writing', exam: 'IELTS', label: 'Writing', icon: PenLine },
  { key: 'speaking', exam: 'IELTS', label: 'Speaking', icon: Mic },
  { key: 'mock', exam: 'IELTS', label: 'Full mocks', icon: Trophy },
  { key: 'sat-reading-writing', exam: 'SAT', label: 'Reading & Writing', icon: BookOpen },
  { key: 'sat-math', exam: 'SAT', label: 'Math', icon: Sigma },
  { key: 'sat-mock', exam: 'SAT', label: 'Full mocks', icon: Trophy },
] as const

export type ResultFilterKey = typeof RESULT_FILTERS[number]['key']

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
  const selectedExam = value === 'all' ? null : value === 'sat' || value.startsWith('sat-') ? 'SAT' : 'IELTS'
  return <section className="mr-glass mr-result-filters" aria-label={c('Filter results')}>
    <div className="mr-result-filter-head">
      <div className="mr-exam-switch" role="group" aria-label={c('Filter results')}>
        {(['all', 'ielts', 'sat'] as const).map(key => {
          const active = key === 'all' ? value === 'all' : selectedExam === key.toUpperCase()
          const count = key === 'all' ? records.length : records.filter(record => record.exam === key.toUpperCase()).length
          return <button type="button" key={key} data-exam-filter={key} className={`mr-exam-toggle${key === 'all' ? ' mr-all-results' : ''}${active ? ' is-active' : ''}`} aria-pressed={active} onClick={() => onChange(key)}>
            {key === 'all' && <Layers3 size={17} aria-hidden="true" />}<span>{key === 'all' ? c('All results') : key.toUpperCase()}</span><b>{count}</b>
          </button>
        })}
      </div>
    </div>
    <div className={`mr-exam-filters${selectedExam ? ' is-single-exam' : ''}`}>
      {(['IELTS', 'SAT'] as const).filter(exam => !selectedExam || selectedExam === exam).map(exam => <div className={`mr-exam-group is-${exam.toLowerCase()}`} role="group" aria-label={`${exam} ${c('Filter results')}`} key={exam}>
        <div className="mr-exam-heading"><h2>{exam === 'SAT' ? 'Digital SAT' : exam}</h2><span>{records.filter(record => record.exam === exam).length} {c('results')}</span></div>
        <div className="mr-skill-choices">
          {RESULT_FILTERS.filter(item => item.exam === exam && item.key !== 'ielts' && item.key !== 'sat').map(item => {
            const matching = records.filter(record => matchesResultFilter(record, item.key))
            const latest = [...matching].sort((a, b) => b.completedAt - a.completedAt).find(record => record.score)
            const Icon = item.icon
            return <button type="button" key={item.key} data-result-filter={item.key} aria-pressed={value === item.key} className={`mr-filter mr-skill-choice${value === item.key ? ' is-active' : ''}`} onClick={() => onChange(item.key)}>
              <span className="mr-choice-icon"><Icon size={19} aria-hidden="true" /></span>
              <strong className="mr-choice-label">{c(item.label)}</strong>
              <span className="mr-choice-count"><b>{matching.length}</b><small>{c(matching.length === 1 ? 'result' : 'results')}</small></span>
              <span className="mr-choice-latest">{latest?.score ? <>{c('Latest')} <b>{latest.score.value}</b></> : '\u2014'}</span>
            </button>
          })}
        </div>
      </div>)}
    </div>
  </section>
}
