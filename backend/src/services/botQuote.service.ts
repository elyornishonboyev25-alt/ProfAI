import { z } from 'zod'
import { parseDollarRate } from './billingQuote.service.js'
import { BotClassError } from './botClassroom.service.js'

export const BOT_RATE_URL = 'https://cbu.uz/uz/arkhiv-kursov-valyut/json/USD/'
const decimal = z.string().regex(/^\d{1,9}(?:\.\d{1,6})?$/)
const rateSchema = z.object({ rate: decimal, nominal: z.string().regex(/^[1-9]\d{0,5}$/), date: z.string(), fetchedAt: z.string() })
export const botQuoteSchema = rateSchema.extend({ subtotalUzs: z.number().int().nonnegative(), amountUzs: z.number().int().nonnegative(), savingsUzs: z.number().int().nonnegative() })
export type BotRate = z.infer<typeof rateSchema>

export function parseBotRate(data: unknown, now = Date.now()): BotRate {
  const valid = parseDollarRate(data, now)
  const usd = z.array(z.object({ Ccy: z.string(), Rate: decimal, Nominal: z.string() })).parse(data).find(r => r.Ccy === 'USD')!
  return rateSchema.parse({ rate: usd.Rate, nominal: usd.Nominal, date: valid.date, fetchedAt: new Date(now).toISOString() })
}

// Fetch on each new quote. A saved quote keeps this exact rate until its expiry.
// No estimated rate, stale-cache fallback or binary floating-point money arithmetic.
export async function botDollarRate(): Promise<BotRate> {
  try {
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tashkent' }).format(new Date())
    const response = await fetch(`${BOT_RATE_URL}${today}/`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) })
    if (!response.ok) throw new Error('Rate request failed')
    return parseBotRate(await response.json())
  } catch { throw new BotClassError('RATE_UNAVAILABLE') }
}

export function priceBotItems<T extends { amountUsd: number }>(items: T[], percent: number, rate: BotRate) {
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) throw new Error('Invalid discount')
  const [whole, fraction = ''] = rate.rate.split('.')
  const units = BigInt(whole + fraction)
  const denominator = 100n * 10n ** BigInt(fraction.length) * BigInt(rate.nominal) * 100n
  const money = (base: number, factor: number) => {
    if (!Number.isSafeInteger(base) || base < 0) throw new Error('Invalid price')
    const numerator = BigInt(base) * units * BigInt(factor)
    const rounded = (numerator + denominator / 2n) / denominator
    if (rounded > 2147483647n) throw new BotClassError('AMOUNT_TOO_LARGE')
    return Number(rounded)
  }
  const priced = items.map(item => ({ ...item, baseAmountUzs: money(item.amountUsd, 100), amountUzs: money(item.amountUsd, 100 - percent) }))
  const subtotalUzs = priced.reduce((sum, item) => sum + item.baseAmountUzs, 0)
  const amountUzs = priced.reduce((sum, item) => sum + item.amountUzs, 0)
  if (subtotalUzs > 2147483647 || amountUzs > 2147483647) throw new BotClassError('AMOUNT_TOO_LARGE')
  return { items: priced, quote: { ...rate, subtotalUzs, amountUzs, savingsUzs: subtotalUzs - amountUzs } }
}

export const formatBotUzs = (value: number) => value.toLocaleString('en-US').replace(/,/g, ' ')
export const formatBotRate = (value: string) => {
  const [whole, fraction] = value.split('.')
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}${fraction ? `.${fraction}` : ''}`
}
