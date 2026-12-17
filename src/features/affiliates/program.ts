export const PARTNER_TERMS_VERSION = '2026-12-17'
export const PARTNER_MIN_BUYERS = 5
const KEY = 'ivygoo:partner-invitation:v1'
export function partnerInvitation(search: string) {
  const value = new URLSearchParams(search).get('via')?.trim().toUpperCase()
  if (value && /^PARTNER[A-Z0-9]{12}$/.test(value)) {
    try { sessionStorage.setItem(KEY, value) } catch { /* The current URL still carries it. */ }
    return value
  }
  try { const saved = sessionStorage.getItem(KEY); return saved && /^PARTNER[A-Z0-9]{12}$/.test(saved) ? saved : '' } catch { return '' }
}
export function clearPartnerInvitation() { try { sessionStorage.removeItem(KEY) } catch { /* Optional storage. */ } }
