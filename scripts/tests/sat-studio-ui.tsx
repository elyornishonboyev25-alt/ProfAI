import React, { act } from 'react'
import assert from 'node:assert/strict'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import MockSAT from '../../src/pages/MockSAT'
import SATLibrary from '../../src/pages/SATLibrary'
import i18n from '../../src/i18n'
import { useAuthStore } from '../../src/store/authStore'
import { getSATSectionTest } from '../../src/features/sat/catalog'
import { configuredSATModules } from '../../src/features/sat/configuration'
import { loadSATAttempt, saveSATAttempt } from '../../src/features/sat/attemptStorage'
import { createSATAttempt } from '../../src/features/sat/practiceTest4'
import { getSATSessionTest } from '../../src/features/sat/sessionTest'
import { moduleSeconds, pauseModule, resumeModule } from '../../src/features/sat/timing'
import { advanceSATModule, needsSATSectionBreak } from '../../src/features/sat/sectionBreak'

function Location() { const l = useLocation(); return <output data-location>{l.pathname}{l.search}</output> }
export async function run() {
  await i18n.changeLanguage('en')
  localStorage.clear()
  useAuthStore.setState({ user: null })
  const container = document.getElementById('root')!
  const root = createRoot(container)
  let renderId = 0
  const button = (label: string) => [...container.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.trim() === label)!
  const click = async (node: HTMLElement) => act(async () => node.click())
  const mount = async (path: string) => act(async () => root.render(<MemoryRouter key={++renderId} initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Routes><Route path="/mock/sat/:mockId" element={<MockSAT />} /><Route path="/sat/mocks" element={<SATLibrary />} /><Route path="*" element={null} /></Routes><Location /></MemoryRouter>))
  try {
    const full = getSATSectionTest(1)
    const config = { timing: 'custom' as const, customMinutes: 121, breakEnabled: true }
    const modules = configuredSATModules(full.modules, config)
    assert.equal(modules.reduce((sum,m) => sum + m.durationSeconds,0), 121 * 60)
    assert.equal(modules[1].adaptive, full.modules[1].adaptive, 'Custom timing keeps adaptive branches intact')
    assert.throws(() => configuredSATModules(full.modules, { ...config, customMinutes: 0 }))
    const timed = { ...createSATAttempt(full.id, modules, 'practice'), configuration: config }
    timed.moduleDeadlines = { [modules[0].id]: timed.startedAt + modules[0].durationSeconds * 1000 }
    const paused = pauseModule(timed, modules, timed.startedAt + 42000)
    const resumed = resumeModule(paused, modules, timed.startedAt + 900000)
    assert.equal(moduleSeconds(resumed, modules, timed.startedAt + 900000), modules[0].durationSeconds - 42, 'Resuming preserves custom countdown')
    const rw2 = { ...timed, currentModuleIndex: 1 }
    assert.equal(needsSATSectionBreak(rw2,modules),true)
    assert.equal(needsSATSectionBreak({ ...rw2, configuration: { ...config, breakEnabled: false } },modules),false)
    const next = advanceSATModule({ ...timed, configuration: { ...config, breakEnabled: false } },modules,timed.startedAt+1000)
    assert.equal(next.moduleDeadlines[modules[1].id], timed.startedAt + 1000 + modules[1].durationSeconds*1000)

    await mount('/mock/sat/1')
    assert.match(container.querySelector('.ss-summary-stats')!.textContent!,/98Questions4Modules134 minTest time/)
    await click(container.querySelector<HTMLInputElement>('input[name="section"][value="reading-writing"]')!)
    assert.match(container.querySelector('.ss-summary-stats')!.textContent!,/54Questions2Modules64 minTest time/)
    assert.equal(container.querySelector('.ss-break'),null)
    await click(container.querySelector<HTMLInputElement>('input[name="section"][value="math"]')!)
    assert.match(container.querySelector('.ss-summary-stats')!.textContent!,/44Questions2Modules70 minTest time/)
    await click(container.querySelector<HTMLInputElement>('input[name="mode"]:not(:checked)')!)
    assert.ok(container.querySelector<HTMLInputElement>('.ss-custom-minutes')!.disabled)
    assert.ok(button('Start Exam Mode'))
    await click(container.querySelector<HTMLInputElement>('input[name="mode"]:not(:checked)')!)
    await click(container.querySelector<HTMLInputElement>('input[name="section"][value="math"]')!)
    const untimed = [...container.querySelectorAll<HTMLLabelElement>('.ss-timing-row')].find(l=>l.textContent?.includes('Untimed'))!
    await click(untimed.querySelector('input')!)
    assert.match(container.querySelector('.ss-summary-stats')!.textContent!,/Untimed/)
    await click(button('Start Practice Mode'))
    const math = getSATSectionTest(1,'math')
    assert.equal(loadSATAttempt(math.id)?.configuration?.timing,'untimed')
    assert.match(container.querySelector('[data-location]')!.textContent!,/section=math/)

    await mount('/mock/sat/1')
    await click(container.querySelector<HTMLInputElement>('.ss-timing-row input')!)
    await click(button('Start Practice Mode'))
    let saved = loadSATAttempt(full.id)!
    assert.equal(saved.configuration?.timing,'standard')
    assert.ok(saved.moduleDeadlines.rw1)
    saved = { ...saved, answers: { [full.modules[0].questions[0].id]: 'A' }, currentQuestionIndex: 4, notes: { note: 'Keep me' } }
    saveSATAttempt(saved)
    await mount('/mock/sat/1?resume-check=1')
    await click(button('Start Practice Mode'))
    assert.ok(document.querySelector('[role="alertdialog"]'), 'Replacing an active attempt requires confirmation')
    await click([...document.querySelectorAll<HTMLButtonElement>('button')].find(b=>b.textContent==='Keep saved test')!)
    await click(button('Continue Saved Attempt1/98 answered · Practice Mode · original timing preserved'))
    assert.equal(loadSATAttempt(full.id)?.attemptId,saved.attemptId)
    assert.equal(loadSATAttempt(full.id)?.currentQuestionIndex,4)
    assert.equal(loadSATAttempt(full.id)?.notes.note,'Keep me')
    assert.equal(getSATSessionTest(1).totalDurationSeconds,134*60)

    await mount('/sat/mocks')
    assert.equal(container.querySelectorAll('[role="tab"]').length,3, 'saved attempts use the status filter instead of a duplicate primary tab')
    assert.equal(container.querySelector('#sat-tab-in-process'), null)
    assert.equal(container.querySelectorAll('.ss-status button').length,5)
    assert.equal(container.querySelector('.ss-progress'),null, 'Resume remains available without a saved progress counter')
    await click(container.querySelector<HTMLButtonElement>('.ss-status button:nth-child(4)')!)
    assert.equal(container.querySelectorAll('.ss-test-card').length,2, 'Active Math and full mock have separate compact cards')
    await click(container.querySelector<HTMLButtonElement>('.ss-bookmark')!)
    assert.equal(container.querySelector('.ss-bookmark')?.getAttribute('aria-pressed'),'true')
    console.log('SAT studio: section summaries, modes, untimed launch, countdown persistence, exact custom allocation, adaptive data, breaks, replacement protection, saved resume, dynamic filters and bookmarks passed.')
  } finally { await act(async()=>root.unmount()) }
}
