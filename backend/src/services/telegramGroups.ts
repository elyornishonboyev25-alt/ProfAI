import type { PurchaseGroup, PurchaseGroupMember } from '@prisma/client'
import { env } from '../config/env.js'
import { prisma } from '../lib/prisma.js'
import { GROUP_MIN_SIZE, GROUP_LIFETIME_UZS } from '../utils/billingCatalog.js'
import { lockBilling } from './billing.service.js'
import { checkoutUrl, paymentProviders } from './paymentProviders.service.js'
import { chatLang, ensureSubscribed, escapeHtml, send, trySend, siteUrl, type Keyboard, type TgUser } from './telegramApi.js'
import { tr, type Lang } from './telegramI18n.js'

type GroupPlan = 'PRO' | 'MAX'
type GroupWithMembers = PurchaseGroup & { members: PurchaseGroupMember[] }
const ACTIVE = ['COLLECTING', 'OPEN', 'READY', 'PAYMENT_PENDING']
const PLAN_NAME: Record<GroupPlan, string> = { PRO: 'Premium Lifetime', MAX: 'Premium Lifetime' }

const handleOf = (user: TgUser) => user.username ? user.username.toLowerCase() : `id${user.id}`
const isPlaceholder = (username: string) => /^id\d+$/.test(username)
const joinLink = (groupId: string) => `https://t.me/${env.TELEGRAM_BOT_USERNAME}?start=grp_${groupId}`
const money = (amount: number) => `${new Intl.NumberFormat('en-US').format(amount).replace(/,/g, ' ')} UZS`
const price = (_group: PurchaseGroup) => money(GROUP_LIFETIME_UZS)
const localized = (lang: Lang, en: string, uz: string, ru: string) => lang === 'uz' ? uz : lang === 'ru' ? ru : en

function memberName(group: PurchaseGroup, member: PurchaseGroupMember, lang: Lang) {
  if (member.isLeader) return `${escapeHtml(group.leaderName)} (${tr(lang).you})`
  return isPlaceholder(member.username) ? tr(lang).you : `@${escapeHtml(member.username)}`
}

async function leaderGroup(leaderTelegramId: string) {
  return prisma.purchaseGroup.findFirst({ where: { leaderTelegramId, status: { in: ACTIVE } }, include: { members: { orderBy: [{ isLeader: 'desc' }, { username: 'asc' }] } }, orderBy: { createdAt: 'desc' } })
}

function roster(group: GroupWithMembers, lang: Lang) {
  const t = tr(lang)
  const joined = group.members.filter(member => member.joinedAt).length
  const lines = group.members.slice(0, 35).map(member => `${member.joinedAt ? '✅' : '⏳'} ${memberName(group, member, lang)}`)
  if (group.members.length > lines.length) lines.push(`… +${group.members.length - lines.length}`)
  return `${t.groupRoster(PLAN_NAME[group.plan as GroupPlan], price(group))}\n\n${lines.join('\n')}\n\n${t.groupReady(joined, group.members.length)}`
}

function shareKeyboard(group: GroupWithMembers, lang: Lang): Keyboard {
  const t = tr(lang)
  return [
    [{ text: t.btnShareGroup, url: `https://t.me/share/url?url=${encodeURIComponent(joinLink(group.id))}&text=${encodeURIComponent(t.shareGroupText)}` }],
    [{ text: t.btnRefresh, callback_data: 'grp:view' }, { text: t.btnCancel, callback_data: 'grp:cancel' }],
  ]
}

const readyKeyboard = (lang: Lang): Keyboard => {
  const t = tr(lang)
  return [
    [{ text: t.btnPay, callback_data: 'grp:pay' }],
    [{ text: t.btnRefreshInvoice, callback_data: 'grp:view' }, { text: t.btnCancel, callback_data: 'grp:cancel' }],
  ]
}

async function invoice(group: GroupWithMembers, lang: Lang, total = GROUP_LIFETIME_UZS * group.members.length) {
  const subtotal = `${group.members.length} × ${money(total / group.members.length)}`
  const payer = localized(lang, 'One payment by the organizer covers every linked learner.', 'Tashkilotchi barcha ulangan o‘quvchilar uchun bir marta to‘laydi.', 'Организатор оплачивает всех привязанных участников одним платежом.')
  return `<b>IvyGoo · ${localized(lang,'Lifetime Premium invoice','Umrbod Premium to‘lovi','Счёт за бессрочный Premium')}</b>\n\n${payer}\n\n${subtotal}\n\n<b>${localized(lang,'Total','Jami','Итого')}: ${money(total)}</b>`
}

function askUsernames(chatId: string, group: GroupWithMembers, lang: Lang) {
  const t = tr(lang)
  return send(chatId, t.askUsernames(PLAN_NAME[group.plan as GroupPlan], GROUP_MIN_SIZE - 1), [[{ text: t.btnCancel, callback_data: 'grp:cancel' }]])
}

export async function showGroup(chatId: string, user: TgUser, lang: Lang) {
  const t = tr(lang)
  const group = await leaderGroup(String(user.id))
  if (!group) {
    return send(chatId, localized(lang, '🎓 <b>Lifetime Premium for groups</b>\n\nInvite at least 10 learners, including yourself. Each learner links an IvyGoo account. As organizer, you pay one CLICK invoice for the entire group.\n\n52 500 UZS per learner · Lifetime Premium', '🎓 <b>Guruh uchun umrbod Premium</b>\n\nO‘zingiz bilan birga kamida 10 o‘quvchi to‘plang. Har bir a’zo IvyGoo hisobini ulaydi. Tashkilotchi sifatida guruh uchun CLICK orqali bir marta to‘laysiz.\n\nHar bir o‘quvchiga 52 500 so‘m · Umrbod Premium', '🎓 <b>Бессрочный Premium для групп</b>\n\nПригласите от 10 участников, включая себя. Каждый привязывает аккаунт IvyGoo. Организатор оплачивает один счёт через CLICK за всю группу.\n\n52 500 сум за участника · Бессрочный Premium'), [[{text:localized(lang,'Create group','Guruh yaratish','Создать группу'),callback_data:'grp:plan:MAX'}]])
  }
  if (group.status === 'PAYMENT_PENDING') return payGroup(chatId, group, lang)
  if (group.status === 'COLLECTING') return askUsernames(chatId, group, lang)
  if (group.status === 'READY') return send(chatId, `${roster(group, lang)}\n\n${await invoice(group, lang)}`, readyKeyboard(lang))
  return send(chatId, `${roster(group, lang)}\n\n${t.groupOpenHint}`, shareKeyboard(group, lang))
}

export async function choosePlan(chatId: string, user: TgUser, plan: string, lang: Lang) {
  if (plan !== 'PRO' && plan !== 'MAX') return
  if (!(await ensureSubscribed(chatId, user.id, 'grp:start', tr(lang).reasonGroup, lang))) return
  if (await leaderGroup(String(user.id))) return showGroup(chatId, user, lang)
  const group = await prisma.purchaseGroup.create({
    data: { leaderTelegramId: String(user.id), leaderName: user.username ? `@${user.username}` : (user.first_name ?? 'Ivygoo'), plan: 'MAX',
      members: { create: { username: handleOf(user), telegramId: String(user.id), joinedAt: new Date(), isLeader: true } } },
    include: { members: true },
  })
  return askUsernames(chatId, group, lang)
}

/** Handles the leader's message with friends' usernames. Returns true when the text was consumed. */
export async function handleGroupText(chatId: string, user: TgUser, text: string, lang: Lang) {
  const group = await prisma.purchaseGroup.findFirst({ where: { leaderTelegramId: String(user.id), status: 'COLLECTING' }, include: { members: true } })
  if (!group) return false
  const t = tr(lang)
  const own = handleOf(user)
  const names = [...new Set([...text.matchAll(/@?([A-Za-z][A-Za-z0-9_]{4,31})/g)].map(match => match[1].toLowerCase()))].filter(name => name !== own)
  if (names.length < GROUP_MIN_SIZE - 1) {
    await send(chatId, t.needMoreUsernames(GROUP_MIN_SIZE - 1, names.length, GROUP_MIN_SIZE))
    return true
  }
  const known = await prisma.purchaseGroupMember.findMany({ where: { username: { in: names }, telegramId: { not: null } }, select: { username: true, telegramId: true } })
  const linked = await prisma.telegramLink.findMany({ where: { username: { in: names, mode: 'insensitive' } }, select: { username: true, chatId: true } })
  const chats = new Map<string, string>()
  for (const item of known) if (item.telegramId) chats.set(item.username, item.telegramId)
  for (const item of linked) if (item.username) chats.set(item.username.toLowerCase(), item.chatId)
  await prisma.$transaction([
    prisma.purchaseGroupMember.createMany({ data: names.map(username => ({ groupId: group.id, username })), skipDuplicates: true }),
    prisma.purchaseGroup.update({ where: { id: group.id }, data: { status: 'OPEN' } }),
  ])
  const fresh = await leaderGroup(String(user.id))
  if (!fresh) return true
  await send(chatId, `${roster(fresh, lang)}\n\n${t.afterUsernames}`, shareKeyboard(fresh, lang))
  // Friends who already talk to the bot get the invitation directly, in their own language.
  for (const [username, chat] of chats) {
    if (!names.includes(username)) continue
    const theirs = tr(await chatLang(chat))
    await trySend(chat, theirs.directInvite(escapeHtml(fresh.leaderName), PLAN_NAME[fresh.plan as GroupPlan], price(fresh)), [[{ text: theirs.btnJoinGroup, callback_data: 'grp:join' }]])
  }
  return true
}

/** Marks the user as joined in every open group that invited their username. */
export async function joinGroups(chatId: string, user: TgUser, lang: Lang, explicit = false, groupId?: string) {
  const t = tr(lang)
  if (!user.username) {
    if (explicit) await send(chatId, t.needUsername)
    return false
  }
  const pending = await prisma.purchaseGroupMember.findMany({ where: { groupId, username: user.username.toLowerCase(), joinedAt: null, group: { status: 'OPEN' } }, select: { id: true, groupId: true } })
  if (!pending.length) {
    if (explicit) await send(chatId, t.noPendingGroup)
    return false
  }
  if (!(await ensureSubscribed(chatId, user.id, groupId ? `grp:join:${groupId}` : 'grp:join', t.reasonGroupJoin, lang))) return true
  for (const item of pending) {
    const joined = await prisma.purchaseGroupMember.updateMany({ where: { id: item.id, joinedAt: null }, data: { joinedAt: new Date(), telegramId: String(user.id) } })
    if (!joined.count) continue
    const group = await prisma.purchaseGroup.findUnique({ where: { id: item.groupId }, include: { members: { orderBy: [{ isLeader: 'desc' }, { username: 'asc' }] } } })
    if (!group) continue
    const complete = group.members.every(member => member.joinedAt)
    if (complete) await prisma.purchaseGroup.updateMany({ where: { id: group.id, status: 'OPEN' }, data: { status: 'READY' } })
    await send(chatId, t.joinedGroup(escapeHtml(group.leaderName)), [[{ text: t.btnLinkAccount, url: `${siteUrl()}/account` }]])
    const leaderLang = await chatLang(group.leaderTelegramId)
    const leader = tr(leaderLang)
    await trySend(group.leaderTelegramId, complete
      ? `${leader.allReady}\n\n${roster(group, leaderLang)}\n\n${await invoice(group, leaderLang)}`
      : `${leader.memberJoined(escapeHtml(user.username))}\n\n${roster(group, leaderLang)}`,
    complete ? readyKeyboard(leaderLang) : shareKeyboard(group, leaderLang))
  }
  return true
}

export async function handleGroupCallback(chatId: string, user: TgUser, data: string, lang: Lang) {
  const t = tr(lang)
  if (data === 'grp:start' || data === 'grp:view') {
    if (!(await ensureSubscribed(chatId, user.id, 'grp:start', t.reasonGroup, lang))) return
    return showGroup(chatId, user, lang)
  }
  if (data.startsWith('grp:plan:')) return choosePlan(chatId, user, data.slice(9), lang)
  if (/^grp:join:[a-z0-9]+$/.test(data)) return joinGroups(chatId, user, lang, true, data.slice(9))
  if (data === 'grp:join') return joinGroups(chatId, user, lang, true)
  if (data === 'grp:cancel') {
    const cancelled = await prisma.purchaseGroup.updateMany({ where: { leaderTelegramId: String(user.id), status: { in: ['COLLECTING','OPEN','READY'] } }, data: { status: 'CANCELLED' } })
    return send(chatId, cancelled.count ? t.groupCancelled : t.noActiveGroup)
  }
  if (data === 'grp:pay') {
    const group = await leaderGroup(String(user.id))
    if (!group || !['READY','PAYMENT_PENDING'].includes(group.status)) return showGroup(chatId, user, lang)
    return payGroup(chatId, group, lang)
  }
}

async function payGroup(chatId: string, group: GroupWithMembers, lang: Lang) {
  if (!paymentProviders().find(p => p.code === 'CLICK')?.enabled) return send(chatId, localized(lang,'Click is temporarily unavailable. Please try again later.','Click vaqtincha ishlamayapti. Keyinroq urinib ko‘ring.','CLICK временно недоступен.'))
  const links = await prisma.telegramLink.findMany({ where: { chatId: { in: group.members.map(m => m.telegramId).filter((v):v is string=>Boolean(v)) } }, select:{chatId:true,userId:true} })
  const accounts = new Map(links.map(link=>[link.chatId,link.userId]))
  const missing = group.members.filter(m=>!m.telegramId||!accounts.has(m.telegramId))
  if (missing.length || group.members.length < GROUP_MIN_SIZE || new Set(links.map(link=>link.userId)).size!==group.members.length) {
    return send(chatId, `${localized(lang,'Each member must link their own IvyGoo account before payment.','To‘lovdan oldin har bir a’zo o‘z IvyGoo akkauntini ulashi kerak.','Каждый участник должен привязать свой аккаунт IvyGoo до оплаты.')}\n${missing.slice(0, 35).map(m=>memberName(group,m,lang)).join(', ')}`, [[{text:tr(lang).btnLinkAccount,url:`${siteUrl()}/account`}],[{text:tr(lang).btnRefresh,callback_data:'grp:pay'}]])
  }
  const leaderId = accounts.get(group.leaderTelegramId)!
  try {
    const order = await prisma.$transaction(async tx=>{
      await lockBilling(tx,leaderId)
      await tx.$queryRaw`SELECT 1::int FROM "PurchaseGroup" WHERE id = ${group.id} FOR UPDATE`
      const fresh=await tx.purchaseGroup.findUniqueOrThrow({where:{id:group.id}})
      const existing=await tx.paymentRequest.findFirst({where:{reference:`group:${group.id}`,status:{in:['PENDING','PROCESSING','SUBMITTED']}}})
      if(existing)return existing
      if(!['READY','PAYMENT_PENDING'].includes(fresh.status))throw new Error('Group is no longer available.')
      if(await tx.paymentRequest.findFirst({where:{userId:leaderId,status:{in:['PENDING','PROCESSING','SUBMITTED']}}}))throw new Error('Finish or cancel your existing order first.')
      for(const member of group.members)await tx.purchaseGroupMember.update({where:{id:member.id},data:{accountUserId:accounts.get(member.telegramId!)!}})
      const amountUzs=GROUP_LIFETIME_UZS*group.members.length
      await tx.purchaseGroup.update({where:{id:group.id},data:{status:'PAYMENT_PENDING'}})
      return tx.paymentRequest.create({data:{userId:leaderId,plan:'GROUP_LIFETIME',audience:'MAX',months:0,discountPercent:50,amountUzs,amountMinor:amountUzs*100,currency:'UZS',method:'CLICK',reference:`group:${group.id}`}})
    })
    const url=order.checkoutUrl??(await checkoutUrl(order)).url
    if(!order.checkoutUrl)await prisma.paymentRequest.updateMany({where:{id:order.id,status:'PENDING'},data:{checkoutUrl:url}})
    return send(chatId,await invoice(group,lang,order.amountUzs),[[{text:localized(lang,'Pay for the group · CLICK','Guruh uchun to‘lash · CLICK','Оплатить за группу · CLICK'),url}],[{text:tr(lang).btnOpenAccount,url:`${siteUrl()}/premium?order=${order.id}`} ]])
  }catch(error){return send(chatId,escapeHtml(error instanceof Error?error.message:'Payment is unavailable. Please retry.'),readyKeyboard(lang))}
}
