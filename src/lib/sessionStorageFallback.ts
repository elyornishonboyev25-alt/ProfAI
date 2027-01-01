// A hard reload replaces the JS heap, but keeps this tab's sessionStorage.
// Use it only on overflow. A shared record (including a signed-out snapshot)
// always wins over a tab-local copy.
const overflowKey = (key: string) => 'ivygoo:tab-overflow:' + key

export function clearTabCopy(key: string) {
  try { window.sessionStorage.removeItem(overflowKey(key)) } catch { /* Optional storage. */ }
}

export function readSessionValue(key: string) {
  if (typeof window === 'undefined') return null
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const value = window.localStorage.getItem(key)
      if (value !== null) {
        // Do not let an obsolete fallback return after a later sign-out.
        try {
          if (window.sessionStorage.getItem(overflowKey(key)) !== null) clearTabCopy(key)
        } catch { /* Shared storage is available. */ }
        return value
      }
      break
    } catch { /* Retry a transient read failure before treating this as a new visit. */ }
  }
  try { return window.sessionStorage.getItem(overflowKey(key)) } catch { return null }
}

export function saveTabCopy(key: string, value: string) {
  try {
    window.sessionStorage.setItem(overflowKey(key), value)
    return true
  } catch {
    clearTabCopy(key)
    return false
  }
}
