import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import assert from 'node:assert/strict'
import { MemoryRouter } from 'react-router-dom'
import ListeningPartDownloads from '@/components/ielts/ListeningPartDownloads'
import IELTSReadingInterface from '@/components/IELTSReadingInterface'
import { findCambridgeIeltsTest } from '@/data/cambridgeIeltsTests'
import { useAuthStore } from '@/store/authStore'
import { apiClient } from '@/lib/apiClient'
import type { AuthUser } from '@/types/platform'
import i18n from '@/i18n'

const practiceTest = findCambridgeIeltsTest('cambridge-11-test-2-listening')!

export async function run() {
  await i18n.changeLanguage('en')
  const container = document.getElementById('root')!
  let root = createRoot(container)
  const user = (email: string): AuthUser => ({ id: 'download-owner', email, fullName: 'Owner', role: 'USER', premium: true, level: 1, xp: 0, currentStreak: 0, onboardingCompleted: true })
  const login = (email: string | null) => act(async () => useAuthStore.setState({ user: email ? user(email) : null, accessToken: email ? 'fixture' : null }))
  const mount = () => act(async () => root.render(<ListeningPartDownloads testId={practiceTest.id} sections={practiceTest.sections} />))
  const reset = async () => { await act(async () => root.unmount()); localStorage.clear(); root = createRoot(container) }
  const originalRequest = apiClient.postStream
  const createUrl = URL.createObjectURL
  const revokeUrl = URL.revokeObjectURL
  const click = window.HTMLAnchorElement.prototype.click
  const saved: string[] = []
  let revoked = 0
  URL.createObjectURL = () => 'blob:fixture-download'
  URL.revokeObjectURL = () => { revoked++ }
  window.HTMLAnchorElement.prototype.click = function () { saved.push(this.download) }
  try {
    for (const email of [null, 'other@gmail.com', 'elyornishonboyev000+other@gmail.com']) {
      await login(email); await mount()
      assert.equal(container.querySelector('.listening-part-downloads'), null)
    }
    await login('elyornishonboyev000@gmail.com'); await mount()
    assert.equal(container.querySelectorAll('button').length, 4)
    apiClient.postStream = async (_path, payload) => {
      assert.deepEqual(payload, { mode: 'practice', testId: practiceTest.id, sectionId: practiceTest.sections[2].id })
      return new Response('audio fixture', { headers: { 'Content-Type': 'audio/mpeg' } })
    }
    await act(async () => container.querySelectorAll<HTMLButtonElement>('button')[2].click())
    assert.deepEqual(saved, ['cambridge-11-test-2-listening-part-3.mp3'])
    assert.match(container.textContent!, /download started/)
    await reset()
    assert.equal(revoked, 1)

    // A failed export leaves playback alone and permits retry.
    await mount()
    apiClient.postStream = async () => { throw new Error('Network error') }
    await act(async () => container.querySelector<HTMLButtonElement>('button')!.click())
    assert.match(container.querySelector('[role="alert"]')!.textContent!, /try again/)
    assert.ok([...container.querySelectorAll('button')].every(button => !button.disabled))
    await reset()

    // A late response must never save a file after switching accounts.
    await mount()
    let finish!: (response: Response) => void
    apiClient.postStream = () => new Promise(resolve => { finish = resolve })
    await act(async () => container.querySelector<HTMLButtonElement>('button')!.click())
    assert.ok([...container.querySelectorAll('button')].every(button => button.disabled))
    await login('other@gmail.com')
    await act(async () => finish(new Response('audio', { headers: { 'Content-Type': 'audio/mpeg' } })))
    assert.equal(saved.length, 1)
    assert.equal(container.querySelector('.listening-part-downloads'), null)
    await reset()

    await login('elyornishonboyev000@gmail.com')
    for (const mode of ['practice', 'simulation'] as const) {
      await act(async () => root.render(<MemoryRouter><IELTSReadingInterface test={practiceTest} launchPreset={{ mode }} onComplete={() => {}} onExit={() => {}} /></MemoryRouter>))
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 2400)) })
      const play = [...container.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Play')
      assert.ok(play, `${mode}: start the actual test`)
      await act(async () => play.click())
      assert.equal(container.querySelectorAll('.listening-part-downloads button').length, mode === 'practice' ? 4 : 0)
      await reset()
    }

    const m4aTest = findCambridgeIeltsTest('cambridge-14-test-1-listening')!
    await act(async () => root.render(<ListeningPartDownloads testId={m4aTest.id} sections={m4aTest.sections} />))
    apiClient.postStream = async (_path, payload) => {
      assert.deepEqual(payload, { mode: 'practice', testId: m4aTest.id, sectionId: m4aTest.sections[3].id })
      return new Response('m4a fixture', { headers: { 'Content-Type': 'audio/mp4' } })
    }
    await act(async () => container.querySelectorAll<HTMLButtonElement>('button')[3].click())
    assert.equal(saved.at(-1), 'cambridge-14-test-1-listening-part-4.m4a')
    assert.match(container.textContent!, /download started/)
  } finally {
    apiClient.postStream = originalRequest
    URL.createObjectURL = createUrl; URL.revokeObjectURL = revokeUrl
    window.HTMLAnchorElement.prototype.click = click
    await act(async () => root.unmount())
  }
  console.log('PASS Listening downloads: exact owner, separate parts, failure/retry, account changes and practice-only integration')
}
