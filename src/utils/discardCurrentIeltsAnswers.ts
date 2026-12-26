import type { Location } from 'react-router-dom'
import { accountStorageFor } from './accountStorage'
import { discardIeltsAttempt, getIeltsAttemptResumes } from './ieltsAttemptResume'
import { getFullMockCompletedSections } from './ieltsMockCatalog'

/** Delete only the current unfinished paper, retaining submitted results and other drafts. */
export async function discardCurrentIeltsAnswers(owner: string, route: Pick<Location, 'pathname' | 'search' | 'state'>, mockId?: string) {
  const completed = new Set(mockId ? getFullMockCompletedSections(mockId) : [])
  const isOverview = /^\/mock\/ielts\//.test(route.pathname)
  const keys = new Set(getIeltsAttemptResumes(owner).filter(attempt => {
    const context = attempt.state as { mock?: { id?: string; section?: 'listening' | 'reading' | 'writing' | 'speaking' } } | null
    const scope = context?.mock?.id ?? new URLSearchParams(attempt.search).get('mock') ?? undefined
    if (scope !== mockId || (!isOverview && attempt.pathname !== route.pathname)) return false
    return !context?.mock?.section || !completed.has(context.mock.section)
  }).map(attempt => attempt.sessionKey))
  const match = route.pathname.match(/^\/(?:test\/(reading|listening)|ielts\/(writing|speaking)\/test)\/([^/]+)$/)
  if (match) {
    const [, objective, productive, id] = match
    const skill = objective ?? productive
    if (!completed.has(skill as 'listening' | 'reading' | 'writing' | 'speaking')) {
      const suffix = mockId ? `:mock:${mockId}` : ''
      if (objective) keys.add(id === 'random' ? accountStorageFor(owner).getItem('ielts_test_route_reading_random') ?? `ielts_test_session_${id}${suffix}` : `ielts_test_session_${id}${suffix}`)
      else if (skill === 'writing') keys.add(`profai:writing:draft:${owner}:${id}${suffix}:session`)
      else {
        keys.add(`profai:speaking:examiner:test:${id}${suffix}`)
        if (!mockId) keys.add(`profai:speaking:day:${id}`)
      }
    }
  }
  // Sequential updates keep each registry deletion based on the latest registry.
  for (const key of keys) await discardIeltsAttempt(owner, key)
}
