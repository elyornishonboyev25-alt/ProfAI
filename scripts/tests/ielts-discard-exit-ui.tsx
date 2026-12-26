import assert from 'node:assert/strict'
import { act, useCallback } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import IeltsTestExitGuard from '@/components/ielts/IeltsTestExitGuard'
import MockIELTSRun from '@/pages/MockIELTSRun'
import { useActiveTest } from '@/hooks/useActiveTest'
import { useIeltsAttemptResume } from '@/hooks/useIeltsAttemptResume'
import { useSessionCheckpoint } from '@/hooks/useSessionCheckpoint'
import { accountStorageFor } from '@/utils/accountStorage'
import { getIeltsAttemptResumes } from '@/utils/ieltsAttemptResume'
import { getFullMockCatalog, getFullMockResults, saveFullMockSectionResult, fullMockLaunchState } from '@/utils/ieltsMockCatalog'
import { readTestAudio, saveTestAudio } from '@/utils/testAudioStorage'
import { useAuthStore } from '@/store/authStore'
import i18n from '@/i18n'

export async function run() {
  await i18n.changeLanguage('en')
  localStorage.clear()
  const owner = 'discard-exit-qa'
  const oldUser = useAuthStore.getState().user
  useAuthStore.setState({ user: { id: owner, fullName: 'QA' } as never })
  const storage = accountStorageFor(owner)
  const element = document.getElementById('root')!
  let root: ReturnType<typeof createRoot> | undefined
  let key = 'ielts_test_session_discard-reading'
  let audioKey = 'discard-test-audio:standalone'
  let flushes = 0
  let exitPath = '/ielts/tests'
  function Runner() {
    const navigate = useNavigate()
    useActiveTest(true)
    useIeltsAttemptResume(true, key, 'Reading draft')
    useSessionCheckpoint(useCallback(() => {
      flushes++
      storage.setItem(key, JSON.stringify({ isTestActive: true, answers: { q1: 'Latest answer' }, audioKey }))
    }, []))
    return <button onClick={() => navigate(exitPath)}>Leave test</button>
  }
  const mount = async (pathname: string, mockId?: string) => {
    if (root) await act(async () => root!.unmount())
    root = createRoot(element)
    await act(async () => root!.render(<MemoryRouter initialEntries={[{ pathname, state: mockId ? fullMockLaunchState(mockId, 'reading') : null }]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Routes><Route path="/test/reading/:id" element={<IeltsTestExitGuard mockId={mockId}><Runner /></IeltsTestExitGuard>} /><Route path="/ielts/tests" element={<h1>Test catalog</h1>} /><Route path="/mock/ielts/:mockId" element={<MockIELTSRun />} /></Routes></MemoryRouter>))
  }
  const click = async (label: string) => {
    const button = [...document.querySelectorAll<HTMLButtonElement>('button')].find(node => node.textContent?.trim() === label)
    assert.ok(button, `Missing ${label}`)
    await act(async () => { button.click(); await new Promise(resolve => setTimeout(resolve, 20)) })
  }
  try {
    await mount('/test/reading/discard-reading')
    await click('Leave test')
    assert.ok(document.querySelector('[role="alertdialog"]'))
    assert.ok(document.querySelector('.flow-dialog-actions.has-discard'))
    await click('Continue test')
    assert.ok(element.textContent?.includes('Leave test'))
    assert.ok(storage.getItem(key)?.includes('Latest answer'))
    await click('Leave test')
    await click('Save & exit')
    assert.ok(element.textContent?.includes('Test catalog'))
    assert.ok(storage.getItem(key)?.includes('Latest answer'), 'Save and exit still persists the current answers')

    await mount('/test/reading/discard-reading')
    storage.setItem(`${key}:paper`, JSON.stringify({ id: 'discard-reading', sections: [{ id: 'part-1' }] }))
    storage.setItem(`${key}:notes`, 'Private notes')
    storage.setItem(`${key}:annotations:part-1`, 'Private highlights')
    storage.setItem('ielts-note-discard-reading', 'Old note')
    storage.setItem('unrelated-draft', 'Keep this draft')
    accountStorageFor('another-owner').setItem(key, 'Other account answer')
    await saveTestAudio(owner, `${audioKey}:answer:0`, new Blob(['answer']))
    await click('Leave test')
    const beforeCleanup = flushes
    await click('Discard & exit')
    assert.ok(element.textContent?.includes('Test catalog'))
    assert.ok(flushes > beforeCleanup, 'Autosave flushes during detach before deletion')
    assert.equal(storage.getItem(key), null)
    assert.equal(storage.getItem(`${key}:paper`), null)
    assert.equal(storage.getItem(`${key}:notes`), null)
    assert.equal(storage.getItem(`${key}:annotations:part-1`), null)
    assert.equal(storage.getItem('ielts-note-discard-reading'), null)
    assert.equal(getIeltsAttemptResumes(owner).some(item => item.sessionKey === key), false)
    await saveTestAudio(owner, `${audioKey}:answer:0`, new Blob(['late recorder chunk']))
    assert.equal(await readTestAudio(owner, `${audioKey}:answer:0`), null, 'A late recorder event cannot resurrect discarded audio')
    await act(async () => window.dispatchEvent(new Event('pagehide')))
    assert.equal(storage.getItem(key), null, 'Lifecycle events after exit cannot recreate the discarded draft')
    assert.equal(storage.getItem('unrelated-draft'), 'Keep this draft')
    assert.equal(accountStorageFor('another-owner').getItem(key), 'Other account answer')

    const mock = getFullMockCatalog().find(item => item.fullyReady)!
    const reading = mock.sections.find(item => item.key === 'reading')!
    key = `ielts_test_session_${reading.launchPath!.split('/').pop()}:mock:${mock.id}`
    audioKey = 'discard-test-audio:mock'
    saveFullMockSectionResult(mock.id, 'listening', { band: 7, testId: 'submitted-listening', completedAt: '2026-12-26' })
    const submitted = JSON.stringify(getFullMockResults(mock.id).listening)
    exitPath = `/mock/ielts/${mock.id}`
    await mount(reading.launchPath!, mock.id)
    await click('Leave test')
    await click('Discard & exit')
    assert.equal(storage.getItem(key), null)
    assert.ok(element.querySelector('.mrp-header'), 'Discard returns directly to the mock overview')
    assert.equal(element.querySelector('.attempt-entry-card'), null, 'Exiting never asks to replace the same saved attempt again')
    assert.equal(JSON.stringify(getFullMockResults(mock.id).listening), submitted, 'Discarding the current section retains completed mock results')
    console.log('PASS: continue/save/discard exit; cleanup ordering; notes/highlights/audio removal; late chunk protection; other drafts/accounts and submitted mock scores retained')
  } finally {
    if (root) await act(async () => root!.unmount())
    useAuthStore.setState({ user: oldUser })
    localStorage.clear()
  }
}
