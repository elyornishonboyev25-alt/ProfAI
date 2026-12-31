import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { requireOwner } from '../middleware/owner.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import {
  planInput,
  eventInput,
  createPlan,
  snapshot,
  record,
  rollDay,
  type Plan,
} from '../services/studyPlan.js'
import { lockBilling, accountOverview } from '../services/billing.service.js'

const router = Router()
const goalSchema = z
  .object({
    exam: z.enum(['IELTS', 'SAT', 'BOTH']),
    ielts: z.number().min(4).max(9).multipleOf(0.5).nullable(),
    sat: z.number().int().min(400).max(1600).multipleOf(10).nullable(),
    plan: planInput.optional(),
    timeframe: z.enum(['MONTH', 'QUARTER', 'HALF_YEAR', 'UNDECIDED']),
  })
  .refine(
    (v) =>
      !v.plan ||
      (['IELTS', 'SAT', 'BOTH'][v.plan.exam] === v.exam &&
        (v.exam === 'SAT' || v.plan.band === v.ielts) &&
        (v.exam === 'IELTS' || v.plan.score === v.sat)),
  )
  .refine(
    (v) => (v.exam === 'SAT' || v.ielts !== null) && (v.exam === 'IELTS' || v.sat !== null),
    'Choose a target for each exam.',
  )

router.use(requireAuth)
router.get(
  '/',
  asyncHandler(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    const [state, profile] = await Promise.all([
      prisma.welcomeExperience.findUnique({ where: { userId: req.user!.id } }),
      prisma.userProfile.findUnique({ where: { userId: req.user!.id }, select: { targetExam: true } }),
    ])
    res.json({
      bonusClaimedAt: state?.bonusClaimedAt ?? null,
      freeResource: state?.freeResource ?? null,
      freeCompletedAt: state?.freeCompletedAt ?? null,
      targetExam: profile?.targetExam ?? null,
      serverNow: new Date().toISOString(),
    })
  }),
)

router.post(
  '/goals',
  asyncHandler(async (req, res) => {
    const goal = goalSchema.parse(req.body)
    const userId = req.user!.id
    const months = { MONTH: 1, QUARTER: 3, HALF_YEAR: 6, UNDECIDED: 0 }[goal.timeframe]
    const date = new Date()
    date.setUTCMonth(date.getUTCMonth() + months)
    const data = {
      targetExam: goal.exam,
      ...(goal.exam !== 'SAT' && { targetIeltsScore: goal.ielts }),
      ...(goal.exam !== 'IELTS' && { targetSatScore: goal.sat }),
      examDate: goal.plan
        ? goal.plan.dates.filter(Boolean).sort()[0]!
        : months
          ? date.toISOString().slice(0, 10)
          : null,
      onboardingCompletedAt: new Date(),
    }
    await prisma.$transaction(async (tx) => {
      await lockBilling(tx, userId)
      await tx.userProfile.upsert({ where: { userId }, create: { userId, ...data }, update: data })
      if (goal.plan) {
        const old = await tx.welcomeExperience.findUnique({ where: { userId } })
        const studyPlan = createPlan(goal.plan, old?.studyPlan as Plan | null)
        await tx.welcomeExperience.upsert({
          where: { userId },
          create: { userId, studyPlan },
          update: { studyPlan },
        })
      }
    })
    res.json({ saved: true })
  }),
)

router.get(
  '/plan',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id
    const offset = z.coerce
      .number()
      .int()
      .min(0)
      .max(3650000)
      .parse(req.query.day ?? 0)
    res.setHeader('Cache-Control', 'no-store')
    const data = await prisma.$transaction(async (tx) => {
      await lockBilling(tx, userId)
      const row = await tx.welcomeExperience.findUnique({ where: { userId } })
      const p = row?.studyPlan as Plan | null
      const paid = (await accountOverview(userId, tx)).access.active
      if (!p) return { paid, g: null }
      if (rollDay(p)) await tx.welcomeExperience.update({ where: { userId }, data: { studyPlan: p } })
      const view = snapshot(p, offset)
      return paid ? { ...view, paid } : { paid, g: view.g, tasks: [] }
    })
    res.json(data)
  }),
)
router.post(
  '/activity',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id,
      event = eventInput.parse(req.body)
    const status = await prisma.$transaction(async (tx) => {
      await lockBilling(tx, userId)
      const row = await tx.welcomeExperience.findUnique({ where: { userId } })
      const p = row?.studyPlan as Plan | null
      if (!p || !(await accountOverview(userId, tx)).access.active) return { tracked: false }
      rollDay(p)
      const tracked = record(p, event)
      if (tracked) await tx.welcomeExperience.update({ where: { userId }, data: { studyPlan: p } })
      return { tracked, done: p.items[event.resource]?.done === true }
    })
    res.json(status)
  }),
)

router.post(
  '/claim',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id
    const state = await prisma.$transaction(async (tx) => {
      await lockBilling(tx, userId)
      const existing = await tx.welcomeExperience.findUnique({ where: { userId } })
      if (existing?.bonusClaimedAt) return existing
      const bonusClaimedAt = new Date()
      return tx.welcomeExperience.upsert({
        where: { userId },
        create: { userId, bonusClaimedAt },
        update: { bonusClaimedAt },
      })
    })
    res.json({ bonusClaimedAt: state.bonusClaimedAt, percent: 50, serverNow: new Date().toISOString() })
  }),
)

const completedSchema = z.object({
  resource: z
    .string()
    .max(180)
    .regex(/^(?:test|mock):[\w:-]+$/),
  title: z.string().trim().min(1).max(180),
})
router.post(
  '/feedback/prompt',
  asyncHandler(async (req, res) => {
    const { resource, title } = completedSchema.parse(req.body)
    const userId = req.user!.id
    const show = await prisma.$transaction(async (tx) => {
      await lockBilling(tx, userId)
      const old = await tx.welcomeExperience.findUnique({ where: { userId } })
      const freeCompletedAt = old?.freeResource === resource ? (old.freeCompletedAt ?? new Date()) : undefined
      if (old?.feedbackShownAt) {
        if (freeCompletedAt)
          await tx.welcomeExperience.update({ where: { userId }, data: { freeCompletedAt } })
        return false
      }
      const feedbackShownAt = new Date()
      const data = { feedbackShownAt, feedbackTest: `${resource} · ${title}`, freeCompletedAt }
      await tx.welcomeExperience.upsert({ where: { userId }, create: { userId, ...data }, update: data })
      return true
    })
    res.json({ show })
  }),
)

router.post(
  '/feedback',
  asyncHandler(async (req, res) => {
    const data = z
      .object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(1000).optional() })
      .parse(req.body)
    const saved = await prisma.welcomeExperience.updateMany({
      where: { userId: req.user!.id, feedbackShownAt: { not: null }, ratedAt: null },
      data: { rating: data.rating, comment: data.comment || null, ratedAt: new Date() },
    })
    res.json({ saved: saved.count === 1 })
  }),
)

router.get(
  '/owner/feedback',
  requireOwner,
  asyncHandler(async (req, res) => {
    const page = z.coerce.number().int().min(1).max(10000).default(1).parse(req.query.page)
    const [distribution, items, total, invited] = await Promise.all([
      prisma.welcomeExperience.groupBy({
        by: ['rating'],
        where: { rating: { not: null } },
        _count: { _all: true },
      }),
      prisma.welcomeExperience.findMany({
        where: { rating: { not: null } },
        orderBy: { ratedAt: 'desc' },
        skip: (page - 1) * 25,
        take: 25,
        select: {
          userId: true,
          rating: true,
          comment: true,
          ratedAt: true,
          feedbackTest: true,
          user: { select: { fullName: true, email: true } },
        },
      }),
      prisma.welcomeExperience.count({ where: { rating: { not: null } } }),
      prisma.welcomeExperience.count({ where: { feedbackShownAt: { not: null } } }),
    ])
    res.json({
      items,
      total,
      invited,
      page,
      distribution: distribution.map((row) => ({ rating: row.rating, count: row._count._all })),
    })
  }),
)

export default router
