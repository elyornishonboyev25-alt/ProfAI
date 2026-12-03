import assert from 'node:assert/strict'
import { act, Profiler } from 'react'
import { createRoot } from 'react-dom/client'
import { useAccountAccess } from '@/features/billing/useAccountAccess'
import StudyAccessChip from '@/features/billing/StudyAccessChip'
import { useBillingStore, type WalletOverview } from '@/features/billing/store'
import { useAuthStore } from '@/store/authStore'
import { apiClient } from '@/lib/apiClient'
import i18n from '@/i18n'

export async function run() {
  await i18n.changeLanguage('en')
  const auth = useAuthStore.getState(), billing = useBillingStore.getState()
  const originalGet = apiClient.get
  const interval = window.setInterval, clearInterval = window.clearInterval
  const ticks = new Map<number, () => void>()
  let nextId = 50000, renders = 0, chipCommits = 0
  window.setInterval = ((callback: () => void, delay: number) => {
    if (delay !== 60000) return interval(callback, delay)
    const id = ++nextId; ticks.set(id, callback); return id
  }) as typeof window.setInterval
  window.clearInterval = ((id: number) => { if (!ticks.delete(id)) clearInterval(id) }) as typeof window.clearInterval
  let wallet: WalletOverview = { canCreateClass: true, canJoinClass: true, orders: [], subscriptions: [],
    access: { active: true, kind: 'UNLIMITED', tier: 'ELITE', startsAt: null, expiresAt: null, daysRemaining: null, trialDays: null } }
  useAuthStore.setState({ user: { id: 'billing-scroll-qa', email: 'billing-scroll@example.invalid', fullName: 'QA', role: 'USER',
    access: wallet.access, premium: true, premiumExpiresAt: null, canCreateClass: true, canJoinClass: true } as NonNullable<typeof auth.user> })
  useBillingStore.setState({ userId: 'billing-scroll-qa', wallet, loading: false, error: '' })
  apiClient.get = async <T,>() => JSON.parse(JSON.stringify(wallet)) as T
  function Probe() {
    const access = useAccountAccess()
    renders++
    return <><output>{String(access?.active)}</output><Profiler id="access-chip" onRender={() => chipCommits++}><StudyAccessChip resource="mock:sat:999" /></Profiler></>
  }
  const element = document.getElementById('root')!
  const root = createRoot(element)
  const settle = async (work: () => void | Promise<void>) => act(async () => {
    await work(); await new Promise(resolve => setTimeout(resolve, 30))
  })
  try {
    await settle(() => root.render(<Probe />))
    const initialRenders = renders, initialChips = chipCommits, user = useAuthStore.getState().user
    await settle(() => useBillingStore.getState().refresh())
    assert.equal(renders, initialRenders, 'An unchanged billing response must not render the catalog parent')
    assert.equal(chipCommits, initialChips, 'Loading flags and equivalent wallets must not render access chips')
    assert.equal(useAuthStore.getState().user, user, 'Equivalent access must not replace the auth user')
    await settle(() => { for (const tick of ticks.values()) tick() })
    assert.equal(renders, initialRenders, 'The minute clock must not refresh an unchanged unlimited plan')
    assert.equal(chipCommits, initialChips)
    wallet = { ...wallet, access: { ...wallet.access!, active: false } }
    await settle(() => useBillingStore.getState().refresh())
    assert.equal(element.querySelector('output')?.textContent, 'false', 'Real access changes still reach consumers')
    assert.ok(element.querySelector('.study-access-chip.is-locked'), 'Expired access still locks paid tests')
    console.log('PASS: equivalent background billing/clock ticks keep catalog cards stable; actual entitlement changes remain live')
  } finally {
    await act(async () => root.unmount())
    apiClient.get = originalGet
    window.setInterval = interval; window.clearInterval = clearInterval
    useAuthStore.setState(auth); useBillingStore.setState(billing)
  }
}
