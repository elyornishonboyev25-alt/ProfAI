import React, { act } from 'react'
import assert from 'node:assert/strict'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router-dom'
import SATSectionTabs from '../../src/components/sat/SATSectionTabs'
import InProcessPanel from '../../src/components/tests/InProcessPanel'
import i18n from '../../src/i18n'
import { getSATSectionTest, SAT_TEST_CATALOG } from '../../src/features/sat/catalog'
import { satRunSearch } from '../../src/features/sat/sessionTest'
import { createSATAttempt } from '../../src/features/sat/practiceTest4'
import { loadSATAttempt, saveSATAttempt } from '../../src/features/sat/attemptStorage'
import { useAuthStore } from '../../src/store/authStore'

const container = document.getElementById('root')!
function Location() {
  const location = useLocation()
  return <output data-location>{location.pathname}{location.search}</output>
}

export async function run() {
  await i18n.changeLanguage('en')
  localStorage.clear()
  useAuthStore.setState({ user: { id: 'sat-resume-user' } as never })
  const root = createRoot(container)
  const originalConfirm = window.confirm
  const refresh = async () => act(async () => { await new Promise(resolve => setTimeout(resolve, 100)) })
  const links = () => [...container.querySelectorAll<HTMLAnchorElement>('section[aria-label="Unfinished SAT tests"] a')]
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={['/sat/in-process']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><SATSectionTabs section="in-process" /><InProcessPanel exam="SAT" /><Location /></MemoryRouter>))
    assert.equal(links().length, 0, 'No resume banner before starting a test')

    const full = SAT_TEST_CATALOG[1]
    const math = getSATSectionTest(2, 'math')
    const reading = getSATSectionTest(3, 'reading-writing')
    const attempts = [full, math, reading].map(test => createSATAttempt(test.id, test.modules, 'practice'))
    attempts[1].answers[math.modules[0].questions[0].id] = '42'
    attempts[1].currentQuestionIndex = 3
    attempts.forEach(attempt => saveSATAttempt(attempt))
    const finished = createSATAttempt(SAT_TEST_CATALOG[4].id, SAT_TEST_CATALOG[4].modules, 'practice')
    saveSATAttempt({ ...finished, status: 'submitted', submittedAt: Date.now() })
    const terminated = createSATAttempt(SAT_TEST_CATALOG[5].id, SAT_TEST_CATALOG[5].modules, 'exam')
    saveSATAttempt({ ...terminated, status: 'terminated' })
    await refresh()
    assert.equal(links().length, 3, 'Only active attempts appear, including all section types')
    assert.deepEqual(new Set(links().map(link => link.getAttribute('href'))), new Set([
      `/sat/mock/1/run${satRunSearch(full)}`, `/sat/mock/2/run${satRunSearch(math, 'math')}`, `/sat/mock/3/run${satRunSearch(reading, 'reading-writing')}`,
    ]))
    assert.ok(container.querySelector('section[aria-label="Unfinished SAT tests"]'), 'Saved tests have one dedicated In process section')
    await act(async () => links().find(link => link.getAttribute('href') === `/sat/mock/2/run${satRunSearch(math, 'math')}`)!.click())
    assert.equal(container.querySelector('[data-location]')!.textContent, `/sat/mock/2/run${satRunSearch(math, 'math')}`)
    assert.equal(loadSATAttempt(math.id)!.answers[math.modules[0].questions[0].id], '42')
    assert.equal(loadSATAttempt(math.id)!.currentQuestionIndex, 3, 'Resume preserves the saved question')

    window.confirm = () => { throw new Error('Native confirmation must not be used') }
    const dismiss = () => container.querySelector<HTMLButtonElement>(`[aria-label="Delete unfinished test: ${math.title}"]`)!
    await act(async () => dismiss().click())
    assert.ok(document.querySelector('[role="alertdialog"]'))
    await act(async () => [...document.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Keep test')!.click())
    assert.ok(loadSATAttempt(math.id), 'Cancelling keeps saved progress')
    await act(async () => dismiss().click())
    await act(async () => [...document.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Delete progress')!.click())
    await refresh()
    assert.equal(loadSATAttempt(math.id), null)
    assert.equal(links().length, 2)
    assert.ok(loadSATAttempt(full.id), 'Removing one attempt preserves the others')
    await act(async () => useAuthStore.setState({ user: { id: 'another-sat-user' } as never }))
    assert.equal(links().length, 0, 'Other accounts cannot see the saved attempts')
    saveSATAttempt(attempts[0], 'sat-resume-user')
    assert.equal(loadSATAttempt(full.id), null, 'An exit checkpoint stays with its original owner after account switching')
    await act(async () => useAuthStore.setState({ user: { id: 'sat-resume-user' } as never }))
    assert.equal(links().length, 2, 'Returning to the owner restores their resume buttons')
    const restart = container.querySelector<HTMLButtonElement>(`[aria-label="Start again: ${full.title}"]`)!
    assert.ok(restart, 'Saved tests offer an explicit restart action')
    await act(async () => restart.click())
    const dialog = () => document.querySelector('[role="alertdialog"]')!
    await act(async () => [...dialog().querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Cancel')!.click())
    assert.ok(loadSATAttempt(full.id), 'Cancelling a restart keeps answers')
    await act(async () => restart.click())
    await act(async () => [...dialog().querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Start again')!.click())
    await refresh()
    assert.equal(loadSATAttempt(full.id), null, 'Confirmed restart removes only the unfinished attempt')
    assert.match(container.querySelector('[data-location]')!.textContent!, /^\/mock\/sat\/1/)
    assert.equal(loadSATAttempt(finished.testId)?.status, 'submitted', 'Completed results are preserved')
    console.log('SAT resume: empty state, active statuses, section URLs, saved progress, dismissal and account isolation passed.')
  } finally {
    window.confirm = originalConfirm
    await act(async () => root.unmount())
  }
}
