import crypto from 'node:crypto'
import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import { GROUP_MONTHLY_USD, PLAN_MONTHLY_USD, discountedAmount, extendBillingExpiry } from '../utils/billingCatalog.js'

type Tx = Prisma.TransactionClient
export class BotClassError extends Error {
  constructor(public code: string) { super(code) }
}
export const normalizeBotEmail = (value: string) => z.string().trim().toLowerCase().max(254).email().endsWith('@gmail.com').parse(value)
export async function lockBot(tx: Tx) {
  await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(hashtextextended('bot:classrooms', 0))`
}
export async function ownedClass(tx: Tx, classId: string, telegramId: string) {
  const classroom = await tx.botClass.findFirst({ where: { id: classId, ownerTelegramId: telegramId } })
  if (!classroom) throw new BotClassError('NOT_OWNER')
  return classroom
}
// Called only after the independent Gmail challenge has been consumed successfully.
export async function setBotTeacherEmail(telegramId: string, value: string) {
  const email = normalizeBotEmail(value)
  return prisma.$transaction(async tx => {
    await lockBot(tx)
    const previous = await tx.botTeacher.findUnique({ where: { telegramId } })
    if (previous && previous.email !== email) throw new BotClassError('OWNER_EMAIL_LOCKED')
    return tx.botTeacher.upsert({ where: { telegramId }, create: { telegramId, email }, update: {} })
  })
}
export async function createBotClass(telegramId: string, value: string) {
  const name = z.string().trim().min(2).max(80).refine(s => !/[\x00-\x1f]/.test(s)).parse(value)
  return prisma.$transaction(async tx => {
    await lockBot(tx)
    const teacher = await tx.botTeacher.findUnique({ where: { telegramId } })
    if (!teacher) throw new BotClassError('TEACHER_EMAIL_REQUIRED')
    if (await tx.botClass.count({ where: { ownerTelegramId: telegramId } }) >= 20) throw new BotClassError('CLASS_LIMIT')
    if (await tx.botClass.findFirst({ where: { ownerTelegramId: telegramId, name: { equals: name, mode: 'insensitive' } } })) throw new BotClassError('DUPLICATE_CLASS')
    const classroom = await tx.botClass.create({ data: { name, ownerTelegramId: telegramId, ownerEmail: teacher.email, inviteCode: crypto.randomBytes(16).toString('hex') } })
    await tx.botEnrollment.create({ data: { classId: classroom.id, telegramId, email: teacher.email, isTeacher: true, status: 'APPROVED', plan: 'MAX' } })
    return classroom
  })
}
export async function setBotOwnerEmail(classId: string, telegramId: string, value: string) {
  const email = normalizeBotEmail(value)
  return prisma.$transaction(async tx => {
    await lockBot(tx)
    await ownedClass(tx, classId, telegramId)
    const existing = await tx.botEnrollment.findFirst({ where: { classId, isTeacher: true } })
    if (existing && existing.email !== email && existing.status !== 'REPLACED') throw new BotClassError('OWNER_EMAIL_LOCKED')
    await tx.botClass.update({ where: { id: classId }, data: { ownerEmail: email } })
    await tx.botEnrollment.upsert({ where: { classId_telegramId: { classId, telegramId } },
      create: { classId, telegramId, email, isTeacher: true, status: 'APPROVED', plan: 'MAX' }, update: existing?.status === 'REPLACED' ? { email, status: 'APPROVED', userId: null, paidUntil: null, startsAt: null } : {} })
  })
}
export async function requestBotEnrollment(inviteCode: string, telegramId: string, value: string) {
  const email = normalizeBotEmail(value)
  return prisma.$transaction(async tx => {
    await lockBot(tx)
    const classroom = await tx.botClass.findUnique({ where: { inviteCode } })
    if (!classroom) throw new BotClassError('CLASS_NOT_FOUND')
    if (classroom.ownerTelegramId === telegramId || classroom.ownerEmail === email) throw new BotClassError('OWNER_IS_STUDENT')
    if (await tx.botEnrollment.count({ where: { classId: classroom.id, status: { notIn: ['REJECTED', 'REPLACED'] } } }) >= 201) throw new BotClassError('CLASS_FULL')
    const duplicate = await tx.botEnrollment.findFirst({ where: { classId: classroom.id, email, telegramId: { not: telegramId } } })
    if (duplicate) throw new BotClassError('EMAIL_ALREADY_SUBMITTED')
    const existing = await tx.botEnrollment.findFirst({ where: { classId: classroom.id, telegramId } })
    if (existing && (existing.email !== email && existing.status !== 'REJECTED')) throw new BotClassError('EMAIL_ALREADY_SUBMITTED')
    if (existing && existing.status !== 'REJECTED') return { classroom, enrollment: existing, fresh: false }
    const enrollment = existing ? await tx.botEnrollment.update({ where: { id: existing.id }, data: { status: 'PENDING', email } }) :
      await tx.botEnrollment.create({ data: { classId: classroom.id, email, telegramId, plan: classroom.plan } })
    return { classroom, enrollment, fresh: true }
  })
}
export async function decideBotEnrollment(id: string, telegramId: string, approve: boolean) {
  return prisma.$transaction(async tx => {
    await lockBot(tx)
    const enrollment = await tx.botEnrollment.findUniqueOrThrow({ where: { id } })
    if (!enrollment.classId || enrollment.isTeacher) throw new BotClassError('INVALID_STUDENT')
    const classroom = await ownedClass(tx, enrollment.classId, telegramId)
    const changed = await tx.botEnrollment.updateMany({ where: { id, status: 'PENDING' }, data: { status: approve ? 'APPROVED' : 'REJECTED' } })
    return { classroom, enrollment, changed: changed.count === 1 }
  })
}
// Only the seat's remaining entitlement moves. Personal subscriptions remain independent.
export async function replaceBotEnrollment(oldId: string, newId: string, telegramId: string, now = new Date()) {
  return prisma.$transaction(async tx => {
    await lockBot(tx)
    const old = await tx.botEnrollment.findUniqueOrThrow({ where: { id: oldId } })
    const next = await tx.botEnrollment.findUniqueOrThrow({ where: { id: newId } })
    if (!old.classId) throw new BotClassError('INVALID_STUDENT')
    const classroom = await ownedClass(tx, old.classId, telegramId)
    if (old.id === next.id || old.isTeacher || next.isTeacher || next.classId !== old.classId || old.status !== 'ACTIVE' ||
      !old.paidUntil || old.paidUntil <= now || next.status !== 'APPROVED' || (next.paidUntil && next.paidUntil > now)) throw new BotClassError('INVALID_REPLACEMENT')
    const pending = await tx.botOrderItem.count({ where: { enrollmentId: { in: [oldId, newId] }, order: { OR: [
      { status: 'PROCESSING' }, { status: 'PENDING', expiresAt: { gt: now } },
    ] } } })
    if (pending) throw new BotClassError('PAYMENT_IN_PROGRESS')
    await tx.botEnrollment.update({ where: { id: old.id }, data: { status: 'REPLACED', replacedBy: next.id } })
    await tx.botEnrollment.update({ where: { id: next.id }, data: { status: 'ACTIVE', plan: old.plan, startsAt: now, paidUntil: old.paidUntil } })
    if (classroom.siteCenterId) {
      const user = await tx.user.findUnique({ where: { email: old.email }, select: { id: true } })
      if (user) {
        const member = await tx.learningCenterMember.findUnique({ where: { centerId_userId: { centerId: classroom.siteCenterId, userId: user.id } } })
        if (member?.role === 'STUDENT') {
          await tx.learningCenterGroupMember.deleteMany({ where: { memberId: member.id } })
          await tx.learningCenterMember.update({ where: { id: member.id }, data: { status: 'LEFT' } })
        }
      }
    }
    await syncBotClass(tx, classroom.id)
    return { old, next, classroom }
  })
}

export async function botInvoice(classId: string | null, telegramId: string, tx: Tx = prisma, now = new Date()) {
  const classroom = classId ? await ownedClass(tx, classId, telegramId) : null
  if (classroom && !classroom.ownerEmail) throw new BotClassError('OWNER_EMAIL_REQUIRED')
  const enrollments = await tx.botEnrollment.findMany({ where: {
    ...(classId ? { classId } : { classId: null, telegramId }), status: { in: ['APPROVED', 'ACTIVE'] },
    OR: [{ paidUntil: null }, { paidUntil: { lte: now } }],
  }, orderBy: [{ isTeacher: 'desc' }, { createdAt: 'asc' }] })
  if (!enrollments.length) throw new BotClassError('NOTHING_TO_PAY')
  if (classId && !await tx.botEnrollment.count({ where: { classId, isTeacher: false, status: { in: ['APPROVED', 'ACTIVE'] } } })) throw new BotClassError('NO_APPROVED_STUDENTS')
  const spin = await tx.wheelSpin.findUnique({ where: { telegramId } })
  const reserved = spin ? await tx.botOrder.count({ where: { wheelSpinId: spin.id, OR: [{ status: 'PROCESSING' }, { status: 'PENDING', expiresAt: { gt: now } }] } }) : 0
  const siteReserved = spin ? await tx.paymentRequest.count({ where: { wheelSpinId: spin.id, status: { in: ['PENDING', 'PROCESSING', 'SUBMITTED'] } } }) : 0
  const discountPercent = spin && !spin.usedAt && spin.expiresAt > now && !reserved && !siteReserved ? spin.percent : 0
  const items = enrollments.map(seat => {
    const plan = seat.isTeacher ? 'MAX' : classroom?.plan ?? seat.plan
    const base = (classId ? GROUP_MONTHLY_USD : PLAN_MONTHLY_USD)[plan as 'PRO' | 'MAX']
    return { enrollmentId: seat.id, email: seat.email, plan, isTeacher: seat.isTeacher, amountUsd: base }
  })
  const subtotalUsd = items.reduce((sum, item) => sum + item.amountUsd, 0)
  return { classroom, items, subtotalUsd, discountPercent, amountUsd: discountedAmount(subtotalUsd, discountPercent), wheelSpinId: discountPercent ? spin!.id : null }
}

// Reconcile a paid classroom, including Gmail accounts created after the payment.
export async function syncBotClass(tx: Tx, classId: string) {
  let classroom = await tx.botClass.findUniqueOrThrow({ where: { id: classId } })
  if (!classroom.ownerEmail) return
  const owner = await tx.user.findUnique({ where: { email: classroom.ownerEmail }, select: { id: true } })
  if (!owner) return
  await tx.botEnrollment.updateMany({ where: { classId, email: classroom.ownerEmail, userId: null }, data: { userId: owner.id } })
  if (classroom.siteCenterId && !await tx.learningCenter.findUnique({ where: { id: classroom.siteCenterId }, select: { id: true } })) {
    classroom = await tx.botClass.update({ where: { id: classId }, data: { siteCenterId: null, siteGroupId: null } })
  }
  if (!classroom.siteCenterId) {
    const center = await tx.learningCenter.create({ data: { name: classroom.name, slug: `class-${classroom.id}`, createdById: owner.id,
      members: { create: { userId: owner.id, role: 'OWNER' } },
      groups: { create: { name: classroom.name, examTrack: 'BOTH', teacherId: owner.id } },
    }, include: { groups: true } })
    classroom = await tx.botClass.update({ where: { id: classId }, data: { siteCenterId: center.id, siteGroupId: center.groups[0].id } })
  }
  const seats = await tx.botEnrollment.findMany({ where: { classId, isTeacher: false, status: 'ACTIVE', paidUntil: { gt: new Date() } } })
  const users = await tx.user.findMany({ where: { email: { in: seats.map(seat => seat.email) } }, select: { id: true, email: true } })
  for (const user of users) {
    await tx.botEnrollment.updateMany({ where: { classId, email: user.email, userId: null }, data: { userId: user.id } })
    const member = await tx.learningCenterMember.upsert({ where: { centerId_userId: { centerId: classroom.siteCenterId!, userId: user.id } },
      create: { centerId: classroom.siteCenterId!, userId: user.id, role: 'STUDENT' }, update: { status: 'ACTIVE' } })
    if (member.role === 'STUDENT' && classroom.siteGroupId) await tx.learningCenterGroupMember.upsert({
      where: { groupId_memberId: { groupId: classroom.siteGroupId, memberId: member.id } },
      create: { groupId: classroom.siteGroupId, memberId: member.id }, update: {},
    })
  }
}

export async function syncBotAccount(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } })
  await prisma.botEnrollment.updateMany({ where: { email: user.email, userId: null }, data: { userId } })
  const classes = await prisma.botClass.findMany({ where: { OR: [{ ownerEmail: user.email }, { enrollments: { some: { email: user.email, status: 'ACTIVE' } } }] }, select: { id: true } })
  if (!classes.length) return
  await prisma.$transaction(async tx => {
    await lockBot(tx)
    for (const classroom of classes) await syncBotClass(tx, classroom.id)
  }, { timeout: 20000 })
}

export async function botAccessForEmail(tx: Tx, email: string, now = new Date()) {
  const seats = await tx.botEnrollment.findMany({ where: { email, status: 'ACTIVE', startsAt: { lte: now }, paidUntil: { gt: now } } })
  return seats.map(seat => ({ id: `bot:${seat.id}`, userId: '', audience: seat.plan, plan: `${seat.plan}_1`, startsAt: seat.startsAt!, expiresAt: seat.paidUntil!, updatedAt: seat.updatedAt }))
}

export { extendBillingExpiry }
