import crypto from 'node:crypto'
import { z } from 'zod'

export const telegramLogin = z.object({
  id: z.number().int().positive().safe(), auth_date: z.number().int(),
  first_name: z.string().max(128), last_name: z.string().max(128).optional(),
  username: z.string().max(64).optional(), photo_url: z.string().optional(),
  hash: z.string().regex(/^[a-f0-9]{64}$/)
}).strict()

// Telegram Login Widget uses a different signature format from Mini App initData.
export function validTelegramLogin(login: z.infer<typeof telegramLogin>, token: string, now = Date.now()) {
  const { hash, ...fields } = login
  const age = now / 1000 - fields.auth_date
  if (!token || age < -30 || age > 300) return false
  const check = Object.entries(fields)
    .map(([key, value]) => key + '=' + value)
    .sort()
    .join('\n')
  const key = crypto.createHash('sha256').update(token).digest()
  const signature = crypto.createHmac('sha256', key).update(check).digest()
  return crypto.timingSafeEqual(signature, Buffer.from(hash, 'hex'))
}
