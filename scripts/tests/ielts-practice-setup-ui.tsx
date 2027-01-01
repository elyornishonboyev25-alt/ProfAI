import assert from 'node:assert/strict'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import IELTSReadingInterface from '@/components/IELTSReadingInterface'
import { workspaceReading } from '../fixtures/ielts-workspace'
import { accountStorageFor } from '@/utils/accountStorage'
import { useAuthStore } from '@/store/authStore'
import i18n from '@/i18n'

export async function run() {
  localStorage.clear()
  useAuthStore.setState({ user: null })
  await i18n.changeLanguage('en')
  const container = document.getElementById('root')!
  let root = createRoot(container)
  const storage = accountStorageFor('guest')
  const key = `ielts_test_session_${workspaceReading.id}`
  const mount = () => act(async () => root.render(<MemoryRouter><IELTSReadingInterface test={workspaceReading} launchPreset={{ mode: 'practice', setupOnly: true }} onComplete={() => {}} onExit={() => {}} /></MemoryRouter>))
  const changeTime = (value: string) => act(async () => {
    const input = container.querySelector<HTMLInputElement>('[aria-label="Reading practice time in minutes"]')!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const start = () => [...container.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.trim() === 'Start Training Session')!
  try {
    await mount()
    assert.equal(Boolean(container.querySelector('[role="dialog"]')), false, 'Opening a full test shows the mode choice first')
    const practice = [...container.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.trim() === 'Enter Practice Library')!
    await act(async () => practice.click())
    assert.ok(container.querySelector('[role="dialog"]'), 'Practice opens session settings')
    assert.equal(container.querySelector('.reading-toolbar'), null, 'Opening settings never starts an attempt')
    await act(async () => { await i18n.changeLanguage('uz') })
    assert.equal(container.querySelector('#ielts-setup-title')?.textContent, 'Mashg‘ulotni sozlang')
    await act(async () => { await i18n.changeLanguage('ru') })
    assert.equal(container.querySelector('#ielts-setup-title')?.textContent, 'Настройте занятие')
    await act(async () => { await i18n.changeLanguage('en') })
    const parts = [...container.querySelectorAll<HTMLButtonElement>('.ielts-setup-dialog button[aria-pressed]')]
    assert.equal(parts.length, 3)
    assert.ok(parts.every(button => button.getAttribute('aria-pressed') === 'true'))
    await act(async () => { parts[0].click(); parts[2].click() })
    await changeTime('4')
    assert.equal(start().disabled, true, 'Invalid durations cannot start the paper')
    await changeTime('23')
    assert.equal(start().disabled, false)
    await act(async () => start().click())
    const ready = container.querySelector<HTMLButtonElement>('.ielts-ready__start')
    assert.ok(ready, 'Confirm the practice instructions before timing the selected passage')
    await act(async () => ready.click())
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 400)) })
    await act(async () => window.dispatchEvent(new Event('pagehide')))
    const saved = JSON.parse(storage.getItem(key)!)
    assert.deepEqual(saved.selectedParts, [1], 'Only the selected original passage is delivered')
    assert.equal(saved.customTime, 23)
    assert.ok(saved.deadline > Date.now(), 'Reading timer starts after confirmation')
    const deadline = saved.deadline
    await act(async () => root.unmount())
    root = createRoot(container)
    await mount()
    assert.equal(Boolean(container.querySelector('[role="dialog"]')), false, 'Resume does not reopen or reset setup')
    await act(async () => window.dispatchEvent(new Event('pagehide')))
    assert.equal(JSON.parse(storage.getItem(key)!).deadline, deadline)
    assert.deepEqual(JSON.parse(storage.getItem(key)!).selectedParts, [1])
    console.log('PASS: per-paper practice setup, original part selection, custom minute validation, explicit start and persistent resume deadline')
  } finally { await act(async () => root.unmount()) }
}
