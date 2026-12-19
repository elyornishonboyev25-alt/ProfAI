import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { requireLearnerActivityOwner } from '../middleware/learnerActivityOwner.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { loadOwnerLearning, summarizeLearning } from '../services/ownerLearning.service.js'

const router = Router()
router.use(requireAuth, requireLearnerActivityOwner)
const pageSchema = z.coerce.number().int().min(1).max(1_000_000).default(1)
const listSchema = z.object({ q: z.string().trim().max(150).default(''), page: pageSchema })
router.get('/', asyncHandler(async (req, res) => {
  const parsed = listSchema.safeParse(req.query)
  if (!parsed.success) return res.status(400).json({ message: 'Invalid search or page.' })
  const { q, page } = parsed.data
  const where = q ? { OR: ['fullName', 'email', 'nickname'].map(field => ({ [field]: { contains: q, mode: 'insensitive' as const } })) } : {}
  const [items, total] = await prisma.$transaction([
    prisma.user.findMany({ where, skip: (page - 1) * 20, take: 20, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], select: {
      id: true, fullName: true, email: true, nickname: true, createdAt: true, lastActiveDate: true,
      authSessions: { orderBy: { lastSeenAt: 'desc' }, take: 1, select: { lastSeenAt: true } },
    } }), prisma.user.count({ where }),
  ])
  return res.json({ items: items.map(({ authSessions, ...user }) => ({ ...user, lastSeenAt: authSessions[0]?.lastSeenAt ?? user.lastActiveDate ?? null })), total, page, pageSize: 20 })
}))
const detailSchema = z.object({ page: pageSchema, category: z.enum(['all', 'tests', 'speaking', 'ai', 'articles', 'podcast', 'vocabulary', 'shadowing', 'other']).default('all'), days: z.enum(['all', '1', '7', '30']).default('all') })
router.get('/:userId', asyncHandler(async (req, res) => {
  const parsed = detailSchema.safeParse(req.query)
  if (!parsed.success || !/^[\w-]{1,100}$/.test(req.params.userId)) return res.status(400).json({ message: 'Invalid activity filter.' })
  const user = await prisma.user.findUnique({ where: { id: req.params.userId }, select: { id: true, fullName: true, email: true, nickname: true, createdAt: true, xp: true, level: true, currentStreak: true } })
  if (!user) return res.status(404).json({ message: 'Account not found.' })
  const { page, category, days } = parsed.data
  const data = await loadOwnerLearning(user.id)
  const since = days === 'all' ? 0 : Date.now() - Number(days) * 86400000
  const period = data.entries.filter(entry => Date.parse(entry.at) >= since)
  const filtered = period.filter(entry => category === 'all' || entry.category === category).sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id))
  return res.json({ user, summary: summarizeLearning(period), items: filtered.slice((page - 1) * 30, page * 30), total: filtered.length, page, pageSize: 30,
    aiUsage: data.aiUsage, updatedAt: new Date().toISOString() })
}))
export default router
