import i18n from '../../src/i18n'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import assert from 'node:assert/strict'
import AccountProfile from '../../src/pages/AccountProfile'
import Dashboard from '../../src/pages/Dashboard'
import { ProfileAvatar } from '../../src/components/profile/ProfileAvatar'
import { Avatar } from '../../src/features/learningCenter/components'
import { useAuthStore } from '../../src/store/authStore'
import { useProfileIdentitySync } from '../../src/hooks/useProfileIdentitySync'
import { loadOnboardingProfile, saveOnboardingProfile } from '../../src/utils/weeklyPlanner'

const container = document.getElementById('root')!
const root = createRoot(container)
const image = () => container.querySelector('img')!
const input = () => container.querySelector<HTMLInputElement>('#profile-full-name')!
const button = (label: string) => container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!
async function click(element: HTMLElement) {
  assert.ok(element, 'Expected a button')
  await act(async () => element.click())
}
async function type(value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input(), value)
    input().dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function render(content: React.ReactNode) {
  await act(async () => root.render(content))
}

export async function run() {
  await i18n.changeLanguage('en')
  const fallback = () => container.querySelector('.profile-avatar-initials')?.textContent
  await render(<ProfileAvatar name="Saved Learner" src="https://example.test/photo.jpg" />)
  assert.equal(image().getAttribute('src'), 'https://example.test/photo.jpg')
  assert.equal(image().getAttribute('referrerpolicy'), 'no-referrer')
  await act(async () => image().dispatchEvent(new Event('error')))
  assert.equal(fallback(), 'SL', 'Broken photos fall back to initials')
  assert.equal(image(), null, 'No fallback retry loop')
  await render(<ProfileAvatar src="/saved-photo.jpg" />)
  assert.equal(image().getAttribute('src'), '/saved-photo.jpg', 'A new selection replaces a failed photo')
  for (const src of [null, '  ', '/assets/avatars/learner-v3-01.png']) {
    await render(<ProfileAvatar src={src} name="Saved Learner" />)
    assert.equal(fallback(), 'SL')
  }
  await render(<Avatar name="Learner" url="/missing.jpg" />)
  await act(async () => image().dispatchEvent(new Event('error')))
  assert.equal(fallback(), 'L', 'Learning center uses the same fallback')

  const account = {
    fullName: 'Saved Learner', email: 'learner@example.test', nickname: null,
    avatarUrl: '/saved-photo.jpg', level: 1, xp: 0,
    profile: { country: 'Uzbekistan', phone: '12345' },
  }
  let failSave = false
  const writes: Record<string, unknown>[] = []
  globalThis.fetch = async (url, options) => {
    const path = String(url)
    if (path.endsWith('/profile/account') && options?.method === 'PUT') {
      const patch = JSON.parse(String(options.body))
      writes.push(patch)
      if (failSave) return new Response(JSON.stringify({ message: 'Please try again.' }), { status: 503 })
      account.fullName = patch.fullName
      return Response.json({ fullName: account.fullName, profile: account.profile })
    }
    if (path.endsWith('/profile/account')) return Response.json(account)
    if (path.endsWith('/profile/badges')) return Response.json({ badges: [] })
    if (path.endsWith('/dashboard/overview')) return Response.json({
      metrics: { totalTests: 0, averageScore: 0, weeklyStudySeconds: 0, currentRank: null, currentStreak: 0 },
      weeklyProgress: [], recommendedTests: [], activityTimeline: [], miniLeaderboard: [],
    })
    throw new Error(`Unexpected request: ${path}`)
  }
  useAuthStore.setState({ user: {
    id: 'profile-ui-user', fullName: 'Stale Name', avatarUrl: '/stale.jpg', nickname: null,
    email: account.email, role: 'USER', premium: false, xp: 0, level: 1, currentStreak: 0, onboardingCompleted: true,
  }, accessToken: 'test-token' })
  const oldStudyProfile = {
    firstName: 'Old', lastName: 'Onboarding Surname', targetExam: 'IELTS' as const,
    daysToExam: 60, dailyHours: 3, createdAt: '2026-09-01T00:00:00.000Z',
  }
  saveOnboardingProfile(oldStudyProfile, 'profile-ui-user')
  saveOnboardingProfile({ ...oldStudyProfile, firstName: 'Other' }, 'other-user')
  const page = () => <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AccountProfile /><section data-testid="dashboard"><Dashboard /></section></MemoryRouter>
  // Current dashboard shows the learner's initial when there is no nickname and the image cannot load.
  const dashboardInitial = async () => {
    const avatar = container.querySelector('[data-testid="dashboard"] .study-avatar')!
    const img = avatar.querySelector('img')
    if (img) await act(async () => img.dispatchEvent(new Event('error')))
    return avatar.textContent
  }
  await render(page())
  assert.equal(container.querySelector('h1')!.textContent, 'Saved Learner')
  assert.equal(await dashboardInitial(), 'S', 'Dashboard ignores the stale onboarding name')
  assert.equal(useAuthStore.getState().user!.avatarUrl, account.avatarUrl, 'Server photo refreshes the shared session')
  assert.equal(input(), null, 'The editor is hidden until the pencil is clicked')
  await click(button('Edit full name'))
  assert.equal(document.activeElement, input())
  await type('Canceled Name')
  await click(button('Cancel name editing'))
  assert.equal(writes.length, 0)
  assert.equal(input(), null)
  await click(button('Edit full name'))
  assert.equal(input().value, 'Saved Learner')
  await type(' ')
  await click(button('Save name'))
  assert.equal(writes.length, 0, 'Invalid names never reach the API')
  assert.ok(container.querySelector('[role="alert"]'))
  await type('  Updated Learner  ')
  await click(button('Save name'))
  assert.deepEqual(writes[0], { fullName: 'Updated Learner' }, 'Saving a name leaves other profile fields alone')
  assert.equal(container.querySelector('h1')!.textContent, 'Updated Learner')
  assert.equal(useAuthStore.getState().user!.fullName, 'Updated Learner')
  assert.equal(await dashboardInitial(), 'U', 'An already mounted dashboard updates immediately after saving')
  assert.deepEqual(loadOnboardingProfile('profile-ui-user', 'Updated Learner'), {
    ...oldStudyProfile, firstName: 'Updated', lastName: 'Learner',
  }, 'Study setup uses the saved identity while retaining study settings')
  assert.equal(loadOnboardingProfile('profile-ui-user', '  Updated   Family Name ')!.lastName, 'Family Name')
  assert.equal(loadOnboardingProfile('profile-ui-user', 'Updated')!.lastName, '', 'A single name clears the old surname')
  assert.equal(loadOnboardingProfile('other-user')!.firstName, 'Other', 'Another account is unaffected')
  assert.equal(JSON.parse(localStorage.getItem('smart-test-pro-auth-v2')!).state.user.fullName, 'Updated Learner')
  assert.equal(input(), null)
  await render(null)
  await render(page())
  assert.equal(container.querySelector('h1')!.textContent, 'Updated Learner', 'Saved name survives remounting')
  assert.equal(await dashboardInitial(), 'U', 'Dashboard retains the saved name after returning')

  failSave = true
  await click(button('Edit full name'))
  await type('Retry Learner')
  await click(button('Save name'))
  assert.equal(input().value, 'Retry Learner', 'Failed saves keep the draft for retry')
  assert.equal(useAuthStore.getState().user!.fullName, 'Updated Learner')
  assert.match(container.querySelector('[role="alert"]')!.textContent!, /Please try again/)
  failSave = false
  await click(button('Save name'))
  assert.equal(container.querySelector('h1')!.textContent, 'Retry Learner')
  await click(button('Edit full name'))
  await act(async () => input().dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  assert.equal(input(), null)
  await render(null)
  function IdentitySync() { useProfileIdentitySync(); return null }
  const savedUser = useAuthStore.getState().user!
  globalThis.fetch = async () => Response.json({ user: { ...savedUser, fullName: 'Server Name', avatarUrl: '/server-photo.jpg' } })
  await render(<IdentitySync />)
  assert.equal(useAuthStore.getState().user!.avatarUrl, '/server-photo.jpg', 'Opening the app refreshes a stale cached photo')
  assert.equal(useAuthStore.getState().user!.fullName, 'Server Name')
  await render(null)
  let respond!: (response: Response) => void
  globalThis.fetch = () => new Promise<Response>((resolve) => { respond = resolve })
  await render(<IdentitySync />)
  await act(async () => useAuthStore.getState().setUserAvatar('/just-uploaded.jpg'))
  await act(async () => useAuthStore.getState().setUserFullName('Just Saved Name'))
  await act(async () => respond(Response.json({ user: { ...savedUser, avatarUrl: '/older-response.jpg' } })))
  assert.equal(useAuthStore.getState().user!.avatarUrl, '/just-uploaded.jpg', 'A delayed refresh must not replace a newly saved photo')
  assert.equal(useAuthStore.getState().user!.fullName, 'Just Saved Name', 'A delayed refresh must not replace a newly saved name')
  await render(null)
  await render(<IdentitySync />)
  await act(async () => useAuthStore.getState().clearSession())
  await act(async () => respond(Response.json({ user: savedUser })))
  assert.equal(useAuthStore.getState().user, null, 'A late response must not restore a signed-out user')
  await act(async () => root.unmount())
  console.log('Profile UI passed: photo fallback and replacement, session sync, name validation, save, cancel, persistence and retry.')
}
