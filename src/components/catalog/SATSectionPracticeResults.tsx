import { useNavigate } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import UiText from '@/components/common/UiText'
import { useCopy } from '@/i18n/interface'
import type { SATCatalogSectionResult } from '@/features/sat/catalogResults'

export default function SATSectionPracticeResults({ results }: { results: SATCatalogSectionResult[] }) {
  const navigate = useNavigate()
  const { c } = useCopy()
  if (!results.length) return null
  return <div className="catalog-practice-results sat-section-results"><p><UiText text="Section practice" /></p><ul>{results.map(result => <li key={result.section}>
    <button type="button" onClick={() => navigate(`/sat/results/${encodeURIComponent(result.attempt.attemptId)}`, { state: { returnTo: '/sat/mocks' } })} aria-label={c('Review {{value1}} result', { value1: result.section === 'math' ? 'Math' : 'Reading & Writing' })}>
      <span><UiText text={result.section === 'math' ? 'Math' : 'Reading & Writing'} /><small><UiText text={`${result.correct}/${result.total} correct`} /></small></span>
      <strong>{result.score}<small>/800</small></strong><ArrowUpRight size={15} aria-hidden="true" />
    </button>
  </li>)}</ul></div>
}
