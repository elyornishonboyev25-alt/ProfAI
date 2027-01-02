import { issueTelegramCode } from '../utils/telegramLogin.js'
import crypto from 'node:crypto'
import { env } from '../config/env.js'
import { prisma } from '../lib/prisma.js'
import { getLearningStreakSnapshot } from './activityStreak.service.js'
import type { TierPayout } from './referral.service.js'
import { call, chatLang, ensureSubscribed, escapeHtml, miniAppUrl, send, setChatLang, siteUrl, telegramEnabled, type Keyboard, type TgUser } from './telegramApi.js'
import { handleGroupCallback, handleGroupText, joinGroups, showGroup } from './telegramGroups.js'
import { LANGS, tr, type Lang } from './telegramI18n.js'
import { wordOfDay } from './telegramWords.js'
import { botErrorMessage, handleClassCallback, handleClassText, showBotClass, showBotHome, showInvoice, showOrder, startClassJoin } from './botClassroomBot.js'
import { retryBotOrderNotifications } from './botOrders.service.js'
import { botLabels, botText } from './botClassroomText.js'

export { telegramEnabled } from './telegramApi.js'

const LINK_CODE_TTL_MS = 15 * 60_000

type TgMessage = { chat: { id: number; type: string }; from?: TgUser; text?: string }
type TgCallback = { id: string; from: TgUser; data?: string; message?: { chat: { id: number } } }
export type TgUpdate = { update_id: number; message?: TgMessage; callback_query?: TgCallback }

/** Delivers a message; a user who blocked the bot is unlinked so we stop retrying. */
async function deliver(userId: string, chatId: string, text: string, keyboard?: Keyboard) {
  try {
    await send(chatId, text, keyboard)
    return true
  } catch (error) {
    if ((error as { status?: number }).status === 403) await prisma.telegramLink.delete({ where: { userId } }).catch(() => undefined)
    return false
  }
}

const timeLeft = (date: Date, lang: Lang) => {
  const minutes = Math.max(0, Math.ceil((date.getTime() - Date.now()) / 60_000))
  return minutes >= 120 ? tr(lang).hours(Math.round(minutes / 60)) : tr(lang).minutes(minutes)
}

export const inviteLink = (code: string) => `${siteUrl()}/register?ref=${code}`
export const botInviteLink = (code: string) => `https://t.me/${env.TELEGRAM_BOT_USERNAME}?start=ref_${code}`

export async function createLinkCode(userId: string, purpose: 'link' | 'promo' = 'link') {
  await prisma.telegramLinkCode.deleteMany({ where: { OR: [{ userId }, { expiresAt: { lt: new Date() } }] } })
  const code = crypto.randomBytes(5).toString('hex').toUpperCase()
  const expiresAt = new Date(Date.now() + LINK_CODE_TTL_MS)
  await prisma.telegramLinkCode.create({ data: { code, userId, expiresAt } })
  return { code, expiresAt, url: `https://t.me/${env.TELEGRAM_BOT_USERNAME}?start=${purpose}_${code}` }
}

/** Sends a message to a site account's linked chat, in that chat's language. */
export async function notifyUser(userId: string, build: (lang: Lang) => { text: string; keyboard?: Keyboard }) {
  if (!telegramEnabled()) return false
  const link = await prisma.telegramLink.findUnique({ where: { userId }, select: { chatId: true } })
  if (!link) return false
  const { text, keyboard } = build(await chatLang(link.chatId))
  return deliver(userId, link.chatId, text, keyboard)
}

export async function announcePayouts(payouts: TierPayout[]) {
  for (const payout of payouts) {
    await notifyUser(payout.inviterId, lang => {
      const t = tr(lang)
      return {
        text: payout.kind === 'FRIEND' ? t.friendJoined(payout.days, payout.count) : t.milestone(payout.count, payout.days),
        keyboard: [[{ text: t.btnMyRewards, url: `${siteUrl()}/account#referral` }]],
      }
    })
  }
}

async function linkAccount(message: TgMessage, rawCode: string, lang: Lang, announce = true) {
  const t = tr(lang)
  const chatId = String(message.chat.id)
  const code = rawCode.trim().toUpperCase()
  const record = await prisma.telegramLinkCode.findUnique({ where: { code } })
  if (!record || record.expiresAt < new Date()) {
    await send(chatId, t.linkExpired)
    return null
  }
  await prisma.$transaction([
    prisma.telegramLink.deleteMany({ where: { OR: [{ userId: record.userId }, { chatId }] } }),
    prisma.telegramLink.create({ data: { userId: record.userId, chatId, username: message.from?.username ?? null, dailyWord: false, streakAlert: false } }),
    prisma.telegramLinkCode.delete({ where: { code } }),
  ])
  // A spin made in the bot before linking now belongs to this account.
  await prisma.wheelSpin.updateMany({ where: { telegramId: chatId, userId: null }, data: { userId: record.userId } }).catch(() => undefined)
  if (!announce) return record.userId
  await send(chatId, t.linked, [[{text:t.btnGroup,callback_data:'grp:start'}],[{ text: t.btnOpenSite, web_app: { url: miniAppUrl() } }]])
  return record.userId
}

/** Signed Telegram identities can use the wheel without a channel subscription. */
async function sendDiscountMenu(chatId: string, user: TgUser, lang: Lang) {
  const t = tr(lang)
  const link = await prisma.telegramLink.findUnique({ where: { chatId }, select: { userId: true } })
  const keyboard: Keyboard = [[{text:t.btnUseDiscount,url:`${siteUrl()}/premium`}]]
  const status = lang==='uz'?'50% kafolatlangan xush kelibsiz bonusi.':lang==='ru'?'Гарантированный приветственный бонус 50%.':'Guaranteed 50% welcome offer.'
  keyboard.push([{ text: t.btnGroup, callback_data: 'grp:start' }])
  if (!link) keyboard.push([{ text: t.btnLinkAccount, url: `${siteUrl()}/account` }])
  await send(chatId, `${t.subscriberHeader}\n\n${status}${link ? '' : `\n\n${t.linkHint}`}`, keyboard)
}

const languageKeyboard = (): Keyboard => [LANGS.map(code => ({ text: tr(code).languageName, callback_data: `lang:${code}` }))]

async function handleCommand(message: TgMessage) {
  const chatId = String(message.chat.id)
  const user = message.from
  const lang = await chatLang(chatId, user)
  const t = tr(lang)
  const text = (message.text ?? '').trim()
  if (user && String(user.id) === chatId && message.chat.type === 'private' && /^\/start(?:@\w+)?\s+login$/i.test(text)) {
    const code = await issueTelegramCode(prisma, chatId)
    const note = botText(lang,
      'Kodni faqat ivygoo.com saytiga kiriting. U 5 daqiqa amal qiladi. Hech kimga bermang.',
      'Введите код только на ivygoo.com в течение 5 минут. Никому не сообщайте его.',
      'Enter this code only on ivygoo.com within 5 minutes. Never share it.')
    return send(chatId, 'IvyGoo · <code>' + code + '</code>\n\n' + note)
  }
  if (user && /^\/group(?:@\w+)?$/i.test(text)) return showGroup(chatId, user, lang)
  if (user && /^\/(?:spin|promo)(?:@\w+)?$/i.test(text)) return sendDiscountMenu(chatId, user, lang)
  if (user && !text.startsWith('/') && await handleGroupText(chatId, user, text, lang)) return
  if (user && await handleClassText(chatId, user, text, lang)) return
  const [rawCommand, ...rest] = text.split(/\s+/)
  const command = rawCommand.toLowerCase().replace(/@.*$/, '')
  const argument = rest.join(' ')
  const link = await prisma.telegramLink.findUnique({ where: { chatId }, select: { userId: true } })

  if (command === '/start') {
    if (/^pay_[a-zA-Z0-9_-]{1,55}$/.test(argument) && message.chat.type === 'private') {
      if (!link) return send(chatId, t.needLink, [[{ text: t.btnLinkAccount, url: `${siteUrl()}/account` }]])
      const order = await prisma.paymentRequest.findFirst({
        where: { id: argument.slice(4), userId: link.userId, method: 'CLICK', currency: 'UZS', status: 'PENDING' },
        select: { amountUzs: true, checkoutUrl: true, months: true },
      })
      if (!order?.checkoutUrl) return send(chatId, t.btnOpenSite, [[{ text: t.btnOpenSite, url: `${siteUrl()}/premium` }]])
      const period = lang === 'uz' ? 'oy' : lang === 'ru' ? 'мес.' : 'months'
      return send(chatId, `IvyGoo Premium · ${order.months} ${period}\n${new Intl.NumberFormat('uz-UZ').format(order.amountUzs)} UZS`,
        [[{ text: 'CLICK', url: order.checkoutUrl }]])
    }
    if (/^grp_[a-z0-9]+$/.test(argument) && user) return joinGroups(chatId, user, lang, true, argument.slice(4))
    if (argument === 'personal' && user) return handleClassText(chatId, user, '/premium', lang)
    if (argument.startsWith('link_')) { await linkAccount(message, argument.slice(5), lang); return }
    if (argument.startsWith('promo_')) {
      const userId = await linkAccount(message, argument.slice(6), lang, false)
      if (userId && user) await sendDiscountMenu(chatId, user, lang)
      return
    }
    if (argument.startsWith('cls_')) return startClassJoin(chatId, argument.slice(4), lang)
    if (argument.startsWith('clsview_')) return showBotClass(chatId, argument.slice(8), lang)
    if (argument.startsWith('bill_')) return showInvoice(chatId, argument.slice(5), lang)
    if (argument.startsWith('order_')) return showOrder(chatId, argument.slice(6), lang)
    if ((argument === 'promo' || argument === 'spin') && user) return sendDiscountMenu(chatId, user, lang)
    if(argument === 'group' && user) return showGroup(chatId,user,lang)
    return send(chatId, t.introDefault, [[{text:t.btnGroup,callback_data:'grp:start'}],[{text:t.btnOpenSite,web_app:{url:miniAppUrl()}}]])
  }
  if (command === '/group' && user) return showGroup(chatId,user,lang)
  if (command === '/app') return send(chatId, t.btnOpenSite, [[{ text: t.btnOpenSite, web_app: { url: miniAppUrl() } }]])
  if (command === '/help') return showBotHome(chatId, lang)
  if (command === '/language' || command === '/lang') return send(chatId, t.chooseLanguage, languageKeyboard())
  if ((command === '/spin' || command === '/promo') && user) return sendDiscountMenu(chatId, user, lang)
  if (!link) {
    if (['/streak', '/invite', '/rewards', '/mute', '/unmute', '/unlink'].includes(command)) {
      return send(chatId, t.needLink, [[{ text: t.btnOpenAccount, url: `${siteUrl()}/account` }]])
    }
    return showBotHome(chatId, lang)
  }

  if (command === '/invite' || command === '/rewards') {
    return send(chatId, lang==='uz'?'Hamkorlik dasturi tugatilgan. Guruh uchun umrbod Premium olish mumkin.':lang==='ru'?'Партнёрская программа завершена. Доступен групповой Premium.':'The referral program has ended. Group lifetime Premium is available.',[[{text:t.btnGroup,callback_data:'grp:start'}]])
  }
  if (command === '/mute' || command === '/unmute') {
    const on = false
    await prisma.telegramLink.update({ where: { userId: link.userId }, data: { dailyWord: on, streakAlert: on } })
    return send(chatId, on ? t.unmuted : t.muted)
  }
  if (command === '/unlink') {
    await prisma.telegramLink.delete({ where: { userId: link.userId } })
    return send(chatId, t.unlinked)
  }
  return showBotHome(chatId, lang)
}

async function handleCallback(query: TgCallback) {
  await call('answerCallbackQuery', { callback_query_id: query.id }).catch(() => undefined)
  const chatId = query.message?.chat.id
  const data = query.data ?? ''
  if (!chatId || String(chatId) !== String(query.from.id)) return
  if (data.startsWith('lang:')) {
    const chosen = data.slice(5) as Lang
    if (!LANGS.includes(chosen)) return
    await setChatLang(chatId, chosen)
    return showBotHome(String(chatId), chosen)
  }
  const lang = await chatLang(chatId, query.from)
  if (data === 'sub:check' || data === 'promo_check') return sendDiscountMenu(String(chatId), query.from, lang)
  if (data.startsWith('grp:')) return handleGroupCallback(String(chatId), query.from, data, lang)
  if (data.startsWith('c:')) return handleClassCallback(String(chatId), query.from, data, lang)
}

export async function handleUpdate(update: TgUpdate) {
  try {
    if (update.callback_query) return void await handleCallback(update.callback_query)
    const message = update.message
    if (!message?.text || message.chat.type !== 'private') return
    await handleCommand(message)
  } catch (error) {
    console.error('Telegram update failed:', error instanceof Error ? error.message : error)
    const chatId = update.message?.chat.id ?? update.callback_query?.message?.chat.id
    if (chatId && String(chatId) === String(update.message?.from?.id ?? update.callback_query?.from.id)) {
      await botErrorMessage(String(chatId), error, await chatLang(chatId)).catch(() => undefined)
    }
  }
}

/** Sends the wheel result to the winner's chat. */
export async function announceSpin(telegramId: string, percent: number, expiresAt: Date, classId?: string) {
  const lang = await chatLang(telegramId)
  const t = tr(lang)
  await send(telegramId, `${percent === 50 ? t.jackpot : t.won(percent)}\n\n${t.wonWindow(timeLeft(expiresAt, lang))}\n\n${classId ? botText(lang, '👩‍🏫 Chegirma ustoz va barcha o‘quvchilarga qo‘llanadi. Hisobni ochib narxlarni tekshiring.', '👩‍🏫 Скидка действует для преподавателя и всех учеников. Откройте счёт и проверьте цены.', '👩‍🏫 The discount applies to the teacher and every student. Open the invoice to review the prices.') : botText(lang, '💎 Shaxsiy xaridni saytda qiling. Hisob → Telegram orqali shu Telegram hisobingizni ulang; amaldagi chegirma Premium narxiga avtomatik qo‘llanadi.', '💎 Оплатите личную покупку на сайте. Подключите этот Telegram через Аккаунт → Telegram; действующая скидка применится к цене Premium.', '💎 Complete your personal purchase on the website. Connect this Telegram through Account → Telegram; your valid discount applies to the Premium price.')}`,
    classId ? [[{ text: botText(lang, '🧾 Chegirmali hisobni ko‘rish', '🧾 Счёт со скидкой', '🧾 View discounted invoice'), callback_data: `c:invoice:${classId}` }]] : [[{ text: botText(lang, '💎 Saytda chegirma bilan olish', '💎 Купить со скидкой на сайте', '💎 Buy with discount on the website'), url: `${siteUrl()}/premium` }]]).catch(() => undefined)
}

/** Language the Mini App should use for this Telegram user, if the bot already knows it. */
export async function knownChatLang(telegramId: string): Promise<Lang | null> {
  const saved = await prisma.telegramChat.findUnique({ where: { chatId: telegramId }, select: { language: true } })
  return (saved?.language as Lang | undefined) ?? null
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/** Command menu and bot profile texts in every language; English is Telegram's fallback for other languages. */
async function publishBotProfile() {
  for (const lang of LANGS) {
    const t = tr(lang)
    const scope = lang === 'en' ? {} : { language_code: lang }
    const commands: Array<{ command: string; description: string }> = (['spin', 'group', 'language', 'help'] as const)
      .map(command => ({ command, description: t.commands[command] }))
    commands.unshift({ command: 'app', description: t.btnOpenSite })
    await call('setMyCommands', { commands, ...scope }).catch(() => undefined)
    await call('setMyDescription', { description: botText(lang, '🏫 Avval Gmail’ingizni tasdiqlang, keyin sinf yarating va o‘quvchilarni qo‘shing. 🎡 Xohlasangiz, hamma uchun bitta chegirma oling. 🧾 Narxlarni so‘mda tekshirib, bitta to‘lov qiling. 💎 Shaxsiy Premium ham mavjud.', '🏫 Подтвердите Gmail, создайте класс и добавьте учеников. 🎡 По желанию получите одну скидку для всех. 🧾 Проверьте цены в сумах и оплатите одним платежом. 💎 Доступен личный Premium.', '🏫 Verify Gmail, create a class and add students. 🎡 Optionally get one discount for everyone. 🧾 Review prices in UZS and pay together. 💎 Personal Premium is also available.'), ...scope }).catch(() => undefined)
    await call('setMyShortDescription', { short_description: botText(lang, '🏫 Sinflar · 🎡 Umumiy chegirma · 💎 Premium', '🏫 Классы · 🎡 Общая скидка · 💎 Premium', '🏫 Classes · 🎡 Shared discount · 💎 Premium'), ...scope }).catch(() => undefined)
  }
  // Open the full mobile workspace. The discount wheel remains available via /spin.
  await call('setChatMenuButton', { menu_button: { type: 'commands' } }).catch(() => undefined)
}

let started = false
export const botRuntime = { ready: false, mode: 'disabled', error: null as string | null }
let retryScheduled = false

export async function startTelegramBot() {
  if (started || !telegramEnabled()) return
  started = true
  try {
    const identity = await call<{ username: string }>('getMe', {})
    if (!identity || identity.username.toLowerCase() !== env.TELEGRAM_BOT_USERNAME.toLowerCase()) throw new Error('BOT_USERNAME_MISMATCH')
    if (env.TELEGRAM_WEBHOOK_URL.trim()) {
      if (!env.TELEGRAM_WEBHOOK_SECRET.trim()) throw new Error('WEBHOOK_SECRET_REQUIRED')
      await call('setWebhook', { url: env.TELEGRAM_WEBHOOK_URL.trim(), allowed_updates: ['message', 'callback_query'], secret_token: env.TELEGRAM_WEBHOOK_SECRET })
      botRuntime.mode = 'webhook'
    } else {
      await call('deleteWebhook', {})
      void poll()
      botRuntime.mode = 'polling'
    }
    botRuntime.ready = true
    botRuntime.error = null
    console.log('Telegram bot: @' + identity.username + ', ' + botRuntime.mode + ' mode')
    await publishBotProfile()
    const tick = () => { void retryBotOrderNotifications().catch(() => undefined) }
    setTimeout(tick, 15000).unref()
    setInterval(tick, 5 * 60000).unref()
  } catch (error) {
    started = false
    botRuntime.ready = false
    botRuntime.error = error instanceof Error ? error.message : 'START_FAILED'
    if (!retryScheduled) {
      retryScheduled = true
      setTimeout(() => { retryScheduled = false; void startTelegramBot().catch(() => undefined) }, 30000).unref()
    }
    throw error
  }
}

async function poll() {
  let offset = 0
  for (;;) {
    try {
      const updates = await call<TgUpdate[]>('getUpdates', { offset, timeout: 25, allowed_updates: ['message', 'callback_query'] }, AbortSignal.timeout(40_000))
      for (const update of updates ?? []) {
        offset = update.update_id + 1
        await handleUpdate(update)
      }
    } catch {
      await sleep(5_000)
    }
  }
}
