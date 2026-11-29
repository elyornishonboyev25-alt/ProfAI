import { useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { getReadingAnalysisHistory } from '@/utils/readingAnalysisStorage'
import { resolveIeltsTestById } from '@/utils/ieltsTestCatalog'
import type { CatalogPracticeResult } from '@/utils/ieltsCatalogResults'
import UiText from '@/components/common/UiText'

export default function CatalogPracticeResults({ results }: { results?: CatalogPracticeResult[] }) {
  const navigate = useNavigate()
  const location = useLocation()
  const owner = useAuthStore(state => state.user?.id)
  if (!results?.length) return null
  const review = (result: CatalogPracticeResult) => {
    if (useAuthStore.getState().user?.id !== owner) return
    const entry = getReadingAnalysisHistory(owner).find(item => item.attemptKey === result.attemptKey && item.testId === result.testId)
    if (!entry?.resultPayload) return
    navigate(`/results/${encodeURIComponent(entry.testId)}`, { state: { result: entry.resultPayload, test: resolveIeltsTestById(entry.testId, entry.resultPayload), returnTo: location.pathname + location.hash } })
  }
  const label = (result: CatalogPracticeResult) => <span>{result.skillLabel && <><UiText text={result.skillLabel} /> · </>}<UiText text={result.label} /></span>
  const score = (result: CatalogPracticeResult) => <strong>{result.maximum === 9 ? result.score.toFixed(1) : result.score}<small>/{result.maximum}</small></strong>
  return <div className="catalog-practice-results"><p><UiText text="Practice results" /></p><ul>{results.map(result => <li key={`${result.skillLabel ?? ''}:${result.label}`}>
    {result.attemptKey ? <button type="button" onClick={() => review(result)}>{label(result)}{score(result)}</button>
      : <span>{label(result)}{score(result)}</span>}
  </li>)}</ul></div>
}
