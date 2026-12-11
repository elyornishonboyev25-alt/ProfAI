import type { BotOrder, BotOrderItem } from '@prisma/client'
import type { Lang } from './telegramI18n.js'
import { botText as m } from './botClassroomText.js'
import { botQuoteSchema, formatBotRate, formatBotUzs as money } from './botQuote.service.js'
import { escapeHtml as h } from './telegramApi.js'

// Build bounded messages for Telegram's 4096-character limit. Emails are escaped.
export function botInvoiceMessages(order: BotOrder & { items: BotOrderItem[] }, name: string, lang: Lang) {
  const parsed = botQuoteSchema.safeParse(order.quote)
  const unit = m(lang, 'so‘m', 'сум', 'UZS')
  const format = (value: number) => `${money(value)} ${unit}`
  const title = `🧾 <b>${h(name)}</b>\n${m(lang, 'Premium · 1 oy', 'Premium · 1 месяц', 'Premium · 1 month')}`
  const line = (item: BotOrderItem, index?: number) => `${index === undefined ? '👩‍🏫' : `${index}.`} <code>${h(item.email)}</code>\n   ${item.plan === 'MAX' ? 'Elite' : 'Pro'} · ${order.discountPercent ? `${order.discountPercent}% ${m(lang, 'chegirma', 'скидка', 'off')}\n   <s>${format(item.baseAmountUzs ?? 0)}</s> → ` : ''}<b>${format(item.amountUzs ?? 0)}</b>`
  if (!parsed.success || order.items.some(item => item.amountUzs === null || item.baseAmountUzs === null)) {
    return [`${title}\n\n${m(lang, 'Jami to‘lov', 'Всего к оплате', 'Total payment')}: <b>${format(order.amountUzs)}</b>`]
  }
  const quote = parsed.data
  const teachers = order.items.filter(i => i.isTeacher)
  const students = order.items.filter(i => !i.isTeacher)
  const messages: string[] = []
  let current = `${title}\n\n${teachers.length ? `<b>${m(lang, 'Ustoz', 'Преподаватель', 'Teacher')}</b>\n${teachers.map(i => line(i)).join('\n\n')}` : m(lang, '👩‍🏫 Ustozning Premium’i faol — bu hisobda qayta olinmaydi.', '👩‍🏫 Premium преподавателя активен — повторной оплаты нет.', '👩‍🏫 Teacher Premium is active — no repeat charge.')}`
  if (!order.classId) current = `${title}\n\n<b>${m(lang, '💎 Sizning akkauntingiz', '💎 Ваш аккаунт', '💎 Your account')}</b>`
  if (students.length && order.classId) current += `\n\n\n<b>${m(lang, '👥 O‘quvchilar', '👥 Ученики', '👥 Students')}</b>`
  for (let index = 0; index < students.length; index++) {
    const entry = `\n\n${line(students[index], index + 1)}`
    if (current.length + entry.length > 3400) { messages.push(current); current = `👥 <b>${h(name)}</b> · ${m(lang, 'davomi', 'продолжение', 'continued')}` }
    current += entry
  }
  messages.push(current)
  messages.push(`💰 <b>${m(lang, 'Yakuniy hisob', 'Итоговый счёт', 'Final invoice')}</b>\n\n${m(lang, 'Chegirmasiz jami', 'Всего без скидки', 'Before discount')}: ${format(quote.subtotalUzs)}\n🎡 ${m(lang, 'Hamma uchun chegirma', 'Скидка для всех', 'Discount for everyone')}: <b>${order.discountPercent}%</b>\n${m(lang, 'Tejaldi', 'Экономия', 'You save')}: ${format(quote.savingsUzs)}\n\n💳 <b>${m(lang, 'Jami to‘laysiz', 'Всего к оплате', 'Total to pay')}: ${format(order.amountUzs)}</b>\n\n🏦 <a href="https://cbu.uz/uz/arkhiv-kursov-valyut/veb-masteram/">${m(lang, 'Markaziy bank kursi', 'Курс Центрального банка', 'Central Bank rate')}</a>: ${quote.nominal} USD = ${formatBotRate(quote.rate)} ${unit}\n📅 ${quote.date}\n${m(lang, 'Har bir narx 1 so‘mgacha yaxlitlangan; jami yuqoridagi narxlar yig‘indisi.', 'Каждая цена округлена до 1 сума; итог равен сумме строк выше.', 'Each price is rounded to 1 UZS; the total is the sum of the prices above.')}\n\n⏳ ${m(lang, 'Hisob amal qiladi', 'Счёт действует до', 'Quote valid until')}: ${order.expiresAt.toLocaleString('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })} (${m(lang, 'Toshkent', 'Ташкент', 'Tashkent')}).`)
  return messages
}
