import type { BotOrder, PaymentRequest, Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import { lockBilling } from './billing.service.js'
import { lockBot } from './botClassroom.service.js'

export const PENDING_CLICK_TTL_MS = 5 * 60_000
const SWEEP_INTERVAL_MS = 5_000
type Tx = Prisma.TransactionClient

export function pendingClickExpired(order: Pick<PaymentRequest, 'method' | 'status' | 'createdAt' | 'preparedAt' | 'providerId'>, now = new Date()) {
  return order.method === 'CLICK' && order.status === 'PENDING' && !order.preparedAt && !order.providerId &&
    order.createdAt.getTime() + PENDING_CLICK_TTL_MS <= now.getTime()
}

export function pendingBotClickExpired(order: Pick<BotOrder, 'status' | 'createdAt' | 'expiresAt' | 'preparedAt' | 'providerId'>, now = new Date()) {
  return order.status === 'PENDING' && !order.preparedAt && !order.providerId &&
    Math.min(order.expiresAt.getTime(), order.createdAt.getTime() + PENDING_CLICK_TTL_MS) <= now.getTime()
}

const expiredClickWhere = (now: Date): Prisma.PaymentRequestWhereInput => ({
  method: 'CLICK', status: 'PENDING', preparedAt: null, providerId: null,
  createdAt: { lte: new Date(now.getTime() - PENDING_CLICK_TTL_MS) },
})

/** Use the same account lock as Prepare/Complete; never cancel an in-flight or paid transaction. */
export async function cancelExpiredUserClickPayments(userId: string, now = new Date(), transaction?: Tx) {
  const cancel = async (tx: Tx) => {
    await lockBilling(tx, userId)
    return tx.paymentRequest.updateMany({ where: { ...expiredClickWhere(now), userId },
      data: { status: 'CANCELED', canceledAt: now } })
  }
  return transaction ? cancel(transaction) : prisma.$transaction(cancel)
}

export async function cancelExpiredBotClickPayments(telegramId?: string, now = new Date()) {
  return prisma.$transaction(async tx => {
    await lockBot(tx)
    return tx.botOrder.updateMany({ where: { status: 'PENDING', preparedAt: null, providerId: null,
      ...(telegramId ? { payerTelegramId: telegramId } : {}),
      OR: [{ expiresAt: { lte: now } }, { createdAt: { lte: new Date(now.getTime() - PENDING_CLICK_TTL_MS) } }],
    }, data: { status: 'CANCELED' } })
  })
}

export async function sweepExpiredClickPayments(now = new Date()) {
  const users = await prisma.paymentRequest.findMany({ where: expiredClickWhere(now),
    select: { userId: true }, distinct: ['userId'], take: 100 })
  let canceled = 0
  for (let offset = 0; offset < users.length; offset += 4) {
    const results = await Promise.all(users.slice(offset, offset + 4).map(({ userId }) => cancelExpiredUserClickPayments(userId, now)))
    canceled += results.reduce((sum, result) => sum + result.count, 0)
  }
  const bot = await cancelExpiredBotClickPayments(undefined, now)
  return { website: canceled, bot: bot.count }
}

let timer: ReturnType<typeof setInterval> | undefined
let running: Promise<unknown> | undefined

export function startPaymentExpiryWorker() {
  if (timer) return
  const tick = () => {
    if (running) return
    running = sweepExpiredClickPayments().catch(error => {
      console.error('Payment expiry worker failed:', error instanceof Error ? error.message : 'Unknown error')
    }).finally(() => { running = undefined })
  }
  timer = setInterval(tick, SWEEP_INTERVAL_MS)
  timer.unref()
  tick()
}

export async function stopPaymentExpiryWorker() {
  if (timer) clearInterval(timer)
  timer = undefined
  await running
}
