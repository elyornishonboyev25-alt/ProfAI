import { ApiError, apiClient } from '@/lib/apiClient'
import { isPartnerCodeFormat } from '../affiliates/program'
import type { useBillingText } from './copy'

export type PromoFailure = 'INVALID_PROMO_CODE' | 'PROMO_EXPIRED' | 'PARTNER_CODE_INACTIVE' | 'SELF_REFERRAL' | 'ALREADY_CLAIMED' | 'LOGIN_REQUIRED' | 'UNAVAILABLE'
export type PromoNotice = { reason: PromoFailure; attemptedCode: string } | { reason: 'RESTORED'; code: string }
export const normalizePromoInput = (value: string) => value.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 40)

export function promoFailure(error: unknown): PromoFailure {
  if (!(error instanceof ApiError)) return 'UNAVAILABLE'
  if (error.status === 401) return 'LOGIN_REQUIRED'
  if (['INVALID_PROMO_CODE', 'PROMO_EXPIRED', 'PARTNER_CODE_INACTIVE', 'SELF_REFERRAL', 'ALREADY_CLAIMED'].includes(error.code ?? '')) return error.code as PromoFailure
  return 'UNAVAILABLE'
}

export function promoMessage(reason: PromoFailure, text: ReturnType<typeof useBillingText>) {
  switch (reason) {
    case 'SELF_REFERRAL': return text('This is your own partner code. Share it with buyers; you cannot use it for your own purchase.', 'Bu o‘zingizning hamkor kodingiz. Uni xaridorlarga ulashing; o‘z xaridingizga qo‘llab bo‘lmaydi.', 'Это ваш партнёрский код. Делитесь им с покупателями; к своей покупке его применить нельзя.')
    case 'PARTNER_CODE_INACTIVE': return text('The code owner has paused this partner code. Use another active code or continue without a code.', 'Kod egasi bu hamkor kodini to‘xtatgan. Boshqa faol koddan foydalaning yoki kodsiz davom eting.', 'Владелец приостановил этот партнёрский код. Введите другой активный код или продолжите без кода.')
    case 'ALREADY_CLAIMED': return text('Your account is already linked to another partner. Its saved code is currently unavailable; you can continue without a code.', 'Hisobingiz avval boshqa hamkorga biriktirilgan. Saqlangan kod hozir faol emas; kodsiz davom etishingiz mumkin.', 'Ваш аккаунт уже связан с другим партнёром. Сохранённый код сейчас недоступен; можно продолжить без кода.')
    case 'INVALID_PROMO_CODE': return text('This promo code is not valid for the selected plan. Check the code and try again.', 'Bu promokod tanlangan tarif uchun yaroqsiz. Kodni tekshirib, qayta kiriting.', 'Этот промокод не подходит для выбранного тарифа. Проверьте и введите его снова.')
    case 'PROMO_EXPIRED': return text('This promo code has expired.', 'Bu promokodning muddati tugagan.', 'Срок действия промокода истёк.')
    case 'LOGIN_REQUIRED': return text('Sign in again to apply your code. Your selected plan is saved.', 'Kodni qo‘llash uchun hisobingizga qayta kiring. Tanlangan tarif saqlanadi.', 'Войдите снова, чтобы применить код. Выбранный тариф сохранится.')
    default: return text('The code could not be checked right now. Please retry.', 'Hozir kodni tekshirib bo‘lmadi. Qayta urinib ko‘ring.', 'Сейчас не удалось проверить код. Повторите попытку.')
  }
}

export async function resolvePromoInput(raw: string): Promise<{ code: string; restored: boolean; partner: boolean }> {
  const code = normalizePromoInput(raw)
  if (!isPartnerCodeFormat(code)) return { code, restored: false, partner: false }
  try {
    const result = await apiClient.post<{ code: string | null }>('/billing/affiliates/claim', { code, optional: code.length <= 6 })
    return { code: result.code ?? code, restored: false, partner: !!result.code }
  } catch (error) {
    const saved = await savedPartnerForConflict(error)
    if (saved) return { code: saved, restored: true, partner: true }
    throw error
  }
}

export async function savedPartnerForConflict(error: unknown) {
  if (!(error instanceof ApiError) || error.code !== 'ALREADY_CLAIMED') return null
  const saved = await apiClient.get<{ code: string | null }>('/billing/affiliates/referral')
  return saved.code
}
