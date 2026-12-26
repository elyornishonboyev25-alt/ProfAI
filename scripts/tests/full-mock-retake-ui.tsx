import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import MockIELTS from '@/pages/MockIELTS'
import MockIELTSRun from '@/pages/MockIELTSRun'
import i18n from '@/i18n'
import FullMockSectionGate from '@/components/ielts/FullMockSectionGate'
import { getFullMockCatalog, getFullMockCompletedSections, getFullMockResults, retakeFullMock, saveFullMockSectionResult } from '@/utils/ieltsMockCatalog'
import { accountStorageFor } from '@/utils/accountStorage'
import { useAuthStore } from '@/store/authStore'

export async function run() {
  localStorage.clear()
  await i18n.changeLanguage('en')
  const element = document.getElementById('root')!
  const root = createRoot(element)
  const mock = getFullMockCatalog().find(mock => mock.fullyReady)!
  const storage = accountStorageFor('guest')
  let state: unknown
  function Runner() { state = useLocation().state; return <div data-runner>Fresh test</div> }
  try {
    for (const item of mock.sections) {
      saveFullMockSectionResult(mock.id, item.key, { band: 7, testId: item.launchPath!.split('/').pop()!, completedAt: '2026-10-12' })
      storage.setItem(`profai:full-mock:intro:v1:${mock.id}:${item.key}`, 'started')
    }
    saveFullMockSectionResult('full-mock-2', 'listening', { band: 8, testId: 'untouched', completedAt: '2026-10-12' })
    const listeningId = mock.sections[0].launchPath!.split('/').pop()!
    const readingId = mock.sections[1].launchPath!.split('/').pop()!
    const writingId = mock.sections[2].launchPath!.split('/').pop()!
    const listeningKey = `ielts_test_session_${listeningId}:mock:${mock.id}`
    storage.setItem(listeningKey, JSON.stringify({ isTestActive: true, audioDone: true, audioFinishedAt: Date.now() - 120000, answers: { old: 'Answer' } }))
    storage.setItem(`ielts_test_session_${readingId}:mock:${mock.id}`, JSON.stringify({ isTestActive: true, deadline: Date.now() - 1000 }))
    storage.setItem(`profai:writing:draft:guest:${writingId}:mock:${mock.id}:session`, 'old-deadline')
    storage.setItem(`ielts_test_session_${listeningId}`, 'standalone-session')
    accountStorageFor('another-account').setItem('smarttest:full-mock-results:v1', 'other-account-results')
    await act(async () => root.render(<MemoryRouter initialEntries={['/mock/ielts']}><Routes>
      <Route path="/mock/ielts" element={<MockIELTS embedded />} />
      <Route path="/mock/ielts/:mockId" element={<MockIELTSRun />} />
      <Route path="/test/:type/:id" element={<FullMockSectionGate><Runner /></FullMockSectionGate>} />
    </Routes></MemoryRouter>))
    const search = element.querySelector<HTMLInputElement>('[aria-label="Search full mocks"]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(search, mock.title)
      search.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
    const completedCard = element.querySelector('.tl-fullmock-card')!
    assert.equal(completedCard.tagName, 'ARTICLE', 'No invalid nested interactive buttons')
    assert.ok(completedCard.textContent?.includes('View results'), 'Completed results remain accessible without resetting the attempt')
    assert.ok(completedCard.textContent?.includes('Overall band'))
    assert.equal(completedCard.textContent?.includes('4/4 completed'), false, 'Catalog rows show section chips, not a completion counter')
    assert.equal(completedCard.querySelector(`[aria-label="Retake Full Mock ${mock.index}"]`), null, 'Catalog actions preserve completed attempts')
    await act(async () => completedCard.querySelector<HTMLButtonElement>(`[aria-label="Review Full Mock ${mock.index}"]`)!.click())
    assert.ok(element.querySelector('.full-mock-results'))
    assert.equal(getFullMockCompletedSections(mock.id).length, 4, 'Opening results cannot reset a completed attempt')
    await act(async () => { assert.equal(retakeFullMock(mock.id), true) })
    assert.equal(element.querySelector('video'), null, 'Retake has no video gate')
    assert.equal(element.querySelector('[data-runner]'), null, 'Retake waits for readiness confirmation')
    assert.ok(element.querySelector('.mrp-header .mock-run-start'), 'Retake starts with the mode choice')
    assert.deepEqual(getFullMockCompletedSections(mock.id), [])
    assert.equal(getFullMockResults('full-mock-2').listening?.band, 8)
    assert.equal(storage.getItem(listeningKey), null, 'Previous final-audio countdown cannot submit a retake')
    assert.equal(storage.getItem(`ielts_test_session_${readingId}:mock:${mock.id}`), null)
    assert.equal(storage.getItem(`profai:writing:draft:guest:${writingId}:mock:${mock.id}:session`), null)
    assert.equal(storage.getItem(`ielts_test_session_${listeningId}`), 'standalone-session')
    assert.equal(accountStorageFor('another-account').getItem('smarttest:full-mock-results:v1'), 'other-account-results')
    const history = JSON.parse(storage.getItem(`smarttest:full-mock-history:v1:${mock.id}`)!)
    assert.equal(history.length, 1)
    assert.equal(history[0].overallBand, 7)
    assert.equal(Object.keys(history[0].sections).length, 4)
    await act(async () => element.querySelector<HTMLButtonElement>('.mrp-header .mock-run-start')!.click())
    assert.equal(element.querySelector('[data-runner]'), null, 'Choosing a mode comes before the exam')
    assert.equal(document.querySelector('.mrp-mode[aria-checked="true"]')?.textContent?.includes('Exam mode'), true, 'Exam mode is preselected')
    await act(async () => [...document.querySelectorAll<HTMLButtonElement>('.mrp-dialog button')].find(button => button.textContent?.includes('Start Listening'))!.click())
    assert.ok(element.querySelector('[data-runner]'), 'Listening starts after explicit readiness confirmation')
    assert.equal((state as { mock: { section: string } }).mock.section, 'listening')
    console.log('PASS: Retake archives all four scores, clears only the selected mock, resets expired timers and intro gates, preserves practice and other accounts')
  } finally { await act(async () => root.unmount()); localStorage.clear(); useAuthStore.setState({ user: null }) }
}
