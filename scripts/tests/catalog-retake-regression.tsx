import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import '@/i18n'
import IELTSWritingTests from '@/pages/IELTSWritingTests'
import IELTSWritingTest from '@/pages/IELTSWritingTest'
import { useAuthStore } from '@/store/authStore'
import { accountStorageFor } from '@/utils/accountStorage'
import { prepareIeltsRetake } from '@/utils/ieltsRetake'
import { getWritingFullTestCatalog } from '@/data/writingTestData'
import { orderProductiveLibrary } from '@/data/cambridgeProductiveTests'
import { lazyWithRetry } from '@/utils/lazyWithRetry'
import { getNextDashboardAchievement } from '@/utils/dashboardAchievement'

export async function run() {
  localStorage.clear()
  const achievement = getNextDashboardAchievement({ metrics: { totalTests: 1, currentStreak: 0, weeklyStudySeconds: 0, averageScore: 0 } } as any)
  assert.equal(achievement.progress, 33, 'Deferred dashboard data preserves fractional achievement progress')
  const storage = accountStorageFor('guest')
  const entry = orderProductiveLibrary(getWritingFullTestCatalog()).find(entry => entry.test.available)!
  const test = entry.test
  const key = `profai:writing:draft:guest:${test.id}:session`
  const submitted = JSON.stringify({ phase: 'submitted', answers: Object.fromEntries(test.tasks.map(task => [task.id, 'Previous answer'])), evaluations: Object.fromEntries(test.tasks.map(task => [task.id, { overallBand: 7 }])) })
  storage.setItem(key, submitted)
  storage.setItem(`${key}:paper`, JSON.stringify(test))
  storage.setItem(key.slice(0, -8), 'old draft')
  storage.setItem('analysis-history-sentinel', 'keep')
  storage.setItem(`${key}:mock:other`, submitted)
  accountStorageFor('another').setItem(key, submitted)
  prepareIeltsRetake('writing', test.id, 'guest')
  assert.equal(storage.getItem(key), null)
  assert.equal(storage.getItem(key.slice(0, -8)), null)
  assert.equal(storage.getItem('analysis-history-sentinel'), 'keep')
  assert.equal(storage.getItem(`${key}:mock:other`), submitted)
  assert.equal(accountStorageFor('another').getItem(key), submitted)
  for (const pending of [{ phase: 'writing', answers: { a: 'draft' } }, { phase: 'submitted', answers: { a: 'pending' }, evaluations: {} }]) {
    storage.setItem(key, JSON.stringify(pending))
    prepareIeltsRetake('writing', test.id, 'guest')
    assert.equal(storage.getItem(key), JSON.stringify(pending))
  }
  const speaking = 'profai:speaking:examiner:test:speaking-full-1'
  storage.setItem(speaking, JSON.stringify({ phase: 'result', evaluation: { source: 'ai' } }))
  prepareIeltsRetake('speaking', 'speaking-full-1', 'guest')
  assert.equal(storage.getItem(speaking), null)
  storage.setItem(key, submitted)
  useAuthStore.setState({ user: { id: 'guest', fullName: 'Retake QA', premium: true, access: { active: true, kind: 'UNLIMITED', tier: 'ELITE', expiresAt: null, daysRemaining: null } } as any, accessToken: 'qa', refreshToken: 'qa' })
  const element = document.createElement('div'); document.body.append(element)
  const root = createRoot(element)
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={['/ielts/writing/tests']}><Routes>
      <Route path="/ielts/writing/tests" element={<IELTSWritingTests />} />
      <Route path="/ielts/writing/test/:id" element={<IELTSWritingTest />} />
    </Routes></MemoryRouter>))
    const card = [...element.querySelectorAll<HTMLButtonElement>('.ielts-catalog-card')].find(card => card.textContent?.includes(`Writing Full Test ${entry.number}`))!
    assert.ok(card)
    await act(async () => card.click())
    assert.equal(element.querySelector('.ielts-writing-review, .writing-review-page'), null, 'Catalog launch opens a fresh Writing test')
    assert.equal(storage.getItem(key), null)
  } finally { await act(async () => root.unmount()); element.remove() }
  let calls = 0
  const Page = lazyWithRetry(async () => { calls++; return { default: () => <p>Ready</p> } })
  await Promise.all([Page.preload(), Page.preload()])
  const preloadRoot = createRoot(document.createElement('div'))
  await act(async () => preloadRoot.render(<Page />))
  assert.equal(calls, 1, 'Preloading and route rendering share one import')
  await act(async () => preloadRoot.unmount())
  useAuthStore.setState({ user: null, accessToken: null, refreshToken: null })
  localStorage.clear()
  console.log('PASS: catalog retake clears completed checkpoints, preserves drafts/history/accounts, and route preloading imports once')
}
