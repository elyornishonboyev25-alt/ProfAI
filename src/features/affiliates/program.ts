export const PARTNER_TERMS_VERSION = '2026-12-17'
export const PARTNER_MIN_BUYERS = 5
const KEY = 'ivygoo:partner-invitation:v1'
// Format check only; the server decides whether a code belongs to a partner.
export const isPartnerCodeFormat = (value: string) => /^(?:[A-Z0-9]{5,6}|PARTNER[A-Z0-9]{12})$/.test(value)
export function partnerInvitation(search: string) {
  const value = new URLSearchParams(search).get('via')?.trim().toUpperCase()
  if (value && isPartnerCodeFormat(value)) {
    try { sessionStorage.setItem(KEY, value) } catch { /* The current URL still carries it. */ }
    return value
  }
  try { const saved = sessionStorage.getItem(KEY); return saved && isPartnerCodeFormat(saved) ? saved : '' } catch { return '' }
}
export function clearPartnerInvitation() { try { sessionStorage.removeItem(KEY) } catch { /* Optional storage. */ } }
