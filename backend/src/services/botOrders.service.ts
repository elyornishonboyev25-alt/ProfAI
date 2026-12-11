import crypto from 'node:crypto'
import { prisma } from '../lib/prisma.js'
import { env } from '../config/env.js'
import { paymentProviders } from './paymentProviders.service.js'
import { botDollarRate, priceBotItems } from './botQuote.service.js'
import { botInvoice, BotClassError, extendBillingExpiry, lockBot, syncBotClass } from './botClassroom.service.js'
import { chatLang, escapeHtml, siteUrl, send, type Keyboard } from './telegramApi.js'
import { botText } from './botClassroomText.js'
import { botInvoiceMessages } from './botInvoicePresentation.js'
import { cancelExpiredBotClickPayments, pendingBotClickExpired, PENDING_CLICK_TTL_MS } from './paymentExpiry.service.js'

export const botClickEnabled = () => Boolean(paymentProviders().find(p => p.code === 'CLICK')?.enabled)
export function botClickUrl(order: { id: string; amountUzs: number }) {
  const params = new URLSearchParams({ service_id: env.CLICK_SERVICE_ID, merchant_id: env.CLICK_MERCHANT_ID,
    transaction_param: order.id, amount: order.amountUzs.toFixed(2), return_url: `https://t.me/${env.TELEGRAM_BOT_USERNAME}?start=order_${order.id}` })
  return `https://my.click.uz/services/pay?${params}`
}

export async function quoteBotOrder(classId: string | null, telegramId: string) {
  if (!classId) throw new BotClassError('PERSONAL_CHECKOUT_ON_WEBSITE')
  await cancelExpiredBotClickPayments(telegramId)
  // Authorize and validate the roster before requesting an external rate.
  await botInvoice(classId, telegramId)
  const pending = await prisma.botOrder.findFirst({ where: { classId, payerTelegramId: telegramId,
    OR: [{ status: 'PROCESSING' }, { status: 'PENDING', expiresAt: { gt: new Date() } }] }, include: { items: true } })
  if (pending) return pending
  const rate = await botDollarRate()
  return prisma.$transaction(async tx => {
    await lockBot(tx)
    if (classId) {
      const owner = await tx.botClass.findFirst({ where: { id: classId, ownerTelegramId: telegramId } })
      if (!owner) throw new BotClassError('NOT_OWNER')
    }
    const now = new Date()
    const existing = await tx.botOrder.findFirst({ where: { classId, payerTelegramId: telegramId,
      OR: [{ status: 'PROCESSING' }, { status: 'PENDING', expiresAt: { gt: now } }] }, include: { items: true } })
    if (existing) return existing
    await tx.botOrder.updateMany({ where: { classId, payerTelegramId: telegramId, status: 'PENDING', expiresAt: { lte: now } }, data: { status: 'EXPIRED' } })
    const invoice = await botInvoice(classId, telegramId, tx, now)
    const expiresAt = new Date(now.getTime() + PENDING_CLICK_TTL_MS)
    if (invoice.wheelSpinId) {
      const spin = await tx.wheelSpin.findUniqueOrThrow({ where: { id: invoice.wheelSpinId } })
      if (spin.expiresAt < expiresAt) expiresAt.setTime(spin.expiresAt.getTime())
    }
    const priced = priceBotItems(invoice.items, invoice.discountPercent, rate)
    await tx.botOrder.updateMany({ where: { classId, payerTelegramId: telegramId, status: 'QUOTED' }, data: { status: 'SUPERSEDED' } })
    return tx.botOrder.create({ data: { id: `bot_${crypto.randomBytes(12).toString('hex')}`, classId, payerTelegramId: telegramId, status: 'QUOTED',
      amountUsd: invoice.amountUsd, amountUzs: priced.quote.amountUzs, quote: priced.quote,
      discountPercent: invoice.discountPercent, wheelSpinId: invoice.wheelSpinId, expiresAt,
      items: { create: priced.items },
    }, include: { items: true } })
  })
}

export async function createBotOrder(classId: string | null, telegramId: string, quoteId?: string) {
  if (!classId) throw new BotClassError('PERSONAL_CHECKOUT_ON_WEBSITE')
  await cancelExpiredBotClickPayments(telegramId)
  if (!botClickEnabled()) {
    await botInvoice(classId, telegramId)
    await prisma.botCheckoutIntent.upsert({ where: { id: classId ? `class:${classId}` : `personal:${telegramId}` },
      create: { id: classId ? `class:${classId}` : `personal:${telegramId}`, classId, payerTelegramId: telegramId }, update: { notifiedAt: null } })
    throw new BotClassError('CLICK_UNAVAILABLE')
  }
  const id = quoteId ?? (await quoteBotOrder(classId, telegramId)).id
  return prisma.$transaction(async tx => {
    await lockBot(tx)
    const order = await tx.botOrder.findFirst({ where: { id, classId, payerTelegramId: telegramId }, include: { items: true } })
    if (!order) throw new BotClassError('ORDER_NOT_FOUND')
    if (['PENDING', 'PROCESSING'].includes(order.status) && (order.status === 'PROCESSING' || order.expiresAt > new Date())) return order
    if (order.status !== 'QUOTED' || order.expiresAt <= new Date()) throw new BotClassError('QUOTE_EXPIRED')
    const invoice = await botInvoice(classId, telegramId, tx)
    if (invoice.discountPercent !== order.discountPercent || invoice.wheelSpinId !== order.wheelSpinId || invoice.items.length !== order.items.length ||
      invoice.items.some(item => !order.items.some(saved => saved.enrollmentId === item.enrollmentId && saved.email === item.email && saved.plan === item.plan && saved.amountUsd === item.amountUsd))) {
      throw new BotClassError('QUOTE_CHANGED')
    }
    return tx.botOrder.update({ where: { id }, data: { status: 'PENDING' }, include: { items: true } })
  })
}

type ClickParams = { merchant_trans_id: string; click_trans_id: string; merchant_prepare_id?: string; amount: string; action: string; error: number }
// Called only after the shared Click route has verified service id and signature.
export async function processBotClick(p: ClickParams) {
  return prisma.$transaction(async tx => {
    await lockBot(tx)
    const order = await tx.botOrder.findUnique({ where: { id: p.merchant_trans_id }, include: { items: true } })
    if (!order) return { error: -5, note: 'Order not found' }
    if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(p.amount)) return { error: -2, note: 'Incorrect amount' }
    const [whole, fraction = ''] = p.amount.split('.')
    if (BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0')) !== BigInt(order.amountUzs) * 100n) return { error: -2, note: 'Incorrect amount' }
    const providerId = `CLICK:${p.click_trans_id}`
    if (order.providerId && order.providerId !== providerId) return { error: -4, note: 'Another transaction exists' }
    if (p.action === '1' && (!order.preparedAt || p.merchant_prepare_id !== order.id)) return { error: -6, note: 'Transaction not prepared' }
    if (order.status === 'PAID') return { error: p.action === '1' ? 0 : -4, note: 'Already paid', sequence: order.id }
    if (!['PENDING', 'PROCESSING'].includes(order.status)) return { error: -9, note: 'Canceled or expired' }
    // Honor an already prepared legacy transaction, but never start a new personal bot payment.
    if (!order.classId && order.status !== 'PROCESSING') return { error: -9, note: 'Personal checkout is on the website' }
    if (pendingBotClickExpired(order)) {
      await tx.botOrder.update({ where: { id: order.id }, data: { status: 'CANCELED' } })
      return { error: -9, note: 'Quote expired' }
    }
    if (p.error < 0) {
      await tx.botOrder.update({ where: { id: order.id }, data: { status: 'CANCELED' } })
      return { error: -9, note: 'Canceled' }
    }
    if (p.action === '0') {
      if (order.wheelSpinId) {
        const spin = await tx.wheelSpin.findUniqueOrThrow({ where: { id: order.wheelSpinId } })
        if (spin.usedAt) return { error: -9, note: 'Discount already used' }
      }
      await tx.botOrder.update({ where: { id: order.id }, data: { status: 'PROCESSING', providerId, preparedAt: order.preparedAt ?? new Date() } })
    } else {
      const now = new Date()
      if (order.wheelSpinId) {
        const used = await tx.wheelSpin.updateMany({ where: { id: order.wheelSpinId, usedAt: null }, data: { usedAt: now } })
        if (used.count !== 1) return { error: -9, note: 'Discount already used' }
      }
      for (const item of order.items) {
        const seat = await tx.botEnrollment.findUniqueOrThrow({ where: { id: item.enrollmentId } })
        const user = await tx.user.findUnique({ where: { email: item.email }, select: { id: true } })
        if (seat.email !== item.email || !['APPROVED', 'ACTIVE'].includes(seat.status)) throw new BotClassError('ROSTER_CHANGED')
        await tx.botEnrollment.update({ where: { id: seat.id }, data: { status: 'ACTIVE', plan: item.plan, userId: user?.id ?? null,
          startsAt: seat.paidUntil && seat.paidUntil > now ? seat.startsAt : now, paidUntil: extendBillingExpiry(1, seat.paidUntil, now) } })
      }
      await tx.botOrder.update({ where: { id: order.id }, data: { status: 'PAID', paidAt: now } })
      if (order.classId) await syncBotClass(tx, order.classId)
    }
    return { error: 0, note: 'Success', sequence: order.id }
  }, { timeout: 20000 })
}

// Durable paid orders are retried after restart; no marketing/broadcast jobs run.
export async function notifyBotOrder(id: string) {
  const order = await prisma.botOrder.findUnique({ where: { id }, include: { items: { include: { enrollment: true } }, classroom: true } })
  if (!order || order.status !== 'PAID' || order.notifiedAt) return
  let delivered = true
  const receipt = async (chatId: string, text: string, keyboard?: Keyboard) => {
    try { await send(chatId, text, keyboard); return true } catch (error) { return (error as { status?: number }).status === 403 }
  }
  for (const item of order.items) {
    if (item.notifiedAt || item.enrollment.telegramId === order.payerTelegramId) continue
    const lang = await chatLang(item.enrollment.telegramId)
    const message = botText(lang, 'To‘lov tasdiqlandi! Premium faollashdi.', 'Оплата подтверждена! Premium активирован.', 'Payment confirmed! Premium is active.')
    const sent = await receipt(item.enrollment.telegramId, `${message}\n\n<b>${escapeHtml(item.email)}</b>\n${botText(lang, 'Saytga shu Gmail bilan kiring. Class avtomatik paydo bo‘ladi.', 'Войдите на сайт с этим Gmail. Класс появится автоматически.', 'Sign in with this Gmail. Your class appears automatically.')}`,
      [[{ text: 'IvyGoo →', url: `${siteUrl()}/learning-center` }]])
    if (sent) await prisma.botOrderItem.update({ where: { id: item.id }, data: { notifiedAt: new Date() } })
    delivered = sent && delivered
  }
  const lang = await chatLang(order.payerTelegramId)
  if (!order.payerNotifiedAt) {
    let payerSent = true
    for (let offset = 0; offset < order.items.length; offset += 10) {
      payerSent = await receipt(order.payerTelegramId, `${botText(lang, '✅ To‘lov tasdiqlandi', '✅ Оплата подтверждена', '✅ Payment confirmed')}\n\n${escapeHtml(order.classroom?.name ?? 'IvyGoo Premium')}\n${order.items.slice(offset, offset + 10).map(item => `✓ ${escapeHtml(item.email)}`).join('\n')}\n\n${botText(lang, 'Premium tayyor. Yangi akkauntlar ro‘yxatdan o‘tganda avtomatik ulanadi.', 'Premium готов. Новые аккаунты подключатся при регистрации.', 'Premium is ready. New accounts connect automatically when they register.')}`,
        [[{ text: 'IvyGoo →', url: `${siteUrl()}/learning-center` }]]) && payerSent
    }
    if (payerSent) await prisma.botOrder.update({ where: { id }, data: { payerNotifiedAt: new Date() } })
    delivered = payerSent && delivered
  }
  if (delivered) await prisma.botOrder.update({ where: { id }, data: { notifiedAt: new Date() } })
}

export async function retryBotOrderNotifications() {
  const due = await prisma.botOrder.findMany({ where: { status: 'PAID', notifiedAt: null }, take: 10, orderBy: { paidAt: 'asc' }, select: { id: true } })
  for (const order of due) await notifyBotOrder(order.id)
  if (botClickEnabled()) {
    const intents = await prisma.botCheckoutIntent.findMany({ where: { notifiedAt: null, classId: { not: null } }, take: 10, orderBy: { createdAt: 'asc' } })
    for (const intent of intents) {
      try {
        const order = await createBotOrder(intent.classId, intent.payerTelegramId)
        const lang = await chatLang(intent.payerTelegramId)
        const classroom = intent.classId ? await prisma.botClass.findUnique({ where: { id: intent.classId } }) : null
        for (const message of botInvoiceMessages(order, classroom?.name ?? 'IvyGoo Premium', lang)) await send(intent.payerTelegramId, message)
        const delivered = await send(intent.payerTelegramId, `${botText(lang, 'Click to‘lovi ishga tushdi. Siz so‘ragan hisob tayyor.', 'Оплата Click подключена. Запрошенный вами счёт готов.', 'Click payments are now available. Your requested invoice is ready.')}\n\n${order.amountUzs.toLocaleString('en-US')} UZS · ${order.discountPercent}%`,
          [[{ text: 'Click →', url: botClickUrl(order) }]])
        if (delivered) await prisma.botCheckoutIntent.update({ where: { id: intent.id }, data: { notifiedAt: new Date() } })
      } catch (error) {
        if ((error as { status?: number }).status === 403 || (error instanceof BotClassError && error.code === 'NOTHING_TO_PAY')) {
          await prisma.botCheckoutIntent.update({ where: { id: intent.id }, data: { notifiedAt: new Date() } })
        }
      }
    }
  }
}
