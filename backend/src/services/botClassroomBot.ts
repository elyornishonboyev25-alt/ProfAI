import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { env } from '../config/env.js'
import { botLabels, botText as m } from './botClassroomText.js'
import { BotClassError, createBotClass, decideBotEnrollment, lockBot, ownedClass, replaceBotEnrollment, requestBotEnrollment, setBotOwnerEmail, setBotTeacherEmail } from './botClassroom.service.js'
import { botClickEnabled, botClickUrl, createBotOrder, notifyBotOrder, quoteBotOrder } from './botOrders.service.js'
import { call, chatLang, escapeHtml as h, send, siteUrl, trySend, wheelUrl, type Keyboard, type TgUser } from './telegramApi.js'
import { botInvoiceMessages } from './botInvoicePresentation.js'
import { botDollarRate, formatBotUzs, priceBotItems } from './botQuote.service.js'
import { GROUP_MONTHLY_USD } from '../utils/billingCatalog.js'
import type { Lang } from './telegramI18n.js'
import { requestBotEmailVerification, verifyBotEmailCode } from './botEmailVerification.service.js'

const classLink = (code: string) => `https://t.me/${env.TELEGRAM_BOT_USERNAME}?start=cls_${code}`
const session = (chatId: string, step: string, reference?: string) => prisma.botSession.upsert({ where: { chatId },
  create: { chatId, step, reference, expiresAt: new Date(Date.now() + 30 * 60000) }, update: { step, reference: reference ?? null, expiresAt: new Date(Date.now() + 30 * 60000) } })
const clearSession = (chatId: string) => prisma.botSession.deleteMany({ where: { chatId } })
const back = (lang: Lang): Keyboard => [[{ text: botLabels(lang).cancel, callback_data: 'c:home' }]]
async function askClassName(chatId: string, email: string, lang: Lang) {
  await session(chatId, 'CLASS_NAME')
  return send(chatId, `✅ <code>${h(email)}</code>\n\n🏫 <b>${m(lang, 'Sinfga nom bering', 'Назовите класс', 'Name your class')}</b>\n\n${m(lang, 'Masalan: IELTS Evening yoki 10-A.\nNom 2–80 belgidan iborat bo‘lsin.', 'Например: IELTS Evening или 10-A.\nОт 2 до 80 символов.', 'For example: IELTS Evening or 10-A.\nUse 2–80 characters.')}`, back(lang))
}
async function askTeacherEmail(chatId: string, lang: Lang) {
  await session(chatId, 'TEACHER_EMAIL')
  return send(chatId, m(lang,
    '👩‍🏫 <b>Avval Gmail’ingizni tasdiqlaymiz</b>\n\nSaytda foydalanadigan Gmail manzilingizni yozing.\nMasalan: teacher@gmail.com\n\n📩 Shu manzilga tasdiqlash kodi yuboriladi. Keyin sinf yaratasiz.',
    '👩‍🏫 <b>Сначала подтвердим ваш Gmail</b>\n\nВведите Gmail, которым пользуетесь на сайте.\nНапример: teacher@gmail.com\n\n📩 Отправим код подтверждения. Затем вы создадите класс.',
    '👩‍🏫 <b>First, verify your Gmail</b>\n\nEnter the Gmail you use on the website.\nFor example: teacher@gmail.com\n\n📩 We will send a verification code. Then you can create your class.'), back(lang))
}

async function planChoices(classId: string, chatId: string, lang: Lang) {
  const rate = await botDollarRate()
  const catalog = GROUP_MONTHLY_USD
  const prices = priceBotItems([{ amountUsd: catalog.PRO }, { amountUsd: catalog.MAX }], 0, rate).items
  const unit = m(lang, 'so‘m', 'сум', 'UZS')
  return send(chatId, `${m(lang, '📚 <b>O‘quvchilar uchun tarif</b>', '📚 <b>Тариф для учеников</b>', '📚 <b>Student plan</b>')}\n\n${m(lang, 'Muddat: 1 oy. Narx har bir akkaunt uchun.', 'Срок: 1 месяц. Цена за один аккаунт.', 'Duration: 1 month. Price per account.')}\n${m(lang, 'Ustoz uchun Elite alohida hisoblanadi. Yakuniy hisobda hammaning narxini ko‘rasiz.', 'Elite преподавателя считается отдельно. В итоговом счёте видна цена каждого.', 'Teacher Elite is charged separately. The final invoice lists every account.')}\n\n🏦 ${m(lang, 'MB rasmiy kursi', 'Официальный курс ЦБ', 'Official Central Bank rate')}: ${rate.date}\n${m(lang, 'Spinner chegirmasi yakuniy hisobda qo‘llanadi.', 'Скидка колеса применяется в итоговом счёте.', 'The wheel discount applies on the final invoice.')}`, [[
    { text: `Pro · ${formatBotUzs(prices[0].amountUzs)} ${unit}`, callback_data: `c:pro:${classId}` },
    { text: `Elite · ${formatBotUzs(prices[1].amountUzs)} ${unit}`, callback_data: `c:max:${classId}` },
  ], ...back(lang)])
}

/** Individual discounts belong to the linked website account; only class purchases use bot checkout. */
export async function showPersonalWebsite(chatId: string, lang: Lang) {
  await clearSession(chatId)
  return send(chatId, m(lang,
    '💎 <b>Shaxsiy Premium — saytda</b>\n\n🎡 Botda barabanni aylantirib chegirma oling.\n🔗 Saytda o‘z hisobingizga kiring va Hisob → Telegram orqali shu botdagi Telegram hisobingizni ulang.\n💳 Premium sahifasida tarifni tanlang. Amaldagi baraban chegirmasi narxga avtomatik qo‘llanadi; yakuniy summani tekshirib, saytda to‘lang.\n\nBotdagi to‘lov havolasi guruh xaridi uchun beriladi.',
    '💎 <b>Личный Premium — на сайте</b>\n\n🎡 Крутите колесо в боте для скидки.\n🔗 Войдите в свой аккаунт на сайте и подключите этот Telegram через Аккаунт → Telegram.\n💳 Выберите тариф на странице Premium. Действующая скидка колеса применится автоматически; проверьте итог и оплатите на сайте.\n\nВ боте выдаётся ссылка на оплату группы.',
    '💎 <b>Personal Premium — on the website</b>\n\n🎡 Spin the wheel in the bot for a discount.\n🔗 Sign in on the website and connect this Telegram account through Account → Telegram.\n💳 Choose a plan on the Premium page. Your valid wheel discount applies automatically; review the total and pay on the website.\n\nThe bot provides payment links for group purchases.'), [
    [{ text: botLabels(lang).spin, web_app: { url: wheelUrl() } }],
    [{ text: m(lang, '💎 Saytda chegirma bilan olish', '💎 Купить со скидкой на сайте', '💎 Buy with discount on the website'), url: `${siteUrl()}/premium` }],
    [{ text: m(lang, '🔗 Telegram hisobini ulash', '🔗 Подключить Telegram', '🔗 Connect Telegram account'), url: `${siteUrl()}/account` }],
    ...back(lang),
  ])
}

export async function showBotHome(chatId: string, lang: Lang) {
  const labels = botLabels(lang)
  await clearSession(chatId)
  return call('sendMessage', { chat_id: chatId, parse_mode: 'HTML', text: m(lang,
    '👋 <b>IvyGoo’ga xush kelibsiz!</b>\n\n🏫 <b>Sinf uchun Premium</b>\n1️⃣ Gmail’ingizni tasdiqlang.\n2️⃣ Sinf yarating va havolani o‘quvchilarga yuboring.\n3️⃣ O‘quvchilarning Gmail’larini tekshirib tasdiqlang.\n4️⃣ Xohlasangiz, bitta spinner bilan hamma uchun chegirma oling.\n5️⃣ Hisobni ko‘rib, barchasi uchun bitta to‘lov qiling.\n\n💎 O‘zingiz uchun olmoqchimisiz? «O‘zim uchun Premium»ni tanlang.',
    '👋 <b>Добро пожаловать в IvyGoo!</b>\n\n🏫 <b>Premium для класса</b>\n1️⃣ Подтвердите свой Gmail.\n2️⃣ Создайте класс и отправьте ссылку ученикам.\n3️⃣ Проверьте и подтвердите их Gmail.\n4️⃣ По желанию крутите одно колесо за весь класс.\n5️⃣ Проверьте счёт и оплатите всех одним платежом.\n\n💎 Для личной покупки выберите «Premium для себя».',
    '👋 <b>Welcome to IvyGoo!</b>\n\n🏫 <b>Premium for your class</b>\n1️⃣ Verify your Gmail.\n2️⃣ Create a class and share its link.\n3️⃣ Review and approve student Gmail addresses.\n4️⃣ Optionally spin once for a discount for everyone.\n5️⃣ Review the invoice and pay for everyone together.\n\n💎 Buying for yourself? Choose «Premium for myself».'),
    reply_markup: { keyboard: [[{ text: labels.create }, { text: labels.classes }], [{ text: labels.spin }, { text: labels.premium }]], resize_keyboard: true, is_persistent: true },
  })
}

export async function showBotClasses(chatId: string, lang: Lang) {
  const classes = await prisma.botClass.findMany({ where: { ownerTelegramId: chatId }, orderBy: { createdAt: 'desc' }, take: 20 })
  const memberships = await prisma.botEnrollment.findMany({ where: { telegramId: chatId, isTeacher: false, classId: { not: null }, status: { notIn: ['REJECTED', 'REPLACED'] } }, include: { classroom: true }, take: 20 })
  const keyboard: Keyboard = classes.map(c => [{ text: c.name, callback_data: `c:view:${c.id}` }])
  keyboard.push([{ text: botLabels(lang).create, callback_data: 'c:new' }], ...back(lang))
  return send(chatId, `${m(lang, '🏫 <b>Sinflarim</b>', '🏫 <b>Мои классы</b>', '🏫 <b>My classes</b>')}\n\n${memberships.map(e => `${h(e.classroom!.name)} · ${h(e.email)} · ${statusLabel(e.status, lang)}`).join('\n') || m(lang, 'Quyidan sinfingizni tanlang yoki yangi sinf yarating.', 'Выберите класс ниже или создайте новый.', 'Choose your class below or create a new one.')}`, keyboard)
}
function statusLabel(status: string, lang: Lang) {
  const labels: Record<string, string> = {
    PENDING: m(lang, '⏳ Tasdiq kutilmoqda', '⏳ Ожидает подтверждения', '⏳ Awaiting approval'),
    APPROVED: m(lang, '✅ To‘lovga tayyor', '✅ Готов к оплате', '✅ Ready for payment'),
    ACTIVE: m(lang, '💎 Faol', '💎 Активен', '💎 Active'),
    REJECTED: m(lang, '↩ Gmailni tekshiring', '↩ Проверьте Gmail', '↩ Check Gmail'),
    REPLACED: m(lang, '↔ Almashtirilgan', '↔ Заменён', '↔ Replaced'),
  }
  return labels[status] ?? status
}

export async function showBotClass(chatId: string, classId: string, lang: Lang, page = 0) {
  const classroom = await ownedClass(prisma, classId, chatId)
  const members = await prisma.botEnrollment.findMany({ where: { classId, isTeacher: false }, orderBy: { createdAt: 'asc' } })
  const now = new Date()
  const active = members.filter(e => e.status === 'ACTIVE' && e.paidUntil && e.paidUntil > now).length
  const pending = members.filter(e => e.status === 'PENDING').length
  const approved = members.filter(e => e.status === 'APPROVED').length
  const pages = Math.max(1, Math.ceil(members.length / 8))
  page = Math.max(0, Math.min(page, pages - 1))
  const visible = members.slice(page * 8, page * 8 + 8)
  const lines = visible.map((e, i) => `${page * 8 + i + 1}. <code>${h(e.email)}</code>\n   ${e.status === 'ACTIVE' && e.paidUntil && e.paidUntil <= now ? m(lang, '⌛ Muddati tugagan', '⌛ Срок истёк', '⌛ Expired') : statusLabel(e.status, lang)}${e.paidUntil ? ` · ${e.paidUntil.toLocaleDateString('en-GB', { timeZone: 'Asia/Tashkent' })}` : ''}`)
  const keyboard: Keyboard = []
  if (!classroom.ownerEmail) keyboard.push([{ text: m(lang, 'Ustoz Gmail’ini kiritish', 'Gmail преподавателя', 'Add teacher Gmail'), callback_data: `c:owner:${classId}` }])
  for (const e of visible.filter(e => e.status === 'PENDING')) keyboard.push([
    { text: `✓ ${e.email}`, callback_data: `c:yes:${e.id}` }, { text: '↩ Gmail', callback_data: `c:no:${e.id}` },
  ])
  for (const e of visible.filter(e => e.status === 'ACTIVE' && e.paidUntil && e.paidUntil > now)) keyboard.push([{ text: `↔ ${e.email}`, callback_data: `c:replace:${e.id}` }])
  if (pages > 1) keyboard.push([
    { text: '‹', callback_data: `c:page:${classId}:${Math.max(0, page - 1)}` },
    { text: `${page + 1}/${pages}`, callback_data: `c:page:${classId}:${page}` },
    { text: '›', callback_data: `c:page:${classId}:${Math.min(pages - 1, page + 1)}` },
  ])
  keyboard.push([{ text: m(lang, '➕ O‘quvchi qo‘shish · havola', '➕ Пригласить учеников', '➕ Invite students'), url: `https://t.me/share/url?url=${encodeURIComponent(classLink(classroom.inviteCode))}` }],
    [{ text: m(lang, '🧾 Hisobni ko‘rish', '🧾 Посмотреть счёт', '🧾 View invoice'), callback_data: `c:invoice:${classId}` }],
    [{ text: `${classroom.plan === 'MAX' ? 'Elite' : 'Pro'} · ${m(lang, 'Tarif', 'Тариф', 'Plan')}`, callback_data: `c:plans:${classId}` }, { text: '↻', callback_data: `c:view:${classId}` }], ...back(lang))
  return send(chatId, `🏫 <b>${h(classroom.name)}</b>\n👩‍🏫 <code>${h(classroom.ownerEmail ?? '—')}</code>\n\n⏳ ${m(lang, 'Tasdiq kutilmoqda', 'Ожидают проверки', 'Awaiting review')}: ${pending}\n✅ ${m(lang, 'To‘lovga tayyor', 'Готовы к оплате', 'Ready for payment')}: ${approved}\n💎 ${m(lang, 'Premium faol', 'Premium активен', 'Premium active')}: ${active}\n\n${lines.join('\n\n') || m(lang, '🔗 Havolani o‘quvchilarga yuboring. Ular Gmail yozgach, sizga tasdiqlash tugmasi keladi.', '🔗 Отправьте ссылку ученикам. Когда они укажут Gmail, вы получите кнопку подтверждения.', '🔗 Share the link. When students submit Gmail, you receive an approval button.')}\n\n🔗 ${classLink(classroom.inviteCode)}\n\n${m(lang, 'Keyingi qadam: Gmail’larni tasdiqlang, so‘ng «Hisobni ko‘rish»ni bosing. Spinner hisob ichida — xohlasangiz aylantirasiz.', 'Далее: подтвердите Gmail и нажмите «Посмотреть счёт». Колесо внутри счёта — по желанию.', 'Next: approve Gmail addresses, then tap «View invoice». The optional wheel is inside the invoice.')}`, keyboard)
}

export async function showInvoice(chatId: string, classId: string | null, lang: Lang) {
  if (!classId) return showPersonalWebsite(chatId, lang)
  const classroom = classId ? await ownedClass(prisma, classId, chatId) : null
  if (classId && !await prisma.botEnrollment.count({ where: { classId, isTeacher: false, status: { in: ['APPROVED', 'ACTIVE'] } } })) {
    return send(chatId, `👥 <b>${h(classroom!.name)}</b>\n\n${m(lang, 'Avval o‘quvchilarni qo‘shamiz.\n\n1️⃣ Sinf havolasini ulashing.\n2️⃣ Kelgan Gmail’larni tasdiqlang.\n3️⃣ So‘ng hisobni oching — ustoz va o‘quvchilar narxini ko‘rasiz.', 'Сначала добавим учеников.\n\n1️⃣ Поделитесь ссылкой класса.\n2️⃣ Подтвердите полученные Gmail.\n3️⃣ Затем откройте счёт с ценой преподавателя и учеников.', 'First, add your students.\n\n1️⃣ Share the class link.\n2️⃣ Approve their Gmail addresses.\n3️⃣ Then open the invoice to see teacher and student prices.')}`, [[{ text: m(lang, '🔗 Havolani ulashish', '🔗 Поделиться ссылкой', '🔗 Share class link'), url: `https://t.me/share/url?url=${encodeURIComponent(classLink(classroom!.inviteCode))}` }], [{ text: m(lang, '✅ Gmail’larni tekshirish', '✅ Проверить Gmail', '✅ Review Gmail addresses'), callback_data: `c:view:${classId}` }], ...back(lang)])
  }
  let order
  try { order = await quoteBotOrder(classId, chatId) } catch (error) {
    if (!(error instanceof BotClassError) || error.code !== 'RATE_UNAVAILABLE') throw error
    return send(chatId, m(lang, '🏦 <b>Kurs hozir olinmadi</b>\n\nNarx taxmin qilinmadi. Ro‘yxatingiz saqlangan. Birozdan keyin qayta hisoblang.', '🏦 <b>Курс сейчас недоступен</b>\n\nЦена не рассчитана приблизительно. Список сохранён. Повторите немного позже.', '🏦 <b>The rate is unavailable</b>\n\nNo estimated price was used. Your roster is saved. Try again shortly.'), [[{ text: m(lang, '🔄 Qayta hisoblash', '🔄 Рассчитать снова', '🔄 Recalculate'), callback_data: `c:invoice:${classId ?? 'personal'}` }], ...back(lang)])
  }
  if (order.status !== 'QUOTED') return showOrder(chatId, order.id, lang)
  const keyboard: Keyboard = []
  const spin = await prisma.wheelSpin.findUnique({ where: { telegramId: chatId } })
  if (!spin) keyboard.push([{ text: classId ? m(lang, '🎡 Hamma uchun chegirma olish', '🎡 Скидка для всего класса', '🎡 Get a discount for everyone') : botLabels(lang).spin,
    web_app: { url: `${wheelUrl()}${classId ? `?class=${classId}` : ''}` } }])
  keyboard.push([{ text: m(lang, '💳 To‘lov havolasini olish', '💳 Получить ссылку на оплату', '💳 Get payment link'), callback_data: `c:checkout:${order.id}` }],
    [{ text: m(lang, '↻ Hisobni yangilash', '↻ Обновить счёт', '↻ Refresh invoice'), callback_data: `c:invoice:${classId ?? 'personal'}` }], ...back(lang))
  const messages = botInvoiceMessages(order, classroom?.name ?? 'IvyGoo Premium', lang)
  if (!spin) messages[messages.length - 1] += `\n\n🎡 ${classId ? m(lang, 'Spinner ixtiyoriy. Aylantirsangiz, yutgan foizingiz ustoz va barcha o‘quvchilarga qo‘llanadi. 50% — 10 daqiqa, boshqa chegirmalar — 24 soat.', 'Колесо по желанию. Выигранный процент действует для преподавателя и всех учеников. 50% — 10 минут, остальные скидки — 24 часа.', 'The wheel is optional. Your prize applies to the teacher and every student. 50% lasts 10 minutes; other prizes last 24 hours.') : m(lang, 'Xohlasangiz, spinnerni bir marta aylantirib shaxsiy Premium uchun chegirma oling. 50% — 10 daqiqa, boshqa chegirmalar — 24 soat.', 'По желанию крутите колесо один раз для скидки на личный Premium. 50% — 10 минут, остальные скидки — 24 часа.', 'Optionally spin once for a personal Premium discount. 50% lasts 10 minutes; other prizes last 24 hours.')}`
  if (spin && !order.discountPercent) messages[messages.length - 1] += `\n\nℹ️ ${spin.usedAt ? m(lang, 'Oldingi spinner chegirmangiz ishlatilgan. Bu hisob chegirmasiz hisoblandi.', 'Предыдущая скидка уже использована. Этот счёт без скидки.', 'Your wheel discount was already used. This invoice has no discount.') : spin.expiresAt <= new Date() ? m(lang, 'Spinner chegirmasining muddati tugagan. Bu hisob chegirmasiz hisoblandi.', 'Срок скидки колеса истёк. Этот счёт без скидки.', 'Your wheel discount expired. This invoice has no discount.') : m(lang, 'Spinner chegirmangiz boshqa to‘lov havolasiga biriktirilgan. Bu hisobda qayta qo‘llanmadi.', 'Скидка привязана к другой оплате. Повторно здесь не применяется.', 'Your discount is reserved for another payment. It cannot apply here again.')}`
  if (!botClickEnabled()) messages[messages.length - 1] += `\n\n🔔 ${m(lang, 'Click hozircha ulanmagan. Ro‘yxatingiz saqlanadi. Havola so‘rasangiz, Click ishga tushgach xabar beramiz.', 'Click пока не подключён. Список сохранён. Запросите ссылку — сообщим после подключения.', 'Click is not connected yet. Your roster is saved. Request a link to be notified when it becomes available.')}`
  for (let i = 0; i < messages.length; i++) await send(chatId, messages[i], i === messages.length - 1 ? keyboard : undefined)
}

export async function showOrder(chatId: string, id: string, lang: Lang) {
  const order = await prisma.botOrder.findFirst({ where: { id, payerTelegramId: chatId }, include: { items: true } })
  if (!order) throw new BotClassError('ORDER_NOT_FOUND')
  if (!order.classId) {
    if (order.status === 'PAID') await notifyBotOrder(id)
    return showPersonalWebsite(chatId, lang)
  }
  const keyboard: Keyboard = []
  if (botClickEnabled() && ['PENDING', 'PROCESSING'].includes(order.status) && (order.status === 'PROCESSING' || order.expiresAt > new Date())) keyboard.push([{ text: m(lang, '💳 Click orqali to‘lash', '💳 Оплатить через Click', '💳 Pay with Click'), url: botClickUrl(order) }])
  if (order.status === 'PAID') await notifyBotOrder(id)
  keyboard.push([{ text: m(lang, '↻ Holatni tekshirish', '↻ Проверить статус', '↻ Check status'), callback_data: `c:order:${id}` }], [{ text: m(lang, '🧾 Yangi hisob', '🧾 Новый счёт', '🧾 New invoice'), callback_data: `c:invoice:${order.classId ?? 'personal'}` }], ...back(lang))
  const messages = botInvoiceMessages(order, 'IvyGoo Premium', lang)
  const status = order.status === 'PAID' ? m(lang, '✅ To‘lov tasdiqlandi. Premium faollashdi!', '✅ Оплата подтверждена. Premium активен!', '✅ Payment confirmed. Premium is active!') : ['PENDING', 'PROCESSING'].includes(order.status) && (order.status === 'PROCESSING' || order.expiresAt > new Date()) ? m(lang, '⏳ To‘lov tasdig‘i kutilmoqda. Quyidagi havola orqali to‘lang.', '⏳ Ожидаем оплату. Перейдите по ссылке ниже.', '⏳ Waiting for payment. Use the link below.') : m(lang, '⌛ Bu hisob bo‘yicha to‘lov havolasi faol emas. Yangi hisob oling.', '⌛ Ссылка для этого счёта неактивна. Получите новый счёт.', '⌛ This payment link is inactive. Get a new invoice.')
  for (const message of messages) await send(chatId, message)
  return send(chatId, status, keyboard)
}

export async function startClassJoin(chatId: string, code: string, lang: Lang) {
  const classroom = await prisma.botClass.findUnique({ where: { inviteCode: code } })
  if (!classroom) throw new BotClassError('CLASS_NOT_FOUND')
  if (!classroom.ownerEmail) throw new BotClassError('CLASS_NOT_READY')
  if (classroom.ownerTelegramId === chatId) return showBotClass(chatId, classroom.id, lang)
  const existing = await prisma.botEnrollment.findFirst({ where: { classId: classroom.id, telegramId: chatId } })
  if (existing && existing.status !== 'REJECTED') return send(chatId, `🏫 <b>${h(classroom.name)}</b>\n📧 <code>${h(existing.email)}</code>\n\n${statusLabel(existing.status, lang)}\n\n${m(lang, 'To‘lov va umumiy spinner bilan ustoz shug‘ullanadi. Holat o‘zgarsa, bot sizga xabar beradi.', 'Оплатой и общим колесом занимается преподаватель. Бот сообщит об изменении статуса.', 'Your teacher handles payment and the class wheel. The bot will notify you when your status changes.')}`, back(lang))
  await session(chatId, 'JOIN_EMAIL', code)
  return send(chatId, `<b>${h(classroom.name)}</b>\n\n${m(lang, 'Shu classga qo‘shilish uchun Gmail akkauntingizni yozing. Gmail ustozga tekshirish uchun yuboriladi. To‘lovni ustoz amalga oshiradi.', 'Введите Gmail для вступления в этот класс. Адрес получит преподаватель для проверки. Оплату делает преподаватель.', 'Enter your Gmail to join this class. It will be sent to your teacher for review. Your teacher handles payment.')}`, back(lang))
}

export async function handleClassText(chatId: string, user: TgUser, text: string, lang: Lang, emailVerified = false): Promise<boolean> {
  const labels = botLabels(lang)
  if (text === labels.cancel || text === '/cancel') { await showBotHome(chatId, lang); return true }
  if (text === labels.create || text === '➕ Class yaratish' || text === '/class') { await handleClassCallback(chatId, user, 'c:new', lang); return true }
  if (text === labels.classes || text === '🏫 Classlarim' || text === '/classes' || text === '/group') { await clearSession(chatId); await showBotClasses(chatId, lang); return true }
  if (text === labels.spin || text === '/spin') {
    await clearSession(chatId)
    const classes = await prisma.botClass.findMany({ where: { ownerTelegramId: chatId }, take: 20, orderBy: { createdAt: 'desc' } })
    await send(chatId, m(lang, '🎡 <b>Chegirma kim uchun?</b>\n\n🏫 Sinfingizni tanlasangiz, bitta chegirma ustoz va barcha o‘quvchilarga qo‘llanadi.\n💎 Shaxsiy Premium uchun «O‘zim uchun»ni tanlang.\n\nHar bir Telegram hisobi bir marta aylantiradi. 50% — 10 daqiqa, boshqa chegirmalar — 24 soat.', '🎡 <b>Для кого скидка?</b>\n\n🏫 Выберите класс — одна скидка для преподавателя и всех учеников.\n💎 Для личного Premium выберите «Для себя».\n\nОдин спин на Telegram-аккаунт. 50% — 10 минут, остальные скидки — 24 часа.', '🎡 <b>Who is the discount for?</b>\n\n🏫 Choose a class — one discount for the teacher and every student.\n💎 For personal Premium, choose «For myself».\n\nOne spin per Telegram account. 50% lasts 10 minutes; other prizes last 24 hours.'), [...classes.map(c => [{ text: `🏫 ${c.name}`, callback_data: `c:invoice:${c.id}` }]), [{ text: m(lang, '💎 O‘zim uchun', '💎 Для себя', '💎 For myself'), web_app: { url: wheelUrl() } }], ...back(lang)])
    return true
  }
  if (text === labels.premium || text === '💎 Shaxsiy Premium' || text === '/premium') {
    await showPersonalWebsite(chatId, lang)
    return true
  }
  if (text.startsWith('/')) return false
  const state = await prisma.botSession.findUnique({ where: { chatId } })
  if (!state) return false
  if (state.step === 'PERSONAL_EMAIL') { await showPersonalWebsite(chatId, lang); return true }
  if (state.expiresAt <= new Date()) { await clearSession(chatId); await send(chatId, m(lang, 'Vaqt tugadi. Menyudan qayta boshlang.', 'Время истекло. Начните снова из меню.', 'This step expired. Start again from the menu.'), back(lang)); return true }
  if (state.step === 'EMAIL_CODE') {
    const verified = await verifyBotEmailCode(chatId, text)
    await session(chatId, verified.step, verified.reference ?? undefined)
    return handleClassText(chatId, user, verified.email, lang, true)
  }
  if (!emailVerified && ['TEACHER_EMAIL', 'OWNER_EMAIL', 'JOIN_EMAIL'].includes(state.step)) {
    const email = await requestBotEmailVerification(chatId, text, state.step, state.reference)
    await session(chatId, 'EMAIL_CODE')
    await send(chatId, `📩 <b>${m(lang, 'Gmail’ingizni tekshiring', 'Проверьте ваш Gmail', 'Check your Gmail')}</b>\n\n<code>${h(email)}</code>\n\n${m(lang, 'Yuborilgan 6 xonali kodni shu yerga yozing.\nKod 10 daqiqa amal qiladi. Xat kelmasa, Spam papkasini ham tekshiring.', 'Введите здесь 6-значный код из письма.\nКод действует 10 минут. Проверьте также папку «Спам».', 'Enter the 6-digit code from the email here.\nThe code lasts 10 minutes. Also check your Spam folder.')}${state.step === 'JOIN_EMAIL' ? `\n\n${m(lang, 'Sinfga qo‘shilgach, ustoz o‘quv natijalaringizni ko‘ra oladi.', 'После вступления преподаватель сможет видеть ваши результаты обучения.', 'After joining, your teacher can see your learning results.')}` : ''}`, back(lang))
    return true
  }
  if (state.step === 'TEACHER_EMAIL' && emailVerified) {
    const teacher = await setBotTeacherEmail(chatId, text)
    await askClassName(chatId, teacher.email, lang)
    return true
  }
  if (state.step === 'CLASS_NAME') {
    const teacher = await prisma.botTeacher.findUnique({ where: { telegramId: chatId } })
    if (!teacher) { await askTeacherEmail(chatId, lang); return true }
    const classroom = await createBotClass(chatId, text)
    await clearSession(chatId)
    await send(chatId, `🎉 <b>${m(lang, 'Sinf yaratildi!', 'Класс создан!', 'Class created!')}</b>\n\n🏫 ${h(classroom.name)}\n👩‍🏫 <code>${h(classroom.ownerEmail!)}</code>\n\n🔗 ${classLink(classroom.inviteCode)}\n\n${m(lang, '1️⃣ Havolani o‘quvchilaringizga yuboring.\n2️⃣ Ular Gmail’ini yuborgach, bot sizdan tasdiqlashni so‘raydi.\n3️⃣ Hamma tayyor bo‘lgach, «Hisobni ko‘rish»ni bosing.', '1️⃣ Отправьте ссылку ученикам.\n2️⃣ Когда они укажут Gmail, бот попросит вас подтвердить адреса.\n3️⃣ Когда все готовы, нажмите «Посмотреть счёт».', '1️⃣ Share the link with your students.\n2️⃣ After they submit Gmail, the bot asks you to approve it.\n3️⃣ When everyone is ready, tap «View invoice».')}`, [[{ text: m(lang, '👥 O‘quvchilarni taklif qilish', '👥 Пригласить учеников', '👥 Invite students'), url: `https://t.me/share/url?url=${encodeURIComponent(classLink(classroom.inviteCode))}` }], [{ text: m(lang, '🏫 Sinfni ochish', '🏫 Открыть класс', '🏫 Open class'), callback_data: `c:view:${classroom.id}` }]])
    return true
  }
  if (state.step === 'OWNER_EMAIL' && state.reference) {
    await setBotTeacherEmail(chatId, text)
    await setBotOwnerEmail(state.reference, chatId, text)
    await clearSession(chatId)
    await showBotClass(chatId, state.reference, lang)
    return true
  }
  if (state.step === 'JOIN_EMAIL' && state.reference) {
    const result = await requestBotEnrollment(state.reference, chatId, text)
    await clearSession(chatId)
    await send(chatId, `${m(lang, '✅ Gmail qabul qilindi.', '✅ Gmail принят.', '✅ Gmail received.')}\n\n<b>${h(result.enrollment.email)}</b>\n${h(result.classroom.name)}\n\n${m(lang, 'Ustoz tekshiradi va barcha o‘quvchilar uchun to‘lov qiladi. Sizdan to‘lov yoki spinner talab qilinmaydi.', 'Преподаватель проверит адрес и оплатит всех учеников. Вам не нужно платить или крутить колесо.', 'Your teacher will review the address and pay for the whole class. You do not need to pay or spin.')}`, back(lang))
    if (result.fresh) {
      const ownerLang = await chatLang(result.classroom.ownerTelegramId)
      await trySend(result.classroom.ownerTelegramId, `<b>${h(result.classroom.name)}</b>\n\n${m(ownerLang, 'Yangi Gmailni tekshiring:', 'Проверьте новый Gmail:', 'Review a new Gmail:')}\n<code>${h(result.enrollment.email)}</code>`, [[
        { text: m(ownerLang, '✓ Tasdiqlash', '✓ Подтвердить', '✓ Approve'), callback_data: `c:yes:${result.enrollment.id}` },
        { text: m(ownerLang, '↩ Xato Gmail', '↩ Ошибка в Gmail', '↩ Incorrect Gmail'), callback_data: `c:no:${result.enrollment.id}` },
      ], [{ text: result.classroom.name, callback_data: `c:view:${result.classroom.id}` }]])
    }
    return true
  }
  return false
}

export async function handleClassCallback(chatId: string, user: TgUser, data: string, lang: Lang) {
  if (chatId !== String(user.id)) return
  const [, action, id, extra] = data.split(':')
  if (action === 'home') return showBotHome(chatId, lang)
  if (action === 'list' || data.startsWith('grp:')) return showBotClasses(chatId, lang)
  if (action === 'new') {
    const teacher = await prisma.botTeacher.findUnique({ where: { telegramId: chatId } })
    return teacher ? askClassName(chatId, teacher.email, lang) : askTeacherEmail(chatId, lang)
  }
  if (action === 'view' || action === 'page') return showBotClass(chatId, id, lang, action === 'page' ? Number(extra) || 0 : 0)
  if (action === 'owner') {
    await ownedClass(prisma, id, chatId)
    await session(chatId, 'OWNER_EMAIL', id)
    return send(chatId, m(lang, 'O‘zingizning Gmail akkauntingizni yozing.', 'Введите свой Gmail.', 'Enter your own Gmail.'), back(lang))
  }
  if (action === 'yes' || action === 'no') {
    const result = await decideBotEnrollment(id, chatId, action === 'yes')
    if (result.changed) {
      const studentLang = await chatLang(result.enrollment.telegramId)
      await trySend(result.enrollment.telegramId, `${h(result.classroom.name)}\n${h(result.enrollment.email)}\n\n${action === 'yes'
        ? m(studentLang, '✅ Ustoz tasdiqladi. To‘lovni ustoz qiladi.', '✅ Преподаватель подтвердил. Он оплатит класс.', '✅ Your teacher approved it and will handle payment.')
        : m(studentLang, 'Gmailni tekshirib, class havolasi orqali qayta yuboring.', 'Проверьте Gmail и отправьте снова через ссылку класса.', 'Check your Gmail and resubmit using the class link.')}`)
    }
    return showBotClass(chatId, result.classroom.id, lang)
  }
  if (action === 'replace') {
    const old = await prisma.botEnrollment.findUniqueOrThrow({ where: { id } })
    if (!old.classId || old.isTeacher) throw new BotClassError('INVALID_STUDENT')
    await ownedClass(prisma, old.classId, chatId)
    const candidates = await prisma.botEnrollment.findMany({ where: { classId: old.classId, isTeacher: false, status: 'APPROVED' }, take: 40 })
    return send(chatId, `${h(old.email)}\n\n${m(lang, 'O‘rniga tasdiqlangan o‘quvchini tanlang. Keyingi bosqichda almashtirishni tasdiqlaysiz. Yangi o‘quvchi hali bo‘lmasa, avval class havolasi orqali qo‘shing.', 'Выберите подтверждённого ученика на замену. Подтверждение на следующем шаге. Если нового ученика нет, пригласите его по ссылке класса.', 'Choose an approved replacement. You will confirm on the next step. Invite the new student through the class link first if needed.')}`,
      [...candidates.map(e => [{ text: e.email, callback_data: `c:swap:${id}:${e.id}` }]), ...back(lang)])
  }
  if (action === 'swap') {
    const old = await prisma.botEnrollment.findUniqueOrThrow({ where: { id } })
    const next = await prisma.botEnrollment.findUniqueOrThrow({ where: { id: extra } })
    if (!old.classId || next.classId !== old.classId || old.isTeacher || next.isTeacher) throw new BotClassError('INVALID_REPLACEMENT')
    await ownedClass(prisma, old.classId, chatId)
    return send(chatId, `${h(old.email)} → ${h(next.email)}\n\n${m(lang, 'Qolgan muddat yangi o‘quvchiga o‘tadi. Eski o‘quvchi class kirishini yo‘qotadi. Tasdiqlang.', 'Оставшийся срок перейдёт новому ученику. Старый потеряет доступ к классу. Подтвердите.', 'The remaining time transfers to the new student. The previous student loses class access. Confirm to continue.')}`,
      [[{ text: m(lang, '↔ Almashtirishni tasdiqlash', '↔ Подтвердить замену', '↔ Confirm replacement'), callback_data: `c:confirm:${id}:${extra}` }], ...back(lang)])
  }
  if (action === 'confirm') {
    const result = await replaceBotEnrollment(id, extra, chatId)
    for (const e of [result.old, result.next]) {
      const theirLang = await chatLang(e.telegramId)
      await trySend(e.telegramId, `${h(result.classroom.name)}\n${m(theirLang, 'Ustoz class joyini almashtirdi.', 'Преподаватель заменил место в классе.', 'Your teacher replaced a class seat.')}\n${e.id === result.next.id ? '💎' : '↔'} ${h(e.email)}`)
    }
    return showBotClass(chatId, result.classroom.id, lang)
  }
  if (action === 'plans') {
    await ownedClass(prisma, id, chatId)
    return planChoices(id, chatId, lang)
  }
  if (action === 'pro' || action === 'max') {
    await prisma.$transaction(async tx => {
      await lockBot(tx)
      await ownedClass(tx, id, chatId)
      if (await tx.botEnrollment.count({ where: { classId: id, paidUntil: { not: null } } }) || await tx.botOrder.count({ where: { classId: id, OR: [{ status: 'PROCESSING' }, { status: 'PENDING', expiresAt: { gt: new Date() } }] } })) throw new BotClassError('PLAN_LOCKED')
      await tx.botClass.update({ where: { id }, data: { plan: action === 'max' ? 'MAX' : 'PRO' } })
    })
    return showBotClass(chatId, id, lang)
  }
  if (action === 'personal' && ['PRO', 'MAX'].includes(id)) {
    return showPersonalWebsite(chatId, lang)
  }
  if (action === 'invoice') return showInvoice(chatId, id === 'personal' ? null : id, lang)
  if (action === 'checkout') {
    const quote = await prisma.botOrder.findFirst({ where: { id, payerTelegramId: chatId } })
    if (!quote) throw new BotClassError('ORDER_NOT_FOUND')
    if (!quote.classId) return showPersonalWebsite(chatId, lang)
    const order = await createBotOrder(quote.classId, chatId, id)
    return showOrder(chatId, order.id, lang)
  }
  if (action === 'pay') {
    if (id === 'personal') return showPersonalWebsite(chatId, lang)
    const order = await createBotOrder(id, chatId)
    return showOrder(chatId, order.id, lang)
  }
  if (action === 'order') return showOrder(chatId, id, lang)
}

export async function botErrorMessage(chatId: string, error: unknown, lang: Lang) {
  if (error instanceof z.ZodError) return send(chatId, m(lang, 'Ma’lumotni tekshiring. Gmail uchun example@gmail.com shaklidan, class nomi uchun 2–80 belgidan foydalaning.', 'Проверьте данные: Gmail в формате example@gmail.com, название класса — 2–80 символов.', 'Check your input: use example@gmail.com for Gmail and 2–80 characters for a class name.'))
  const messages: Record<string, [string, string, string]> = {
    TEACHER_EMAIL_REQUIRED: ['📩 Avval Gmail’ingizni tasdiqlang. «Sinf yaratish»ni bosing.', '📩 Сначала подтвердите Gmail. Нажмите «Создать класс».', '📩 Verify your Gmail first. Tap «Create class».'],
    CLASS_NOT_READY: ['⏳ Ustoz sinfni sozlayapti. Birozdan keyin shu havolani qayta oching.', '⏳ Преподаватель настраивает класс. Откройте ссылку немного позже.', '⏳ Your teacher is setting up this class. Open the link again shortly.'],
    RATE_UNAVAILABLE: ['🏦 Hozir Markaziy bank kursi olinmadi. Taxminiy narx hisoblanmadi. Birozdan keyin «Hisobni ko‘rish»ni qayta bosing.', '🏦 Не удалось получить курс ЦБ. Примерная цена не рассчитана. Нажмите «Посмотреть счёт» немного позже.', '🏦 The Central Bank rate could not be loaded. No estimated price was used. Try «View invoice» again shortly.'],
    AMOUNT_TOO_LARGE: ['⚠️ Hisob summasi limitdan oshdi. Kichikroq sinf bilan hisoblang.', '⚠️ Сумма счёта превышает лимит. Разделите класс на меньшие группы.', '⚠️ This invoice exceeds the amount limit. Use smaller classes.'],
    QUOTE_EXPIRED: ['⌛ Bu hisobning vaqti tugadi. «Hisobni yangilash» orqali yangi kurs va chegirmani tekshiring.', '⌛ Срок счёта истёк. Обновите счёт, чтобы проверить курс и скидку.', '⌛ This quote expired. Refresh the invoice to check the current rate and discount.'],
    QUOTE_CHANGED: ['🔄 Ro‘yxat, tarif yoki chegirma o‘zgargan. Hisobni qayta oching va yangi jami summani tekshiring.', '🔄 Список, тариф или скидка изменились. Откройте счёт заново и проверьте итог.', '🔄 The roster, plan or discount changed. Reopen the invoice and review the new total.'],
    ORDER_NOT_FOUND: ['🧾 Bu hisob topilmadi. Sinfingizni ochib, yangi hisob oling.', '🧾 Счёт не найден. Откройте свой класс и получите новый счёт.', '🧾 This invoice was not found. Open your class and get a new invoice.'],
    EMAIL_CODE_INVALID: ['Kod noto‘g‘ri yoki eskirgan. 10 daqiqada 5 tagacha urinish mumkin. Qayta boshlash: /cancel.', 'Неверный или просроченный код. До 5 попыток за 10 минут. Начать заново: /cancel.', 'The code is incorrect or expired. Up to 5 attempts in 10 minutes. Restart with /cancel.'],
    EMAIL_RATE_LIMIT: ['Yangi kod olishdan oldin bir daqiqa kuting.', 'Подождите минуту перед новым кодом.', 'Wait one minute before requesting another code.'],
    EMAIL_DELIVERY_FAILED: ['Kod yuborilmadi. Gmail’ni tekshirib, birozdan keyin qayta yozing.', 'Не удалось отправить код. Проверьте Gmail и повторите позже.', 'The code could not be sent. Check your Gmail and retry shortly.'],
    CLICK_UNAVAILABLE: ['🔔 Click hozircha ulanmagan.\n\n✅ Ro‘yxat va Gmail’lar saqlandi.\n📩 Havola so‘rovingiz qabul qilindi. Click ishga tushgach, bot sizga yangi hisob va to‘lov havolasini yuboradi.\n\nKurs va chegirma muddati o‘sha paytda qayta tekshiriladi.', '🔔 Click пока не подключён.\n\n✅ Список и Gmail сохранены.\n📩 Запрос ссылки принят. После подключения бот пришлёт новый счёт и ссылку на оплату.\n\nКурс и срок скидки будут проверены заново.', '🔔 Click is not connected yet.\n\n✅ Your roster and Gmail addresses are saved.\n📩 Your link request was accepted. The bot will send a new invoice and payment link when Click is connected.\n\nThe rate and discount deadline will be checked again then.'],
    NOT_OWNER: ['Bu classni faqat uning ustozi boshqaradi.', 'Управлять классом может только его преподаватель.', 'Only this class teacher can manage it.'],
    OWNER_EMAIL_REQUIRED: ['Avval classdagi “Ustoz Gmail’ini kiritish” tugmasini bosing.', 'Сначала укажите Gmail преподавателя в классе.', 'First add the teacher Gmail in the class.'],
    NOTHING_TO_PAY: ['✅ Hozir qo‘shimcha to‘lov yo‘q. Faol Premium saqlanadi. Yangi o‘quvchi qo‘shsangiz, uni tasdiqlab yangi hisob olasiz.', '✅ Сейчас дополнительная оплата не нужна. Активный Premium сохранён. Для нового ученика подтвердите Gmail и получите новый счёт.', '✅ No additional payment is due now. Active Premium is preserved. To add a student, approve their Gmail and get a new invoice.'],
    NO_APPROVED_STUDENTS: ['Avval kamida bitta o‘quvchi Gmail’ini tasdiqlang.', 'Сначала подтвердите Gmail хотя бы одного ученика.', 'Approve at least one student Gmail first.'],
    DUPLICATE_CLASS: ['Shu nomli classingiz bor. Boshqa nom yozing.', 'У вас уже есть класс с таким названием. Введите другое.', 'You already have a class with this name. Choose another name.'],
    CLASS_NOT_FOUND: ['Class havolasi yaroqsiz. Ustozdan yangi havola oling.', 'Ссылка класса недействительна. Попросите новую у преподавателя.', 'This class link is invalid. Ask your teacher for a new link.'],
    EMAIL_ALREADY_SUBMITTED: ['Bu Gmail yoki Telegram shu classga oldin yuborilgan. Gmail xato bo‘lsa, ustozdan uni qaytarishini so‘rang.', 'Этот Gmail или Telegram уже подан в класс. Если адрес неверный, попросите преподавателя вернуть его.', 'This Gmail or Telegram was already submitted to the class. Ask your teacher to return an incorrect address.'],
    PAYMENT_IN_PROGRESS: ['Bu joy bo‘yicha to‘lov jarayoni bor. Avval to‘lov holatini tekshiring.', 'Для этого места уже идёт оплата. Сначала проверьте её статус.', 'A payment is in progress for this seat. Check its status first.'],
    INVALID_REPLACEMENT: ['Almashtirish uchun faol eski joy va tasdiqlangan, to‘lanmagan yangi o‘quvchi kerak.', 'Для замены нужны активное старое место и подтверждённый новый ученик без оплаты.', 'Replacement needs an active old seat and an approved, unpaid new student.'],
    PLAN_LOCKED: ['To‘langan class tarifi saqlanadi. Yangi tarif uchun yangi class yarating.', 'Тариф оплаченного класса сохраняется. Для другого тарифа создайте новый класс.', 'A paid class keeps its plan. Create another class for a different plan.'],
    OWNER_EMAIL_LOCKED: ['Ustoz Gmail’i allaqachon belgilangan.', 'Gmail преподавателя уже установлен.', 'The teacher Gmail has already been set.'],
    PERSONAL_ACCOUNT_LOCKED: ['Shaxsiy premium Gmail’i va tarifi allaqachon belgilangan. Class xaridi alohida mavjud.', 'Gmail и тариф личного Premium уже установлены. Покупка класса доступна отдельно.', 'Your personal Premium Gmail and plan are already set. Class purchases are available separately.'],
  }
  const copy = error instanceof BotClassError ? messages[error.code] : undefined
  if (!copy) console.error('Classroom bot operation failed:', error instanceof Error ? error.message : 'Unknown error')
  let keyboard = back(lang)
  if (error instanceof BotClassError && ['QUOTE_EXPIRED', 'QUOTE_CHANGED', 'CLICK_UNAVAILABLE'].includes(error.code)) {
    const order = await prisma.botOrder.findFirst({ where: { payerTelegramId: chatId }, orderBy: { createdAt: 'desc' } })
    if (order) keyboard = [[{ text: m(lang, '🧾 Hisobni yangilash', '🧾 Обновить счёт', '🧾 Refresh invoice'), callback_data: `c:invoice:${order.classId ?? 'personal'}` }], ...keyboard]
  }
  return send(chatId, copy ? m(lang, ...copy) : m(lang, 'Amal bajarilmadi. Ma’lumotlaringiz saqlangan; birozdan keyin qayta urinib ko‘ring.', 'Не удалось выполнить действие. Данные сохранены; повторите чуть позже.', 'This action could not finish. Your data is saved; please retry shortly.'), keyboard)
}
