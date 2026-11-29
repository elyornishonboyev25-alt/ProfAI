import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import IELTSReadingInterface from '@/components/IELTSReadingInterface'
import { workspaceReading } from '../fixtures/ielts-workspace'
import { useAuthStore } from '@/store/authStore'
import i18n from '@/i18n'

export async function run() {
  await i18n.changeLanguage('en')
  useAuthStore.setState({ user: null })
  const element = document.getElementById('root')!
  let root = createRoot(element)
  let attempt = 0
  const mount = async (preset: { mode: 'practice'; setupOnly?: boolean; partIndex?: number; durationMinutes?: number }) => {
    await act(async () => root.unmount())
    localStorage.clear()
    window.sessionStorage.clear()
    root = createRoot(element)
    const paper = { ...workspaceReading, id: `${workspaceReading.id}-mode-entry-${++attempt}` }
    await act(async () => root.render(<MemoryRouter><IELTSReadingInterface test={paper} launchPreset={preset} onComplete={() => {}} onExit={() => {}} /></MemoryRouter>))
  }
  const click = async (label: string) => {
    const button = [...element.querySelectorAll<HTMLButtonElement>('button')].find(e => e.textContent?.trim() === label)
    assert.ok(button, label)
    await act(async () => button.click())
  }
  try {
    for (const preset of [{ mode: 'practice' as const, setupOnly: true }, { mode: 'practice' as const, partIndex: 2, durationMinutes: 20 }]) {
      await mount(preset)
      assert.ok(element.querySelector('.ielts-start-screen'), 'Catalog launches show the mode selection first')
      assert.equal(Boolean(element.querySelector('[role="dialog"]')), false, 'No setup before mode selection')
      assert.equal(Boolean(element.querySelector('.reading-toolbar')), false, 'No test before mode selection')
      await click('Enter Practice Library')
      assert.ok(element.querySelector('.ielts-setup-dialog'), 'Practice opens session settings')
      assert.equal(Boolean(element.querySelector('.reading-toolbar')), false, 'Setup does not start a test')
      if (preset.partIndex) {
        const parts = [...element.querySelectorAll('.ip-part')]
        assert.equal(parts[1]?.getAttribute('aria-pressed'), 'true')
        assert.equal(parts.filter(e => e.getAttribute('aria-pressed') === 'true').length, 1)
      }
      await click('Start Training Session')
      assert.ok(element.querySelector('.reading-toolbar'), 'Training starts only after confirmation')
    }
    await mount({ mode: 'practice', setupOnly: true })
    await click('Launch Final Simulation')
    assert.ok(element.querySelector('.reading-toolbar'), 'Simulation starts through its existing action')
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 350)) })
    assert.equal(Boolean(element.querySelector('.ielts-setup-dialog')), false, 'No setup in Simulation')
    console.log('PASS: full/part catalog entry shows mode choice first; Practice opens settings; selected part survives; explicit training start; Simulation starts directly.')
  } finally {
    await act(async () => root.unmount())
    localStorage.clear()
  }
}
