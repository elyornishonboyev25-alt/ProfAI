import crypto from 'node:crypto'
import { prisma } from '../lib/prisma.js'
import { env } from '../config/env.js'
import { sendAuthCode } from './authEmail.service.js'
import { BotClassError, lockBot, normalizeBotEmail } from './botClassroom.service.js'

const hash = (chatId: string, email: string, code: string) => crypto.createHmac('sha256', env.ACCESS_TOKEN_SECRET).update(`classroom-email:${chatId}:${email}:${code}`).digest('hex')
export async function requestBotEmailVerification(chatId: string, emailValue: string, step: string, reference: string | null) {
  const email = normalizeBotEmail(emailValue)
  const code = String(crypto.randomInt(100000, 1000000))
  await prisma.$transaction(async tx => {
    await lockBot(tx)
    const previous = await tx.botEmailVerification.findUnique({ where: { chatId } })
    if (previous && Date.now() - previous.createdAt.getTime() < 60000) throw new BotClassError('EMAIL_RATE_LIMIT')
    if (await tx.botEmailVerification.count({ where: { email, createdAt: { gt: new Date(Date.now() - 60000) } } })) throw new BotClassError('EMAIL_RATE_LIMIT')
    await tx.botEmailVerification.upsert({ where: { chatId }, create: { chatId, email, step, reference, codeHash: hash(chatId, email, code), expiresAt: new Date(Date.now() + 10 * 60000) },
      update: { email, step, reference, attempts: 0, codeHash: hash(chatId, email, code), expiresAt: new Date(Date.now() + 10 * 60000), createdAt: new Date() } })
  })
  try { await sendAuthCode(email, code, 'CLASSROOM') } catch {
    await prisma.botEmailVerification.deleteMany({ where: { chatId, codeHash: hash(chatId, email, code) } })
    throw new BotClassError('EMAIL_DELIVERY_FAILED')
  }
  return email
}
export async function verifyBotEmailCode(chatId: string, code: string) {
  const result = await prisma.$transaction(async tx => {
    await lockBot(tx)
    const record = await tx.botEmailVerification.findUnique({ where: { chatId } })
    if (!record || record.expiresAt <= new Date() || record.attempts >= 5) return null
    if (!/^\d{6}$/.test(code) || !crypto.timingSafeEqual(Buffer.from(record.codeHash, 'hex'), Buffer.from(hash(chatId, record.email, code), 'hex'))) {
      await tx.botEmailVerification.update({ where: { chatId }, data: { attempts: { increment: 1 } } })
      return null
    }
    await tx.botEmailVerification.delete({ where: { chatId } })
    return record
  })
  if (!result) throw new BotClassError('EMAIL_CODE_INVALID')
  return result
}
