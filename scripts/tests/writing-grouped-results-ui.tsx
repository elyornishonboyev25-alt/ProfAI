import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import Profile from '@/pages/Profile'
import i18n from '@/i18n'
import { apiClient } from '@/lib/apiClient'
import { useAuthStore } from '@/store/authStore'
import { accountStorageFor } from '@/utils/accountStorage'
import { groupWritingAttempts } from '@/utils/writingAttemptGroups'
import { getResultsHistory } from '@/utils/resultsHistory'
import { getFullMockCatalog, saveFullMockSectionResult } from '@/utils/ieltsMockCatalog'
import type { WritingAnalysisEntry } from '@/utils/writingAnalysisStorage'

const base = { timeSpent: 3600, timerEnabled: true, taskAchievement: 6.5, coherenceCohesion: 7, lexicalResource: 7, grammaticalRange: 7, summary: '', strengths: [], improvements: [], errors: [], correctedVersion: '', xpAwarded: 0 }
function entry(taskType: 'task1' | 'task2', id: string, savedAt: string, attemptId?: string): WritingAnalysisEntry {
  return { ...base, attemptKey: id, taskType, savedAt, testId: `writing-full-5-${taskType === 'task1' ? 'task-1' : 'task-2'}`,
    testTitle: `Full Writing Test 5 · ${taskType === 'task1' ? 'Task 1' : 'Task 2'}`, studentResponse: taskType === 'task1' ? 'First original report.' : 'Second original essay.',
    wordCount: taskType === 'task1' ? 189 : 285, overallBand: taskType === 'task1' ? 7 : 6.5,
    ...(taskType === 'task2' ? { taskAchievement: 6, coherenceCohesion: 6.5, lexicalResource: 6.5, grammaticalRange: 6 } : {}),
    fullTest: { id: 'writing-full-5', overallBand: 6.5, ...(attemptId ? { attemptId } : {}) } }
}

export async function run() {
  await i18n.changeLanguage('en')
  localStorage.clear()
  const owner = 'grouped-writing-owner'
  const root = createRoot(document.getElementById('root')!)
  const previousUser = useAuthStore.getState().user
  const originalGet = apiClient.get
  apiClient.get = (async () => { throw new Error('offline') }) as typeof apiClient.get
  useAuthStore.setState({ user: { id: owner, fullName: 'Writing QA', role: 'USER' } as any })
  try {
    const legacy = [entry('task1', 'legacy-1', '2026-12-11T13:00:00Z'), entry('task2', 'legacy-2', '2026-12-11T13:00:00.050Z')]
    assert.equal(groupWritingAttempts(legacy).length, 1, 'Existing paired reports become one result')
    assert.equal(groupWritingAttempts([...legacy, entry('task1', 'retake-1', '2026-12-11T14:00:00Z'), entry('task2', 'retake-2', '2026-12-11T14:00:00.050Z')]).length, 2, 'Retakes of the same paper remain separate')
    const simultaneous = ['first', 'second'].flatMap(id => [entry('task1', `${id}-1`, '2026-12-11T14:00:00Z', id), entry('task2', `${id}-2`, '2026-12-11T14:00:00Z', id)])
    assert.equal(groupWritingAttempts(simultaneous).length, 2)
    for (const group of groupWritingAttempts(simultaneous)) assert.equal(new Set(group.entries.map(item => item.fullTest?.attemptId)).size, 1, 'Explicit IDs cannot mix attempts even with identical timestamps and scores')
    assert.equal(groupWritingAttempts([legacy[0], { ...legacy[1], fullTest: undefined }]).length, 2, 'Standalone Writing tasks are never grouped by title')
    accountStorageFor(owner).setItem(`smarttest-writing-analysis-v1:${owner}`, JSON.stringify(legacy))
    const remote = legacy.map((item, index) => ({ id: `synced-${index}`, completedAt: item.savedAt, percentage: 72, finalScore: 6.5, xpEarned: 0,
      test: { id: 'writing-full-5', title: 'Full Writing Test 5', category: 'IELTS', difficulty: 'MEDIUM' }, assessment: { sourceKey: `writing-full-writing-full-5-${item.attemptKey}`, skill: 'IELTS_WRITING', score: 6.5, maxScore: 9 } }))
    const history = getResultsHistory(owner, [], remote as any)
    assert.equal(history.length, 1, 'Both local tasks and their synced summary produce a single result')
    assert.equal(history[0].score?.value, '6.5', 'The saved weighted section band is used instead of averaging rounded task bands')
    assert.equal(history[0].writing?.entries.length, 2)
    assert.deepEqual(history[0].stats, [], 'Criterion scores and words move into Analyze')
    assert.equal(getResultsHistory('other-account', []).length, 0)
    await act(async () => root.render(<MemoryRouter><Profile /></MemoryRouter>))
    const row = document.querySelector('.mr-writing-row')!
    assert.equal(document.querySelectorAll('.mr-rows>.mr-row').length, 1)
    assert.equal(row.querySelector('.mr-score b')?.textContent, '6.5')
    assert.equal(document.querySelector('[data-result-filter="writing"] .mr-filter-meta>b')?.textContent, '1')
    const toggle = row.querySelector<HTMLButtonElement>('.mr-writing-toggle')!
    assert.equal(toggle.getAttribute('aria-expanded'), 'false')
    await act(async () => toggle.click())
    assert.deepEqual([...row.querySelectorAll('.mr-writing-task-band b')].map(item => item.textContent), ['7.0', '6.5'])
    await act(async () => row.querySelectorAll<HTMLButtonElement>('.mr-mock-analyze')[1].click())
    assert.equal(document.querySelector('.wr-annotated')?.textContent, 'Second original essay.')
    assert.equal(document.querySelector('.wr-word-count strong')?.textContent, '285')
    assert.equal(document.querySelector('[data-writing-criterion="TA"] dd>strong')?.textContent, '6.0')
    await act(async () => document.querySelector<HTMLButtonElement>('.wr-task-switcher button')!.click())
    assert.equal(document.querySelector('.wr-annotated')?.textContent, 'First original report.')
    assert.equal(document.querySelector('.wr-word-count strong')?.textContent, '189')
    assert.deepEqual([...document.querySelectorAll('[data-writing-criterion] dd>strong')].map(item => item.textContent), ['6.5', '7.0', '7.0', '7.0'])
    await act(async () => document.querySelector<HTMLButtonElement>('.wr-breadcrumbs button')!.click())
    assert.equal(document.querySelector('.mr-writing-toggle')?.getAttribute('aria-expanded'), 'true', 'Returning from Analyze keeps the task panel open')
    const mock = getFullMockCatalog()[0]
    saveFullMockSectionResult(mock.id, 'writing', { band: 6.5, testId: 'writing-full-5', completedAt: legacy[0].savedAt })
    const mocked = getResultsHistory(owner, [], remote as any)
    assert.equal(mocked.filter(item => item.skill === 'writing').length, 0, 'A Writing section owned by a full IELTS mock does not create another result')
    assert.equal(mocked.filter(item => item.mock).length, 1)
    console.log('PASS: one full Writing result, weighted overall, separate retakes, legacy grouping, synced deduplication, task accordion, criterion/word switching and full-mock ownership')
  } finally {
    await act(async () => root.unmount())
    apiClient.get = originalGet
    useAuthStore.setState({ user: previousUser })
    localStorage.clear()
  }
}
