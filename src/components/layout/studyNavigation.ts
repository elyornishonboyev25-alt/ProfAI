import { createContext } from 'react'

export const SidebarActive = createContext(false)

// Keep public, onboarding and test player routes outside the study layout.
const studyRoots = new Set([
  'dashboard',
  'owner',
  'practice',
  'explore',
  'academic-skills',
  'vocabulary',
  'articles',
  'podcast',
  'shadowing-lab',
  'admission',
  'community',
  'leaderboard',
  'learning-center',
  'account',
  'u',
  'profile',
  'ai-tutor',
  'premium',
  'tools',
  'results',
  'sat',
  'ielts',
])

export function isStudyDestination(path: string) {
  return studyRoots.has(path.split('/')[1])
}
