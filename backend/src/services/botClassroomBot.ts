import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { env } from '../config/env.js'
import { botLabels, botText as m } from './botClassroomText.js'
import { botInvoice, BotClassError, createBotClass, decideBotEnrollment, lockBot, normalizeBotEmail, ownedClass, replaceBotEnrollment, requestBotEnrollment, setBotOwnerEmail } from './botClassroom.service.js'
import { botClickEnabled, botClickUrl, createBotOrder, notifyBotOrder } from './botOrders.service.js'
import { call, chatLang, escapeHtml as h, formatUsd, send, siteUrl, trySend, wheelUrl, type Keyboard, type TgUser } from './telegramApi.js'
import type { Lang } from './telegramI18n.js'
import { requestBotEmailVerification, verifyBotEmailCode } from './botEmailVerification.service.js'

const classLink = (code: string) => `https://t.me/${env.TELEGRAM_BOT_USERNAME}?start=cls_${code}`
const session = (chatId: string, step: string, reference?: string) => prisma.botSession.upsert({ where: { chatId },
  create: { chatId, step, reference, expiresAt: new Date(Date.now() + 30 * 60000) }, update: { step, reference: reference ?? null, expiresAt: new Date(Date.now() + 30 * 60000) } })
const clearSession = (chatId: string) => prisma.botSession.deleteMany({ where: { chatId } })
const back = (lang: Lang): Keyboard => [[{ text: botLabels(lang).cancel, callback_data: 'c:home' }]]

export async function showBotHome(chatId: string, lang: Lang) {
  const labels = botLabels(lang)
  await clearSession(chatId)
  return call('sendMessage', { chat_id: chatId, parse_mode: 'HTML', text: m(lang,
    '<b>IvyGoo · Classes & Premium</b>\n\nUstoz: class yarating, havolani ulashing va Gmail’larni tasdiqlang. Butun class uchun bitta spinner, bitta hisob va bitta to‘lov.\n\nShaxsiy premium uchun ham spinner mavjud.',
    '<b>IvyGoo · Classes & Premium</b>\n\nПреподаватель: создайте класс, поделитесь ссылкой и подтвердите Gmail учеников. Одно колесо, один счёт и одна оплата за весь класс.\n\nДля личного Premium тоже доступно колесо.',
    '<b>IvyGoo · Classes & Premium</b>\n\nTeachers: create a class, share its link and approve student Gmail addresses. One wheel, one invoice and one payment for the whole class.\n\nThe wheel also works for personal Premium.'),
    reply_markup: { keyboard: [[{ text: labels.create }, { text: labels.classes }], [{ text: labels.spin }, { text: labels.premium }]], resize_keyboard: true, is_persistent: true },
  })
}

export async function showBotClasses(chatId: string, lang: Lang) {
  const classes = await prisma.botClass.findMany({ where: { ownerTelegramId: chatId }, orderBy: { createdAt: 'desc' }, take: 20 })
  const memberships = await prisma.botEnrollment.findMany({ where: { telegramId: chatId, isTeacher: false, classId: { not: null }, status: { notIn: ['REJECTED', 'REPLACED'] } }, include: { classroom: true }, take: 20 })
  const keyboard: Keyboard = classes.map(c => [{ text: c.name, callback_data: `c:view:${c.id}` }])
  keyboard.push([{ text: botLabels(lang).create, callback_data: 'c:new' }], ...back(lang))
  return send(chatId, `${m(lang, '<b>Classlarim</b>', '<b>Мои классы</b>', '<b>My classes</b>')}\n\n${memberships.map(e => `${h(e.classroom!.name)} · ${h(e.email)} · ${statusLabel(e.status, lang)}`).join('\n') || m(lang, 'Classlarni bot orqali boshqaring.', 'Управляйте классами через бота.', 'Manage your classes here.')}`, keyboard)
}
function statusLabel(status: string, lang: Lang) {
  const labels: Record<string, string> = {
    PENDING: m(lang, '⏳ Tasdiq kutilmoqda', '⏳ Ожидает подтверждения', '⏳ Awaiting approval'),
    APPROVED: m(lang, '✓ To‘lov kutilmoqda', '✓ Ожидает оплаты', '✓ Awaiting payment'),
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
  const pages = Math.max(1, Math.ceil(members.length / 10))
  page = Math.max(0, Math.min(page, pages - 1))
  const visible = members.slice(page * 10, page * 10 + 10)
  const lines = visible.map((e, i) => `${page * 10 + i + 1}. <code>${h(e.email)}</code>\n   ${e.status === 'ACTIVE' && e.paidUntil && e.paidUntil <= now ? m(lang, '⌛ Muddati tugagan', '⌛ Срок истёк', '⌛ Expired') : statusLabel(e.status, lang)}${e.paidUntil ? ` · ${e.paidUntil.toLocaleDateString('en-GB', { timeZone: 'Asia/Tashkent' })}` : ''}`)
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
    [{ text: m(lang, '🧾 Hisob va umumiy spinner', '🧾 Счёт и общее колесо', '🧾 Invoice & class wheel'), callback_data: `c:invoice:${classId}` }],
    [{ text: `${classroom.plan === 'MAX' ? 'Elite' : 'Pro'} · ${m(lang, 'Tarif', 'Тариф', 'Plan')}`, callback_data: `c:plans:${classId}` }, { text: '↻', callback_data: `c:view:${classId}` }], ...back(lang))
  return send(chatId, `<b>${h(classroom.name)}</b> · ${classroom.plan === 'MAX' ? 'Elite' : 'Pro'}\n${m(lang, 'Faol', 'Активно', 'Active')}: ${active} · ${m(lang, 'Tasdiq', 'Проверка', 'Review')}: ${pending} · ${m(lang, 'To‘lov', 'Оплата', 'Unpaid')}: ${approved}\n\n${lines.join('\n\n') || m(lang, 'Havolani o‘quvchilaringizga yuboring.', 'Отправьте ссылку ученикам.', 'Share the link with your students.')}\n\n${classLink(classroom.inviteCode)}\n\n${m(lang, 'O‘quvchini faqat tasdiqlangan yangi o‘quvchiga almashtirish mumkin. Yangi o‘quvchilarni istalgan payt qo‘shing.', 'Ученика можно только заменить подтверждённым новым учеником. Добавляйте новых учеников в любое время.', 'A student can only be replaced with an approved new student. Add new students anytime.')}`, keyboard)
}

async function showInvoice(chatId: string, classId: string | null, lang: Lang) {
  const existing = await prisma.botOrder.findFirst({ where: { classId, payerTelegramId: chatId,
    OR: [{ status: 'PROCESSING' }, { status: 'PENDING', expiresAt: { gt: new Date() } }] } })
  if (existing) return showOrder(chatId, existing.id, lang)
  const invoice = await botInvoice(classId, chatId)
  const keyboard: Keyboard = []
  if (!invoice.discountPercent) keyboard.push([{ text: classId ? m(lang, '🎡 Butun class uchun aylantirish', '🎡 Крутить за весь класс', '🎡 Spin for the whole class') : botLabels(lang).spin,
    web_app: { url: `${wheelUrl()}${classId ? `?class=${classId}` : ''}` } }])
  keyboard.push([{ text: m(lang, '💳 Click orqali to‘lash', '💳 Оплатить через Click', '💳 Pay with Click'), callback_data: `c:pay:${classId ?? 'personal'}` }],
    [{ text: m(lang, '↻ Hisobni yangilash', '↻ Обновить счёт', '↻ Refresh invoice'), callback_data: `c:invoice:${classId ?? 'personal'}` }], ...back(lang))
  for (let offset = 0; offset < invoice.items.length; offset += 10) {
    await send(chatId, `<b>${h(invoice.classroom?.name ?? 'IvyGoo Premium')}</b>\n\n${invoice.items.slice(offset, offset + 10).map(i => `${h(i.email)} · ${i.plan === 'MAX' ? 'Elite' : 'Pro'} · ${formatUsd(i.amountUsd)}`).join('\n')}`)
  }
  return send(chatId, `${m(lang, '1 oy · ustoz uchun Elite alohida qatorda', '1 месяц · Elite преподавателя отдельной строкой', '1 month · teacher Elite is a separate line item')}\n${m(lang, 'Jami', 'Итого', 'Subtotal')}: ${formatUsd(invoice.subtotalUsd)}\n${m(lang, 'Umumiy chegirma', 'Общая скидка', 'Overall discount')}: ${invoice.discountPercent}%\n<b>${m(lang, 'To‘lov', 'К оплате', 'Total')}: ${formatUsd(invoice.amountUsd)}</b>\n\n${m(lang, 'Class spinnerini faqat ustoz aylantiradi. Chegirma butun hisobga bir marta qo‘llanadi. Faol joylar qayta hisoblanmaydi.', 'Колесо класса крутит только преподаватель. Скидка применяется один раз ко всему счёту. Активные места повторно не оплачиваются.', 'Only the teacher spins for the class. One discount applies to the entire invoice. Active seats are not charged again.')}\n\n${botClickEnabled() ? m(lang, 'Yakuniy summa Click sahifasida so‘mda ko‘rsatiladi.', 'Итоговая сумма в сумах будет на странице Click.', 'The final total in UZS appears on Click.') : m(lang, 'Click hali ulanmagan. Ro‘yxat saqlanadi; hozir to‘lov olinmaydi.', 'Click пока не подключён. Список сохранён; оплата пока недоступна.', 'Click is not connected yet. Your roster is saved; payments are currently unavailable.')}`, keyboard)
}

export async function showOrder(chatId: string, id: string, lang: Lang) {
  const order = await prisma.botOrder.findFirst({ where: { id, payerTelegramId: chatId }, include: { items: true } })
  if (!order) throw new BotClassError('ORDER_NOT_FOUND')
  const keyboard: Keyboard = []
  if (['PENDING', 'PROCESSING'].includes(order.status) && (order.status === 'PROCESSING' || order.expiresAt > new Date())) keyboard.push([{ text: 'Click →', url: botClickUrl(order) }])
  if (order.status === 'PAID') await notifyBotOrder(id)
  keyboard.push([{ text: '↻', callback_data: `c:order:${id}` }], ...back(lang))
  return send(chatId, `<b>${m(lang, 'To‘lov holati', 'Статус оплаты', 'Payment status')}</b>\n\n${order.status === 'PAID' ? '✅' : '⏳'} ${order.status}\n${order.items.length} · ${order.amountUzs.toLocaleString('en-US')} UZS\n${m(lang, 'Chegirma', 'Скидка', 'Discount')}: ${order.discountPercent}%\n\n${m(lang, 'Premium faqat Click tasdiqlagan to‘lovdan keyin yoqiladi.', 'Premium включается только после подтверждения Click.', 'Premium activates only after Click confirms payment.')}`, keyboard)
}

export async function startClassJoin(chatId: string, code: string, lang: Lang) {
  const classroom = await prisma.botClass.findUnique({ where: { inviteCode: code } })
  if (!classroom) throw new BotClassError('CLASS_NOT_FOUND')
  if (classroom.ownerTelegramId === chatId) return showBotClass(chatId, classroom.id, lang)
  const existing = await prisma.botEnrollment.findFirst({ where: { classId: classroom.id, telegramId: chatId } })
  if (existing && !['REJECTED', 'PENDING'].includes(existing.status)) return send(chatId, `${h(classroom.name)}\n${h(existing.email)}\n${statusLabel(existing.status, lang)}`, back(lang))
  await session(chatId, 'JOIN_EMAIL', code)
  return send(chatId, `<b>${h(classroom.name)}</b>\n\n${m(lang, 'Shu classga qo‘shilish uchun Gmail akkauntingizni yozing. Gmail ustozga tekshirish uchun yuboriladi. To‘lovni ustoz amalga oshiradi.', 'Введите Gmail для вступления в этот класс. Адрес получит преподаватель для проверки. Оплату делает преподаватель.', 'Enter your Gmail to join this class. It will be sent to your teacher for review. Your teacher handles payment.')}`, back(lang))
}

export async function handleClassText(chatId: string, user: TgUser, text: string, lang: Lang, emailVerified = false): Promise<boolean> {
  const labels = botLabels(lang)
  if (text === labels.cancel || text === '/cancel') { await showBotHome(chatId, lang); return true }
  if (text === labels.create || text === '/class') { await handleClassCallback(chatId, user, 'c:new', lang); return true }
  if (text === labels.classes || text === '/classes' || text === '/group') { await clearSession(chatId); await showBotClasses(chatId, lang); return true }
  if (text === labels.spin || text === '/spin') {
    await clearSession(chatId)
    await send(chatId, m(lang, 'Class uchun ustoz class hisobidagi umumiy spinnerni ishlatadi. Shaxsiy xarid uchun quyidagi spinnerni oching.', 'Для класса преподаватель использует общее колесо в счёте класса. Для личной покупки откройте колесо ниже.', 'For a class, use the overall wheel in its invoice. For a personal purchase, open the wheel below.'), [[{ text: labels.spin, web_app: { url: wheelUrl() } }], [{ text: labels.classes, callback_data: 'c:list' }]])
    return true
  }
  if (text === labels.premium || text === '/premium') {
    await clearSession(chatId)
    await send(chatId, m(lang, 'Shaxsiy Premium · tarifni tanlang', 'Личный Premium · выберите тариф', 'Personal Premium · choose a plan'), [[{ text: 'Pro · $5.99', callback_data: 'c:personal:PRO' }, { text: 'Elite · $11.99', callback_data: 'c:personal:MAX' }], ...back(lang)])
    return true
  }
  if (text.startsWith('/')) return false
  const state = await prisma.botSession.findUnique({ where: { chatId } })
  if (!state) return false
  if (state.expiresAt <= new Date()) { await clearSession(chatId); await send(chatId, m(lang, 'Vaqt tugadi. Menyudan qayta boshlang.', 'Время истекло. Начните снова из меню.', 'This step expired. Start again from the menu.'), back(lang)); return true }
  if (state.step === 'EMAIL_CODE') {
    const verified = await verifyBotEmailCode(chatId, text)
    await session(chatId, verified.step, verified.reference ?? undefined)
    return handleClassText(chatId, user, verified.email, lang, true)
  }
  if (!emailVerified && ['OWNER_EMAIL', 'JOIN_EMAIL', 'PERSONAL_EMAIL'].includes(state.step)) {
    const email = await requestBotEmailVerification(chatId, text, state.step, state.reference)
    await session(chatId, 'EMAIL_CODE')
    await send(chatId, `${m(lang, '✅ Gmail qabul qilindi.', '✅ Gmail принят.', '✅ Gmail received.')}\n<code>${h(email)}</code>\n\n${m(lang, 'Gmail’ga yuborilgan 6 xonali kodni kiriting. Classga qo‘shilsangiz, ustoz o‘quv natijalaringizni ko‘ra oladi.', 'Введите 6-значный код из Gmail. После вступления в класс преподаватель сможет видеть ваши результаты обучения.', 'Enter the 6-digit code sent to Gmail. Joining a class lets its teacher see your learning results.')}`, back(lang))
    return true
  }
  if (state.step === 'CLASS_NAME') {
    const classroom = await createBotClass(chatId, text)
    await session(chatId, 'OWNER_EMAIL', classroom.id)
    await send(chatId, `<b>${h(classroom.name)}</b>\n\n${m(lang, 'Class yaratildi! O‘quvchilarga yuboring:', 'Класс создан! Отправьте ученикам:', 'Class created! Share with your students:')}\n${classLink(classroom.inviteCode)}\n\n${m(lang, 'Endi o‘zingizning Gmail akkauntingizni yozing. Saytdagi class shu hisobda ochiladi. Ustoz uchun Elite tarifining narxi hisobda alohida ko‘rinadi.', 'Теперь введите свой Gmail. Класс на сайте появится в этом аккаунте. Стоимость Elite преподавателя будет отдельной строкой в счёте.', 'Now enter your own Gmail. The website class belongs to this account. Your teacher Elite plan appears separately on the invoice.')}`, back(lang))
    return true
  }
  if (state.step === 'OWNER_EMAIL' && state.reference) {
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
  if (state.step === 'PERSONAL_EMAIL' && ['PRO', 'MAX'].includes(state.reference ?? '')) {
    const email = normalizeBotEmail(text)
    await prisma.$transaction(async tx => {
      await lockBot(tx)
      const existing = await tx.botEnrollment.findFirst({ where: { classId: null, telegramId: chatId } })
      if (existing && (existing.email !== email || existing.plan !== state.reference)) throw new BotClassError('PERSONAL_ACCOUNT_LOCKED')
      if (!existing) await tx.botEnrollment.create({ data: { email, telegramId: chatId, plan: state.reference!, status: 'APPROVED' } })
    })
    await clearSession(chatId)
    await showInvoice(chatId, null, lang)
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
    await session(chatId, 'CLASS_NAME')
    return send(chatId, m(lang, '<b>Yangi class</b>\n\nClass nomini yozing (2–80 belgi).', '<b>Новый класс</b>\n\nВведите название (2–80 символов).', '<b>New class</b>\n\nEnter a class name (2–80 characters).'), back(lang))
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
    return send(chatId, m(lang, 'O‘quvchilar uchun tarif · 1 oy. Ustoz uchun Elite: $9.99. Tarifni birinchi to‘lovgacha o‘zgartirish mumkin.', 'Тариф учеников · 1 месяц. Elite преподавателя: $9.99. Изменить тариф можно до первой оплаты.', 'Student plan · 1 month. Teacher Elite: $9.99. Change plans before the first payment.'), [[
      { text: 'Pro · $4.99', callback_data: `c:pro:${id}` }, { text: 'Elite · $9.99', callback_data: `c:max:${id}` },
    ], ...back(lang)])
  }
  if (action === 'pro' || action === 'max') {
    await prisma.$transaction(async tx => {
      await lockBot(tx)
      await ownedClass(tx, id, chatId)
      if (await tx.botEnrollment.count({ where: { classId: id, paidUntil: { not: null } } }) || await tx.botOrder.count({ where: { classId: id, status: { in: ['PENDING', 'PROCESSING'] } } })) throw new BotClassError('PLAN_LOCKED')
      await tx.botClass.update({ where: { id }, data: { plan: action === 'max' ? 'MAX' : 'PRO' } })
    })
    return showBotClass(chatId, id, lang)
  }
  if (action === 'personal' && ['PRO', 'MAX'].includes(id)) {
    await session(chatId, 'PERSONAL_EMAIL', id)
    return send(chatId, m(lang, 'Premium uchun o‘zingizning Gmail akkauntingizni yozing.', 'Введите свой Gmail для Premium.', 'Enter your own Gmail for Premium.'), back(lang))
  }
  if (action === 'invoice') return showInvoice(chatId, id === 'personal' ? null : id, lang)
  if (action === 'pay') {
    const order = await createBotOrder(id === 'personal' ? null : id, chatId)
    return showOrder(chatId, order.id, lang)
  }
  if (action === 'order') return showOrder(chatId, id, lang)
}

export async function botErrorMessage(chatId: string, error: unknown, lang: Lang) {
  if (error instanceof z.ZodError) return send(chatId, m(lang, 'Ma’lumotni tekshiring. Gmail uchun example@gmail.com shaklidan, class nomi uchun 2–80 belgidan foydalaning.', 'Проверьте данные: Gmail в формате example@gmail.com, название класса — 2–80 символов.', 'Check your input: use example@gmail.com for Gmail and 2–80 characters for a class name.'))
  const messages: Record<string, [string, string, string]> = {
    EMAIL_CODE_INVALID: ['Kod noto‘g‘ri yoki eskirgan. 10 daqiqada 5 tagacha urinish mumkin. Qayta boshlash: /cancel.', 'Неверный или просроченный код. До 5 попыток за 10 минут. Начать заново: /cancel.', 'The code is incorrect or expired. Up to 5 attempts in 10 minutes. Restart with /cancel.'],
    EMAIL_RATE_LIMIT: ['Yangi kod olishdan oldin bir daqiqa kuting.', 'Подождите минуту перед новым кодом.', 'Wait one minute before requesting another code.'],
    EMAIL_DELIVERY_FAILED: ['Kod yuborilmadi. Gmail’ni tekshirib, birozdan keyin qayta yozing.', 'Не удалось отправить код. Проверьте Gmail и повторите позже.', 'The code could not be sent. Check your Gmail and retry shortly.'],
    CLICK_UNAVAILABLE: ['Click hali ulanmagan. Class va Gmail’lar saqlangan. Click yoqilgach bot sizga to‘lov havolasini yuboradi; summa va chegirmani o‘sha payt tekshiring.', 'Click пока не подключён. Класс и Gmail сохранены. После подключения бот пришлёт ссылку на оплату; проверьте актуальные сумму и скидку.', 'Click is not connected yet. Your class and Gmail addresses are saved. The bot will send a payment link when Click is connected; review the current total and discount then.'],
    NOT_OWNER: ['Bu classni faqat uning ustozi boshqaradi.', 'Управлять классом может только его преподаватель.', 'Only this class teacher can manage it.'],
    OWNER_EMAIL_REQUIRED: ['Avval classdagi “Ustoz Gmail’ini kiritish” tugmasini bosing.', 'Сначала укажите Gmail преподавателя в классе.', 'First add the teacher Gmail in the class.'],
    NOTHING_TO_PAY: ['To‘lov kerak bo‘lgan tasdiqlangan o‘quvchi yo‘q. Faol premiumlar saqlangan.', 'Нет подтверждённых учеников, которым нужна оплата. Активный Premium сохранён.', 'No approved seats need payment. Active Premium is preserved.'],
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
  return send(chatId, copy ? m(lang, ...copy) : m(lang, 'Amal bajarilmadi. Ma’lumotlaringiz saqlangan; birozdan keyin qayta urinib ko‘ring.', 'Не удалось выполнить действие. Данные сохранены; повторите чуть позже.', 'This action could not finish. Your data is saved; please retry shortly.'), back(lang))
}
