import crypto from 'node:crypto'
import type { PrismaClient } from '@prisma/client'

type Codes = Pick<PrismaClient, 'authVerificationCode'>
const purpose = 'TELEGRAM_SIGN_IN'
const digest = (code: string) =>
  crypto
    .createHash('sha256')
    .update(purpose + ':' + code)
    .digest('hex')

// Only a private bot message can issue a code. The browser cannot supply the chat ID.
export async function issueTelegramCode(db: Codes, chatId: string) {
  const code = crypto.randomBytes(6).toString('hex').toUpperCase()
  const codeHash = digest(code)
  await db.authVerificationCode.deleteMany({
    where: { purpose, OR: [{ email: chatId }, { expiresAt: { lte: new Date() } }] },
  })
  await db.authVerificationCode.create({
    data: {
      id: codeHash,
      purpose,
      email: chatId,
      codeHash,
      expiresAt: new Date(Date.now() + 300000),
    },
  })
  return code
}

export async function consumeTelegramCode(db: Codes, code: string) {
  const id = digest(code.trim().toUpperCase())
  const record = await db.authVerificationCode.findUnique({ where: { id } })
  if (!record || record.purpose !== purpose) return null
  const claimed = await db.authVerificationCode.deleteMany({
    where: { id, purpose, expiresAt: { gt: new Date() }, consumedAt: null },
  })
  return claimed.count === 1 ? record.email : null
}
