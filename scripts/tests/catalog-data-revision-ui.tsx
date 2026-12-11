import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { useAccountDataRevision } from '@/hooks/useAccountDataRevision'
import { accountStorageFor, ACCOUNT_DATA_EVENT } from '@/utils/accountStorage'

export async function run() {
  function Probe() {
    const general = useAccountDataRevision()
    const catalog = useAccountDataRevision('catalog')
    return <output>{general},{catalog}</output>
  }
  const element = document.getElementById('root')!
  const root = createRoot(element)
  const storage = accountStorageFor('scroll-qa')
  const update = async (action: () => void) => act(async () => {
    action()
    await new Promise(resolve => setTimeout(resolve, 80))
  })
  try {
    await act(async () => root.render(<Probe />))
    await update(() => storage.setItem('smarttest-site-time-v1:scroll-qa', '{}'))
    assert.equal(element.textContent, '1,0', 'Time tracking remains live without recalculating catalog scores')
    await update(() => storage.setItem('profai:sat:attempt-history:v1', '[]'))
    assert.equal(element.textContent, '2,1', 'Saved results still refresh both subscribers')
    await update(() => storage.setItem('sat:bookmark:1', '1'))
    assert.equal(element.textContent, '3,2', 'Bookmarks stay live')
    await update(() => window.dispatchEvent(new window.StorageEvent('storage', { key: 'owned:smarttest-site-time-v1:scroll-qa' })))
    assert.equal(element.textContent, '4,2', 'Other tabs cannot trigger catalog work from time tracking')
    await update(() => window.dispatchEvent(new Event(ACCOUNT_DATA_EVENT)))
    assert.equal(element.textContent, '5,3', 'Legacy events and cloud refreshes still invalidate catalog data')
    console.log('PASS: activity heartbeats do not refresh catalogs; saved results, bookmarks, cross-tab events and cloud refresh remain live')
  } finally {
    await act(async () => root.unmount())
  }
}
