import crypto from 'crypto'
import {
  LearningAssignmentKind,
  LearningCenterExamTrack,
  LearningCenterMemberStatus,
  LearningCenterRole,
  LearningSubmissionStatus,
  NotificationType,
  Prisma,
  TestCategory,
} from '@prisma/client'
import { Router, type Response } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { requireTeacherPlan, requireClassPlan } from '../services/billing.service.js'
import { syncBotAccount } from '../services/botClassroom.service.js'
import { validateBody, validateQuery } from '../middleware/validate.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { generateAiText } from '../services/aiProvider.service.js'
import { invalidateLeaderboardCache } from '../services/leaderboard.service.js'
import { invalidateSkillAnalyticsCache } from '../services/analytics.service.js'
import {
  average,
  buildDataDrivenInsight,
  classifyResult,
  isScored,
  normalizeTestAttempt,
  progressGrowth,
  round,
  summarizeStudent,
  type CenterStudentIdentity,
  type LearningResultPoint,
  type StudentProgressSummary,
} from '../services/learningCenterAnalytics.service.js'

const router = Router()

const STAFF_ROLES: LearningCenterRole[] = [
  LearningCenterRole.OWNER,
  LearningCenterRole.ADMIN,
  LearningCenterRole.TEACHER,
]
const MANAGER_ROLES: LearningCenterRole[] = [LearningCenterRole.OWNER, LearningCenterRole.ADMIN]

async function cleanMemberGroups(tx: Prisma.TransactionClient, centerId: string, member: { id: string; userId: string }, role: LearningCenterRole) {
  if (role === LearningCenterRole.STUDENT) {
    await tx.learningCenterGroup.updateMany({ where: { centerId, teacherId: member.userId }, data: { teacherId: null } })
  } else {
    await tx.learningCenterGroupMember.deleteMany({ where: { memberId: member.id, group: { centerId } } })
  }
}

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(3).max(120),
  city: z.string().trim().max(100).optional(),
  timezone: z.string().trim().min(3).max(80).default('Asia/Tashkent'),
  coverUrl: z.string().max(700_000).nullable().optional(),
})

const updateWorkspaceSchema = z.object({
  name: z.string().trim().min(3).max(120),
  city: z.string().trim().max(100).nullable(),
  coverUrl: z.string().max(700_000).nullable(),
})

function validCover(value: string | null | undefined) {
  return !value || /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(value)
}

const resultSyncSchema = z.object({
  sourceKey: z.string().trim().min(6).max(180),
  preserveExisting: z.boolean().optional(),
  sourceType: z.string().trim().min(2).max(60),
  examType: z.nativeEnum(TestCategory),
  skill: z.string().trim().min(3).max(80),
  title: z.string().trim().min(3).max(220),
  score: z.coerce.number().min(0).max(2000),
  maxScore: z.coerce.number().positive().max(2000),
  accuracy: z.coerce.number().min(0).max(100).nullable().optional(),
  durationSec: z.coerce.number().int().min(0).max(8 * 60 * 60).default(0),
  completedAt: z.string().datetime().optional(),
  breakdown: z.record(z.unknown()).optional(),
  assignmentId: z.string().trim().min(1).max(191).optional(),
})

const createGroupSchema = z.object({
  name: z.string().trim().min(2).max(100),
  examTrack: z.nativeEnum(LearningCenterExamTrack),
  teacherId: z.string().trim().min(1).max(191).nullable().optional(),
  targetScore: z.string().trim().max(40).optional(),
  schedule: z.string().trim().max(140).optional(),
})

const invitationSchema = z.object({
  email: z.string().trim().email().max(220).optional(),
  nickname: z.string().trim().min(2).max(80).optional(),
  role: z.nativeEnum(LearningCenterRole).refine((role) => role !== LearningCenterRole.OWNER, {
    message: 'Owner invitations are not supported.',
  }),
  groupId: z.string().trim().min(1).max(191).optional(),
  title: z.string().trim().max(100).optional(),
}).refine((input) => !(input.email && input.nickname), { message: 'Use an email or a nickname.' })

const assignmentSchema = z.object({
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().max(1000).optional(),
  kind: z.nativeEnum(LearningAssignmentKind),
  examTrack: z.nativeEnum(LearningCenterExamTrack),
  routePath: z.string().trim().startsWith('/').max(300).refine((value) => !value.startsWith('//') && !value.includes('\\'), { message: 'Use a local Ivygoo destination.' }),
  targetScore: z.string().trim().max(40).optional(),
  dueAt: z.string().datetime(),
  groupId: z.string().trim().min(1).max(191).optional(),
  studentId: z.string().trim().min(1).max(191).optional(),
}).refine((input) => !(input.groupId && input.studentId), {
  message: 'Choose all students, a group, or one student.',
}).refine((input) => !['WRITING', 'SPEAKING'].includes(input.kind) || input.examTrack === 'IELTS', {
  message: 'Writing and Speaking assignments use the IELTS track.',
})

const submissionSchema = z.object({
  status: z.enum(['ASSIGNED', 'IN_PROGRESS', 'COMPLETED']),
  progress: z.coerce.number().int().min(0).max(100),
})

const noteSchema = z.object({ note: z.string().trim().min(2).max(2000) })

const listQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  groupId: z.string().trim().max(191).optional(),
  exam: z.enum(['IELTS', 'SAT', 'BOTH']).optional(),
  status: z.enum(['ON_TRACK', 'WATCH', 'NEEDS_ATTENTION']).optional(),
  days: z.coerce.number().int().min(0).max(365).default(0),
  compact: z.enum(['1']).optional(),
  page: z.coerce.number().int().min(1).max(100000).optional(),
  pageSize: z.coerce.number().int().min(10).max(100).default(25),
})

type CenterAccess = Awaited<ReturnType<typeof findCenterAccess>>

function centerAverage(students: StudentProgressSummary[], exam: 'IELTS' | 'SAT') {
  const scores = students.filter(student => (exam === 'SAT' ? student.currentSatSource : student.currentIeltsSource) !== 'PROFILE')
    .map(student => exam === 'SAT' ? student.currentSat : student.currentIelts).filter((score): score is number => score !== null)
  return scores.length ? round(average(scores), exam === 'SAT' ? 0 : 1) : null
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 70) || 'learning-center'
}

async function uniqueSlug(name: string, db: Prisma.TransactionClient) {
  const base = slugify(name)
  const existing = await db.learningCenter.findUnique({ where: { slug: base }, select: { id: true } })
  if (!existing) return base
  return `${base}-${crypto.randomBytes(3).toString('hex')}`
}

function inviteCode() {
  return crypto.randomBytes(6).toString('base64url').toUpperCase()
}

async function findCenterAccess(slug: string, userId: string) {
  return prisma.learningCenterMember.findFirst({
    where: {
      userId,
      status: LearningCenterMemberStatus.ACTIVE,
      center: { slug },
    },
    include: {
      center: true,
      groups: { select: { groupId: true } },
    },
  })
}

async function requireCenterAccess(
  res: Response,
  slug: string,
  userId: string,
  roles?: LearningCenterRole[],
): Promise<NonNullable<CenterAccess> | null> {
  await requireClassPlan(userId)
  const membership = await findCenterAccess(slug, userId)
  if (!membership) {
    res.status(404).json({ message: 'Learning center workspace not found.' })
    return null
  }
  if (STAFF_ROLES.includes(membership.role)) await requireTeacherPlan(userId)
  if (roles && !roles.includes(membership.role)) {
    res.status(403).json({ message: 'You do not have permission to perform this workspace action.' })
    return null
  }
  return membership
}

async function studentScope(access: NonNullable<CenterAccess>) {
  if (access.role === LearningCenterRole.OWNER || access.role === LearningCenterRole.ADMIN) {
    const members = await prisma.learningCenterMember.findMany({
      where: { centerId: access.centerId, role: LearningCenterRole.STUDENT, status: LearningCenterMemberStatus.ACTIVE },
      select: { userId: true },
    })
    return members.map((member) => member.userId)
  }
  if (access.role === LearningCenterRole.STUDENT) return [access.userId]
  const members = await prisma.learningCenterGroupMember.findMany({
    where: {
      group: { centerId: access.centerId, teacherId: access.userId, archivedAt: null },
      member: { role: LearningCenterRole.STUDENT, status: LearningCenterMemberStatus.ACTIVE },
    },
    select: { member: { select: { userId: true } } },
  })
  return [...new Set(members.map((entry) => entry.member.userId))]
}

async function loadStudentIdentities(centerId: string, studentIds: string[], options: { where?: Prisma.UserWhereInput; skip?: number; take?: number } = {}) {
  if (!studentIds.length) return []
  return prisma.user.findMany({
    ...options,
    orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    where: {
      ...options.where,
      id: { in: studentIds },
      learningCenterMemberships: {
        some: { centerId, role: LearningCenterRole.STUDENT, status: LearningCenterMemberStatus.ACTIVE },
      },
    },
    select: {
      id: true,
      fullName: true,
      email: true,
      nickname: true,
      avatarUrl: true,
      googleAvatarUrl: true,
      learningCenterMemberships: {
        where: { centerId, role: LearningCenterRole.STUDENT, status: LearningCenterMemberStatus.ACTIVE },
        select: { joinedAt: true, groups: { where: { group: { archivedAt: null } }, select: { group: { select: { id: true, name: true } } } } },
      },
      currentStreak: true,
      profile: {
        select: {
          targetExam: true,
          targetScore: true,
          currentIeltsScore: true,
          targetIeltsScore: true,
          currentSatScore: true,
          targetSatScore: true,
        },
      },
    },
  })
}

async function loadResults(studentIds: string[], since?: Date) {
  const byStudent = new Map<string, LearningResultPoint[]>()
  for (const id of studentIds) byStudent.set(id, [])
  if (!studentIds.length) return byStudent

  const [attempts, assessments, speakingSessions] = await Promise.all([
    prisma.testAttempt.findMany({
      where: { userId: { in: studentIds }, ...(since ? { completedAt: { gte: since } } : {}) },
      orderBy: { completedAt: 'asc' },
      select: {
        id: true,
        userId: true,
        finalScore: true,
        percentage: true,
        timeSpentSec: true,
        totalQuestions: true,
        correctAnswers: true,
        breakdown: true,
        completedAt: true,
        test: { select: { title: true, category: true, subjects: true, description: true } },
      },
    }),
    prisma.assessmentResult.findMany({
      where: { userId: { in: studentIds }, ...(since ? { completedAt: { gte: since } } : {}) },
      orderBy: { completedAt: 'asc' },
      select: { id: true, userId: true, sourceKey: true, examType: true, skill: true, title: true,
        score: true, maxScore: true, accuracy: true, durationSec: true, completedAt: true, breakdown: true },
    }),
    prisma.speakingSession.findMany({
      where: { userId: { in: studentIds }, ...(since ? { createdAt: { gte: since } } : {}) },
      orderBy: { createdAt: 'asc' },
      select: { id: true, userId: true, createdAt: true, modeLabel: true, overallBand: true,
        durationSec: true, fluencyBand: true, lexicalBand: true, grammarBand: true, pronunciationBand: true },
    }),
  ])

  const assessmentBySource = new Map(assessments.map(result => [`${result.userId}:${result.sourceKey}`, result]))
  const consumed = new Set<string>()
  for (const attempt of attempts) {
    const identity = attempt.test.description?.match(/^Synced IELTS (Reading|Listening) attempt \((.+)\)$/)
    const candidate = identity ? assessmentBySource.get(`${attempt.userId}:ielts-${identity[1].toLowerCase()}-${identity[2]}-${attempt.completedAt.toISOString()}`) : undefined
    const saved = candidate?.breakdown as Record<string, unknown> | null | undefined
    // Repair metadata on the same historical attempt instead of counting a
    // recovered partial submission as a second completed test.
    const sameCounts = saved?.correct === attempt.correctAnswers && saved?.total === attempt.totalQuestions
    if (candidate && (saved?.partial !== true || sameCounts)) consumed.add(candidate.id)
    const breakdown = sameCounts ? { ...saved, ...(attempt.breakdown && typeof attempt.breakdown === 'object' ? attempt.breakdown as Record<string, unknown> : {}) } : attempt.breakdown
    byStudent.get(attempt.userId)?.push(normalizeTestAttempt({ ...attempt, breakdown }))
  }
  for (const result of assessments) {
    if (consumed.has(result.id)) continue
    byStudent.get(result.userId)?.push({
      id: result.id,
      examType: result.examType,
      skill: result.skill,
      title: result.title,
      score: result.score,
      maxScore: result.maxScore,
      accuracy: result.accuracy,
      durationSec: result.durationSec,
      completedAt: result.completedAt,
      source: 'ASSESSMENT_RESULT',
      breakdown: result.breakdown,
    })
  }
  // A speaking mock is saved both as a session and as a class assessment.
  // The XP ledger shares the session's exact timestamp and original event key,
  // so deduplicate by identity rather than matching scores or nearby times.
  const speakingEvents = speakingSessions.length ? await prisma.xpEvent.findMany({
    where: { userId: { in: studentIds }, source: 'SPEAKING', ...(since ? { earnedAt: { gte: since } } : {}) },
    select: { userId: true, earnedAt: true, eventKey: true },
  }) : []
  const speakingSources = new Map<string, string[]>()
  for (const event of speakingEvents) {
    const key = `${event.userId}:${event.earnedAt.toISOString()}`
    speakingSources.set(key, [...(speakingSources.get(key) ?? []), `speaking-${event.eventKey.replace(/^SPEAKING:/, '')}`])
  }
  const assessmentKeys = new Set(assessments.map((result) => `${result.userId}:${result.sourceKey}`))
  for (const session of speakingSessions) {
    const sources = speakingSources.get(`${session.userId}:${session.createdAt.toISOString()}`)
    if (sources?.length === 1 && assessmentKeys.has(`${session.userId}:${sources[0]}`)) {
      const assessment = assessments.find(result => result.userId === session.userId && result.sourceKey === sources[0])!
      const stored = byStudent.get(session.userId)?.find(result => result.source === 'ASSESSMENT_RESULT' && result.id === assessment.id)
      if (stored && isScored(stored)) continue
      // A verified server session replaces an ungraded duplicate placeholder.
      byStudent.set(session.userId, (byStudent.get(session.userId) ?? []).filter(result => result !== stored))
    }
    byStudent.get(session.userId)?.push({
      id: session.id,
      examType: TestCategory.IELTS,
      skill: 'IELTS_SPEAKING',
      title: session.modeLabel,
      score: session.overallBand,
      maxScore: 9,
      accuracy: null,
      durationSec: session.durationSec,
      completedAt: session.createdAt,
      source: 'SPEAKING_SESSION',
      breakdown: {
        fluency: session.fluencyBand,
        lexical: session.lexicalBand,
        grammar: session.grammarBand,
        pronunciation: session.pronunciationBand,
      },
    })
  }
  for (const [id, points] of byStudent) byStudent.set(id, points.map(classifyResult).sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime()))
  return byStudent
}

async function loadAssignmentStats(centerId: string, studentIds: string[]) {
  const map = new Map<string, { total: number; completed: number }>()
  for (const id of studentIds) map.set(id, { total: 0, completed: 0 })
  if (!studentIds.length) return map
  const submissions = await prisma.learningCenterAssignmentSubmission.findMany({
    where: { studentId: { in: studentIds }, assignment: { centerId, archivedAt: null } },
    select: { studentId: true, status: true },
  })
  for (const submission of submissions) {
    const current = map.get(submission.studentId) ?? { total: 0, completed: 0 }
    current.total += 1
    if (submission.status === LearningSubmissionStatus.COMPLETED) current.completed += 1
    map.set(submission.studentId, current)
  }
  return map
}

async function loadStudentSummaries(access: NonNullable<CenterAccess>, days = 0, groupId?: string) {
  let ids = await studentScope(access)
  if (groupId) {
    const groupMembers = await prisma.learningCenterGroupMember.findMany({
      where: { groupId, group: { centerId: access.centerId }, member: { userId: { in: ids } } },
      select: { member: { select: { userId: true } } },
    })
    ids = groupMembers.map((entry) => entry.member.userId)
  }
  const since = days === 0 ? new Date(0) : new Date(Date.now() - days * 86_400_000)
  const [students, results, assignmentStats] = await Promise.all([
    loadStudentIdentities(access.centerId, ids),
    loadResults(ids, since),
    loadAssignmentStats(access.centerId, ids),
  ])
  const summaries = students.map((student) => summarizeStudent(
    { ...student, avatarUrl: student.avatarUrl ?? student.googleAvatarUrl } as CenterStudentIdentity,
    results.get(student.id) ?? [],
    assignmentStats.get(student.id),
  ))
  return { summaries, results, students }
}

function assignmentStatus(submission: { status: LearningSubmissionStatus; assignment: { dueAt: Date } }) {
  if (submission.status === LearningSubmissionStatus.COMPLETED) return 'COMPLETED'
  if (submission.assignment.dueAt.getTime() < Date.now()) return 'OVERDUE'
  return submission.status
}

router.post(
  ['/results/sync', '/results/recover'],
  requireAuth,
  validateBody(resultSyncSchema),
  asyncHandler(async (req, res) => {
    const payload = req.body as z.infer<typeof resultSyncSchema>
    if (payload.score > payload.maxScore) {
      return res.status(400).json({ message: 'Score cannot exceed maximum score.' })
    }
    const completedAt = payload.completedAt ? new Date(payload.completedAt) : new Date()
    const result = await prisma.assessmentResult.upsert({
      where: { userId_sourceKey: { userId: req.user!.id, sourceKey: payload.sourceKey } },
      // Historical recovery must never replace a newer assessment or discard
      // its detailed criteria/answers. PostgreSQL's upsert keeps this atomic.
      update: payload.preserveExisting || req.path === '/results/recover' ? {} : {
        examType: payload.examType,
        skill: payload.skill,
        sourceType: payload.sourceType,
        title: payload.title,
        score: payload.score,
        maxScore: payload.maxScore,
        accuracy: payload.accuracy ?? null,
        durationSec: payload.durationSec,
        breakdown: payload.breakdown as Prisma.InputJsonValue | undefined,
        completedAt,
      },
      create: {
        userId: req.user!.id,
        examType: payload.examType,
        skill: payload.skill,
        sourceType: payload.sourceType,
        sourceKey: payload.sourceKey,
        title: payload.title,
        score: payload.score,
        maxScore: payload.maxScore,
        accuracy: payload.accuracy ?? null,
        durationSec: payload.durationSec,
        breakdown: payload.breakdown as Prisma.InputJsonValue | undefined,
        completedAt,
      },
    })

    if (payload.assignmentId) {
      await prisma.learningCenterAssignmentSubmission.updateMany({
        where: { assignmentId: payload.assignmentId, studentId: req.user!.id },
        data: { resultId: result.id, status: LearningSubmissionStatus.COMPLETED, progress: 100, submittedAt: completedAt },
      })
    }
    invalidateLeaderboardCache()
    invalidateSkillAnalyticsCache()
    return res.status(201).json({ result: { ...result, completedAt: result.completedAt.toISOString() } })
  }),
)

router.get(
  '/workspaces',
  requireAuth,
  asyncHandler(async (req, res) => {
    await syncBotAccount(req.user!.id)
    await requireClassPlan(req.user!.id)
    const memberships = await prisma.learningCenterMember.findMany({
      where: { userId: req.user!.id, status: LearningCenterMemberStatus.ACTIVE },
      orderBy: { joinedAt: 'asc' },
      include: {
        center: {
          include: {
            _count: {
              select: {
                members: { where: { status: LearningCenterMemberStatus.ACTIVE } },
                groups: { where: { archivedAt: null } },
              },
            },
          },
        },
      },
    })
    return res.json({
      workspaces: memberships.map((membership) => ({
        id: membership.center.id,
        name: membership.center.name,
        slug: membership.center.slug,
        logoUrl: membership.center.logoUrl,
        coverUrl: membership.center.coverUrl,
        city: membership.center.city,
        role: membership.role,
        memberCount: membership.center._count.members,
        groupCount: membership.center._count.groups,
      })),
    })
  }),
)

router.post(
  '/workspaces',
  requireAuth,
  validateBody(createWorkspaceSchema),
  asyncHandler(async (req, res) => {
    const payload = req.body as z.infer<typeof createWorkspaceSchema>
    await requireTeacherPlan(req.user!.id)
    if (!validCover(payload.coverUrl)) return res.status(400).json({ message: 'Choose a PNG, JPEG or WEBP class photo.' })
    const center = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(776391)`
      const duplicate = await tx.learningCenter.findFirst({ where: { name: { equals: payload.name, mode: 'insensitive' } }, select: { id: true } })
      if (duplicate) return null
      const slug = await uniqueSlug(payload.name, tx)
      return tx.learningCenter.create({
        data: {
          name: payload.name,
          slug,
          city: payload.city || null,
          coverUrl: payload.coverUrl || null,
          timezone: payload.timezone,
          createdById: req.user!.id,
          members: { create: { userId: req.user!.id, role: LearningCenterRole.OWNER, title: 'Class owner' } },
        },
      })
    })
    if (!center) return res.status(409).json({ message: 'A class with this name already exists. Choose another name.' })
    return res.status(201).json({ workspace: center })
  }),
)

router.patch(
  '/:slug/settings',
  requireAuth,
  validateBody(updateWorkspaceSchema),
  asyncHandler(async (req, res) => {
    const access = await requireCenterAccess(res, req.params.slug, req.user!.id, [LearningCenterRole.OWNER])
    if (!access) return
    if (access.center.createdById !== req.user!.id) return res.status(403).json({ message: 'Only the class creator can change settings.' })
    const payload = req.body as z.infer<typeof updateWorkspaceSchema>
    if (!validCover(payload.coverUrl)) return res.status(400).json({ message: 'Choose a PNG, JPEG or WEBP class photo.' })
    const center = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(776391)`
      const nameChanged = payload.name.toLocaleLowerCase() !== access.center.name.toLocaleLowerCase()
      const duplicate = nameChanged
        ? await tx.learningCenter.findFirst({ where: { id: { not: access.centerId }, name: { equals: payload.name, mode: 'insensitive' } }, select: { id: true } })
        : null
      if (duplicate) return null
      return tx.learningCenter.update({ where: { id: access.centerId }, data: { name: payload.name, city: payload.city || null, coverUrl: payload.coverUrl || null } })
    })
    if (!center) return res.status(409).json({ message: 'A class with this name already exists. Choose another name.' })
    return res.json({ workspace: center })
  }),
)

router.delete(
  '/:slug/settings',
  requireAuth,
  asyncHandler(async (req, res) => {
    const access = await requireCenterAccess(res, req.params.slug, req.user!.id, [LearningCenterRole.OWNER])
    if (!access) return
    if (access.center.createdById !== req.user!.id) return res.status(403).json({ message: 'Only the class creator can delete this class.' })
    await prisma.learningCenter.delete({ where: { id: access.centerId } })
    return res.status(204).send()
  }),
)

router.post(
  '/join/:code',
  requireAuth,
  asyncHandler(async (req, res) => {
    await requireClassPlan(req.user!.id)
    const invitation = await prisma.learningCenterInvitation.findUnique({
      where: { code: req.params.code.toUpperCase() },
      include: { center: true },
    })
    if (invitation?.role === LearningCenterRole.TEACHER) await requireTeacherPlan(req.user!.id)
    if (!invitation || invitation.acceptedAt || invitation.expiresAt.getTime() < Date.now()) {
      return res.status(404).json({ message: 'This invitation is invalid or has expired.' })
    }
    const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { email: true } })
    if (invitation.email && user?.email.toLowerCase() !== invitation.email.toLowerCase()) {
      return res.status(403).json({ message: 'This invitation was issued to a different email address.' })
    }
    if (invitation.role === LearningCenterRole.ADMIN) {
      return res.status(403).json({ message: 'Only the class owner can assign administrators directly.' })
    }
    const currentMember = await prisma.learningCenterMember.findUnique({
      where: { centerId_userId: { centerId: invitation.centerId, userId: req.user!.id } },
      select: { role: true },
    })
    if (currentMember?.role === LearningCenterRole.OWNER || currentMember?.role === LearningCenterRole.ADMIN || (currentMember?.role === LearningCenterRole.TEACHER && invitation.role === LearningCenterRole.STUDENT)) {
      return res.status(409).json({ message: 'You already have a higher role in this class.' })
    }
    const member = await prisma.$transaction(async (tx) => {
      const claimed = await tx.learningCenterInvitation.updateMany({
        where: { id: invitation.id, acceptedAt: null, expiresAt: { gt: new Date() } },
        data: { acceptedAt: new Date() },
      })
      if (!claimed.count) return null
      const joined = await tx.learningCenterMember.upsert({
        where: { centerId_userId: { centerId: invitation.centerId, userId: req.user!.id } },
        update: { role: invitation.role, status: LearningCenterMemberStatus.ACTIVE },
        create: { centerId: invitation.centerId, userId: req.user!.id, role: invitation.role },
      })
      await cleanMemberGroups(tx, invitation.centerId, joined, invitation.role)
      if (invitation.groupId && invitation.role === LearningCenterRole.STUDENT) {
        await tx.learningCenterGroupMember.upsert({
          where: { groupId_memberId: { groupId: invitation.groupId, memberId: joined.id } },
          update: {},
          create: { groupId: invitation.groupId, memberId: joined.id },
        })
      }
      return joined
    })
    if (!member) return res.status(409).json({ message: 'This invitation has already been accepted. Ask the owner for a new link.' })
    return res.json({ workspace: invitation.center, membership: member })
  }),
)

router.get(
  '/:slug/overview',
  requireAuth,
  validateQuery(z.object({ days: z.coerce.number().int().min(7).max(365).default(90) })),
  asyncHandler(async (req, res) => {
    const access = await requireCenterAccess(res, req.params.slug, req.user!.id)
    if (!access) return
    const days = Number(req.query.days ?? 90)
    const { summaries, results } = await loadStudentSummaries(access, days)
    const scopedGroupWhere: Prisma.LearningCenterGroupWhereInput = {
      centerId: access.centerId,
      archivedAt: null,
      ...(access.role === LearningCenterRole.TEACHER ? { teacherId: access.userId } : {}),
      ...(access.role === LearningCenterRole.STUDENT ? { members: { some: { memberId: access.id } } } : {}),
    }
    const [teacherCount, groupCount, submissions, groups] = await Promise.all([
      MANAGER_ROLES.includes(access.role)
        ? prisma.learningCenterMember.count({
            where: { centerId: access.centerId, role: { in: [LearningCenterRole.TEACHER, LearningCenterRole.ADMIN] }, status: LearningCenterMemberStatus.ACTIVE },
          })
        : Promise.resolve(access.role === LearningCenterRole.TEACHER ? 1 : 0),
      prisma.learningCenterGroup.count({ where: scopedGroupWhere }),
      prisma.learningCenterAssignmentSubmission.findMany({
        where: { assignment: { centerId: access.centerId, archivedAt: null }, studentId: { in: summaries.map((item) => item.id) } },
        include: { assignment: { select: { dueAt: true } } },
      }),
      prisma.learningCenterGroup.findMany({
        where: scopedGroupWhere,
        include: {
          teacher: { select: { id: true, fullName: true, avatarUrl: true } },
          members: { include: { member: { select: { userId: true } } } },
        },
      }),
    ])
    const satStudents = summaries.filter((student) => student.targetExam === 'SAT' || student.targetExam === 'BOTH' || student.currentSat)
    const ieltsStudents = summaries.filter((student) => student.targetExam === 'IELTS' || student.targetExam === 'BOTH' || student.currentIelts)
    const completed = submissions.filter((submission) => submission.status === LearningSubmissionStatus.COMPLETED).length

    const activityMap = new Map<string, { attempts: number; activeStudents: Set<string> }>()
    for (const [studentId, points] of results) {
      for (const point of points) {
        const key = point.completedAt.toISOString().slice(0, 10)
        const bucket = activityMap.get(key) ?? { attempts: 0, activeStudents: new Set<string>() }
        bucket.attempts += 1
        bucket.activeStudents.add(studentId)
        activityMap.set(key, bucket)
      }
    }
    const activity = [...activityMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, value]) => ({ date, attempts: value.attempts, activeStudents: value.activeStudents.size }))

    const teacherPerformance = groups.flatMap((group) => {
      if (!group.teacher) return []
      const studentIds = new Set(group.members.map((member) => member.member.userId))
      const groupStudents = summaries.filter((student) => studentIds.has(student.id))
      return [{
        id: group.teacher.id,
        fullName: group.teacher.fullName,
        avatarUrl: group.teacher.avatarUrl,
        groupName: group.name,
        students: groupStudents.length,
        averageScore: round(average(groupStudents.filter(student => student.scoredAttempts > 0).map((student) => student.averageScore))),
        improving: groupStudents.filter((student) => student.improvement > 0).length,
      }]
    })

    return res.json({
      workspace: {
        id: access.center.id,
        name: access.center.name,
        slug: access.center.slug,
        city: access.center.city,
        logoUrl: access.center.logoUrl,
        role: access.role,
      },
      metrics: {
        totalStudents: summaries.length,
        satStudents: satStudents.length,
        ieltsStudents: ieltsStudents.length,
        activeTeachers: teacherCount,
        groups: groupCount,
        averageSat: centerAverage(satStudents, 'SAT'),
        averageIelts: centerAverage(ieltsStudents, 'IELTS'),
        assignmentsCompleted: submissions.length ? round((completed / submissions.length) * 100) : 0,
        studentsImproving: summaries.length ? round((summaries.filter((student) => student.improvement > 0).length / summaries.length) * 100) : 0,
      },
      activity,
      topImproving: [...summaries].sort((a, b) => b.improvement - a.improvement).slice(0, 5),
      needsAttention: summaries.filter((student) => student.status === 'NEEDS_ATTENTION').sort((a, b) => a.improvement - b.improvement).slice(0, 6),
      recentStudents: [...summaries].sort((a, b) => (b.lastActiveAt ?? '').localeCompare(a.lastActiveAt ?? '')).slice(0, 6),
      assignmentPipeline: {
        assigned: submissions.filter((item) => assignmentStatus(item) === 'ASSIGNED').length,
        inProgress: submissions.filter((item) => assignmentStatus(item) === 'IN_PROGRESS').length,
        completed,
        overdue: submissions.filter((item) => assignmentStatus(item) === 'OVERDUE').length,
      },
      teacherPerformance,
    })
  }),
)

router.get(
  '/:slug/students',
  requireAuth,
  validateQuery(listQuerySchema),
  asyncHandler(async (req, res) => {
    const access = await requireCenterAccess(res, req.params.slug, req.user!.id)
    if (!access) return
    const query = req.query as unknown as z.infer<typeof listQuerySchema>
    let ids = await studentScope(access)
    if (query.groupId) {
      const members = await prisma.learningCenterGroupMember.findMany({
        where: { groupId: query.groupId, group: { centerId: access.centerId, archivedAt: null }, member: { userId: { in: ids } } },
        select: { member: { select: { userId: true } } },
      })
      ids = members.map(entry => entry.member.userId)
    }
    const participation = (exam: 'IELTS' | 'SAT'): Prisma.UserWhereInput => ({ OR: [
      { profile: { targetExam: { in: [exam, 'BOTH'] } } },
      { attempts: { some: { test: { category: exam } } } },
      { assessmentResults: { some: { examType: exam } } },
      ...(exam === 'IELTS' ? [{ speakingSessions: { some: {} } }] : []),
    ] })
    const where: Prisma.UserWhereInput = {
      ...(query.search ? { OR: [
        { fullName: { contains: query.search, mode: 'insensitive' } },
        { nickname: { contains: query.search.replace(/^@/, ''), mode: 'insensitive' } },
        ...(STAFF_ROLES.includes(access.role) ? [{ email: { contains: query.search, mode: 'insensitive' as const } }] : []),
      ] } : {}),
      ...(query.exam ? { AND: query.exam === 'BOTH' ? [participation('IELTS'), participation('SAT')] : [participation(query.exam)] } : {}),
    }
    // Ordinary directory pages load histories for only the visible learners.
    // Status is derived from history; evaluate it in bounded batches before paging.
    const paged = query.page !== undefined
    const countWhere: Prisma.UserWhereInput = { ...where, id: { in: ids }, learningCenterMemberships: { some: {
      centerId: access.centerId, role: LearningCenterRole.STUDENT, status: LearningCenterMemberStatus.ACTIVE,
    } } }
    if (query.compact === '1') {
      const students = ids.length ? await prisma.user.findMany({ where: countWhere, orderBy: [{ fullName: 'asc' }, { id: 'asc' }], select: { id: true, fullName: true } }) : []
      return res.json({ students })
    }
    const total = query.status ? 0 : ids.length ? await prisma.user.count({ where: countWhere }) : 0
    const page = paged && !query.status ? Math.min(query.page!, Math.max(1, Math.ceil(total / query.pageSize))) : query.page ?? 1
    const students = await loadStudentIdentities(access.centerId, ids, {
      where, ...(paged && !query.status ? { skip: (page - 1) * query.pageSize, take: query.pageSize } : {}),
    })
    const since = query.days ? new Date(Date.now() - query.days * 86_400_000) : undefined
    const summaries: Array<StudentProgressSummary & { email?: string | null; groups: Array<{ id: string; name: string }>; joinedAt: string | null }> = []
    for (let index = 0; index < students.length; index += 100) {
      const batch = students.slice(index, index + 100)
      const batchIds = batch.map(student => student.id)
      const [results, assignments] = await Promise.all([loadResults(batchIds, since), loadAssignmentStats(access.centerId, batchIds)])
      for (const student of batch) {
        const summary = summarizeStudent({ ...student, avatarUrl: student.avatarUrl ?? student.googleAvatarUrl }, results.get(student.id) ?? [], assignments.get(student.id))
        if (query.status && summary.status !== query.status) continue
        const membership = student.learningCenterMemberships?.[0]
        summaries.push({ ...summary,
          ...(STAFF_ROLES.includes(access.role) ? { email: student.email } : {}),
          groups: membership?.groups.map(entry => entry.group) ?? [], joinedAt: membership?.joinedAt.toISOString() ?? null,
        })
      }
    }
    const filteredTotal = query.status ? summaries.length : total
    const finalPage = Math.min(page, Math.max(1, Math.ceil(filteredTotal / query.pageSize)))
    return res.json({ students: paged && query.status ? summaries.slice((finalPage - 1) * query.pageSize, finalPage * query.pageSize) : summaries,
      pagination: { page: finalPage, pageSize: query.pageSize, total: filteredTotal, pages: Math.max(1, Math.ceil(filteredTotal / query.pageSize)) } })
  }),
)

router.get(
  '/:slug/students/:studentId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const access = await requireCenterAccess(res, req.params.slug, req.user!.id)
    if (!access) return
    const allowed = await studentScope(access)
    if (!allowed.includes(req.params.studentId)) return res.status(404).json({ message: 'Student not found in your accessible groups.' })
    const [students, resultMap, assignmentStats, groups, assignments, notes] = await Promise.all([
      loadStudentIdentities(access.centerId, [req.params.studentId]),
      loadResults([req.params.studentId]),
      loadAssignmentStats(access.centerId, [req.params.studentId]),
      prisma.learningCenterGroup.findMany({
        where: { centerId: access.centerId, archivedAt: null, members: { some: { member: { userId: req.params.studentId } } } },
        select: { id: true, name: true, examTrack: true, teacher: { select: { id: true, fullName: true } } },
      }),
      prisma.learningCenterAssignmentSubmission.findMany({
        where: { studentId: req.params.studentId, assignment: { centerId: access.centerId, archivedAt: null } },
        orderBy: { assignment: { dueAt: 'desc' } },
        include: { assignment: { include: { group: { select: { name: true } } } } },
      }),
      STAFF_ROLES.includes(access.role)
        ? prisma.learningCenterTeacherNote.findMany({
            where: { centerId: access.centerId, studentId: req.params.studentId },
            orderBy: { createdAt: 'desc' },
            take: 20,
            include: { author: { select: { id: true, fullName: true, avatarUrl: true } } },
          })
        : Promise.resolve([]),
    ])
    const student = students[0]
    if (!student) return res.status(404).json({ message: 'Student not found.' })
    const results = resultMap.get(student.id) ?? []
    const summary = summarizeStudent({ ...student, avatarUrl: student.avatarUrl ?? student.googleAvatarUrl } as CenterStudentIdentity, results, assignmentStats.get(student.id))
    return res.json({
      student: { ...summary, joinedAt: student.learningCenterMemberships?.[0]?.joinedAt.toISOString() ?? null, ...(STAFF_ROLES.includes(access.role) ? { email: student.email } : {}) },
      groups,
      results: [...results].reverse().map(({ breakdown: _breakdown, ...result }) => ({ ...result, completedAt: result.completedAt.toISOString() })),
      insight: buildDataDrivenInsight(summary, results),
      assignments: assignments.map((submission) => ({
        id: submission.id,
        assignmentId: submission.assignmentId,
        title: submission.assignment.title,
        description: submission.assignment.description,
        kind: submission.assignment.kind,
        examTrack: submission.assignment.examTrack,
        routePath: submission.assignment.routePath,
        targetScore: submission.assignment.targetScore,
        dueAt: submission.assignment.dueAt.toISOString(),
        groupName: submission.assignment.group?.name ?? null,
        status: assignmentStatus(submission),
        progress: submission.progress,
        submittedAt: submission.submittedAt?.toISOString() ?? null,
      })),
      notes: notes.map((note) => ({ ...note, createdAt: note.createdAt.toISOString(), updatedAt: note.updatedAt.toISOString() })),
    })
  }),
)

router.post(
  '/:slug/students/:studentId/notes',
  requireAuth,
  validateBody(noteSchema),
  asyncHandler(async (req, res) => {
    const access = await requireCenterAccess(res, req.params.slug, req.user!.id, STAFF_ROLES)
    if (!access) return
    const allowed = await studentScope(access)
    if (!allowed.includes(req.params.studentId)) return res.status(404).json({ message: 'Student not found in your accessible groups.' })
    const note = await prisma.$transaction(async (tx) => {
      const created = await tx.learningCenterTeacherNote.create({
        data: { centerId: access.centerId, studentId: req.params.studentId, authorId: req.user!.id, note: req.body.note },
        include: { author: { select: { id: true, fullName: true, avatarUrl: true } } },
      })
      await tx.notification.create({
        data: {
          userId: req.params.studentId,
          type: NotificationType.SYSTEM,
          title: `New teacher note: ${access.center.name}`,
          message: created.note,
          metadata: {
            kind: 'TEACHER_NOTE', noteId: created.id, centerSlug: access.center.slug,
            centerName: access.center.name, authorName: created.author.fullName,
          },
        },
      })
      return created
    })
    return res.status(201).json({ note })
  }),
)

router.post(
  '/:slug/students/:studentId/ai-analysis',
  requireAuth,
  asyncHandler(async (req, res) => {
    const access = await requireCenterAccess(res, req.params.slug, req.user!.id, STAFF_ROLES)
    if (!access) return
    const allowed = await studentScope(access)
    if (!allowed.includes(req.params.studentId)) return res.status(404).json({ message: 'Student not found in your accessible groups.' })
    const [students, resultMap, assignmentStats] = await Promise.all([
      loadStudentIdentities(access.centerId, [req.params.studentId]),
      loadResults([req.params.studentId]),
      loadAssignmentStats(access.centerId, [req.params.studentId]),
    ])
    const student = students[0]
    if (!student) return res.status(404).json({ message: 'Student not found.' })
    const results = resultMap.get(student.id) ?? []
    const summary = summarizeStudent({ ...student, avatarUrl: student.avatarUrl ?? student.googleAvatarUrl } as CenterStudentIdentity, results, assignmentStats.get(student.id))
    const fallback = buildDataDrivenInsight(summary, results)
    try {
      const generated = await generateAiText({
        userId: req.user!.id,
        purpose: 'center_performance_analysis',
        systemPrompt: 'You are Ivygoo Learning Center intelligence. Return strict JSON with headline, summary, priorities (2-4 short strings), and tone (positive, neutral, warning). Base every claim only on supplied metrics. Never diagnose personality or invent topics. IELTS and SAT are different scales. Profile values and combined section estimates are not full mock results. Unverified or pending submissions have no measured score.',
        userMessage: JSON.stringify({ student: { ...summary, id: undefined, fullName: 'Student' }, recentResults: results.filter(isScored).slice(-12).map(({ breakdown: _breakdown, ...result }) => result) }),
        maxOutputTokens: 520,
      })
      const parsed = z.object({
        headline: z.string().trim().min(1).max(200),
        summary: z.string().trim().min(1).max(2000),
        priorities: z.array(z.string().trim().min(1).max(500)).min(2).max(4),
        tone: z.enum(['positive', 'neutral', 'warning']),
      }).parse(JSON.parse(generated.text))
      return res.json({ insight: parsed, engine: generated.provider, model: generated.model, fallbackUsed: generated.fallbackUsed })
    } catch {
      return res.json({ insight: fallback, engine: 'data-analysis', model: null, fallbackUsed: true })
    }
  }),
)

router.get(
  '/:slug/groups',
  requireAuth,
  asyncHandler(async (req, res) => {
    const access = await requireCenterAccess(res, req.params.slug, req.user!.id)
    if (!access) return
    const where: Prisma.LearningCenterGroupWhereInput = {
      centerId: access.centerId,
      archivedAt: null,
      ...(access.role === LearningCenterRole.TEACHER ? { teacherId: access.userId } : {}),
      ...(access.role === LearningCenterRole.STUDENT ? { members: { some: { memberId: access.id } } } : {}),
    }
    if (req.query.compact === '1') {
      const groups = await prisma.learningCenterGroup.findMany({ where, orderBy: { name: 'asc' }, select: { id: true, name: true, examTrack: true } })
      return res.json({ groups })
    }
    const groups = await prisma.learningCenterGroup.findMany({
      where,
      orderBy: { name: 'asc' },
      include: {
        teacher: { select: { id: true, fullName: true, avatarUrl: true } },
        members: {
          include: { member: { include: { user: { select: { id: true, fullName: true, avatarUrl: true } } } } },
        },
        _count: { select: { assignments: { where: { archivedAt: null } } } },
      },
    })
    const allIds = [...new Set(groups.flatMap((group) => group.members.map((entry) => entry.member.userId)))]
    const [students, resultMap, assignmentStats] = await Promise.all([
      loadStudentIdentities(access.centerId, allIds),
      loadResults(allIds),
      loadAssignmentStats(access.centerId, allIds),
    ])
    const summaryMap = new Map(students.map((student) => [student.id, summarizeStudent({ ...student, avatarUrl: student.avatarUrl ?? student.googleAvatarUrl } as CenterStudentIdentity, resultMap.get(student.id) ?? [], assignmentStats.get(student.id))]))
    return res.json({
      groups: groups.map((group) => {
        const memberSummaries = group.members.map((entry) => summaryMap.get(entry.member.userId)).filter((entry): entry is StudentProgressSummary => Boolean(entry))
        return {
          id: group.id,
          name: group.name,
          examTrack: group.examTrack,
          targetScore: group.targetScore,
          schedule: group.schedule,
          teacher: group.teacher,
          students: access.role === LearningCenterRole.STUDENT ? memberSummaries.filter((student) => student.id === access.userId) : memberSummaries,
          studentCount: memberSummaries.length,
          assignmentCount: group._count.assignments,
          averageSat: centerAverage(memberSummaries, 'SAT'),
          averageIelts: centerAverage(memberSummaries, 'IELTS'),
          averageScore: round(average(memberSummaries.filter(student => student.scoredAttempts > 0).map((student) => student.averageScore))),
          improving: memberSummaries.filter((student) => student.improvement > 0).length,
          needsAttention: memberSummaries.filter((student) => student.status === 'NEEDS_ATTENTION').length,
        }
      }),
    })
  }),
)

router.post(
  '/:slug/groups',
  requireAuth,
  validateBody(createGroupSchema),
  asyncHandler(async (req, res) => {
    const access = await requireCenterAccess(res, req.params.slug, req.user!.id, MANAGER_ROLES)
    if (!access) return
    const payload = req.body as z.infer<typeof createGroupSchema>
    await requireTeacherPlan(req.user!.id)
    if (payload.teacherId) {
      const teacher = await prisma.learningCenterMember.findFirst({
        where: { centerId: access.centerId, userId: payload.teacherId, role: { in: STAFF_ROLES }, status: LearningCenterMemberStatus.ACTIVE },
      })
      if (!teacher) return res.status(400).json({ message: 'Selected teacher is not an active team member.' })
    }
    const group = await prisma.learningCenterGroup.create({
      data: {
        centerId: access.centerId,
        name: payload.name,
        examTrack: payload.examTrack,
        teacherId: payload.teacherId || null,
        targetScore: payload.targetScore || null,
        schedule: payload.schedule || null,
      },
      include: { teacher: { select: { id: true, fullName: true, avatarUrl: true } } },
    })
    return res.status(201).json({ group })
  }),
)

router.get(
  '/:slug/team',
  requireAuth,
  asyncHandler(async (req, res) => {
    const access = await requireCenterAccess(res, req.params.slug, req.user!.id)
    if (!access) return
    const members = await prisma.learningCenterMember.findMany({
      where: { centerId: access.centerId, status: LearningCenterMemberStatus.ACTIVE },
      orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
      include: {
        user: { select: { id: true, fullName: true, nickname: true, email: true, avatarUrl: true } },
      },
    })
    const groupCounts = await prisma.learningCenterGroup.groupBy({
      by: ['teacherId'],
      where: { centerId: access.centerId, archivedAt: null, teacherId: { not: null } },
      _count: true,
    })
    const counts = new Map(groupCounts.map((entry) => [entry.teacherId, entry._count]))
    const canSeeEmails = MANAGER_ROLES.includes(access.role)
    return res.json({ team: members.map((member) => ({
      ...member,
      user: { ...member.user, email: canSeeEmails ? member.user.email : null },
      groupCount: counts.get(member.userId) ?? 0,
    })) })
  }),
)

router.post(
  '/:slug/invitations',
  requireAuth,
  validateBody(invitationSchema),
  asyncHandler(async (req, res) => {
    const access = await requireCenterAccess(res, req.params.slug, req.user!.id, [LearningCenterRole.OWNER])
    if (!access) return
    const payload = req.body as z.infer<typeof invitationSchema>
    if (!payload.email && !payload.nickname && payload.role !== LearningCenterRole.STUDENT) {
      return res.status(400).json({ message: 'Only student invitations can use a shareable link.' })
    }
    if (payload.role === LearningCenterRole.ADMIN) {
      if (!payload.email && !payload.nickname) return res.status(400).json({ message: 'Choose a registered user by email or nickname for an administrator.' })
      const [admins, pending] = await Promise.all([
        prisma.learningCenterMember.count({ where: { centerId: access.centerId, role: LearningCenterRole.ADMIN, status: LearningCenterMemberStatus.ACTIVE } }),
        prisma.learningCenterInvitation.count({ where: { centerId: access.centerId, role: LearningCenterRole.ADMIN, acceptedAt: null, expiresAt: { gt: new Date() } } }),
      ])
      if (admins + pending >= 2) return res.status(409).json({ message: 'A class can have only two administrators besides its owner.' })
    }
    if (payload.groupId) {
      const group = await prisma.learningCenterGroup.findFirst({ where: { id: payload.groupId, centerId: access.centerId, archivedAt: null } })
      if (!group) return res.status(400).json({ message: 'Selected group does not belong to this workspace.' })
    }
    const existingUser = payload.email
      ? await prisma.user.findUnique({ where: { email: payload.email.toLowerCase() }, select: { id: true } })
      : payload.nickname ? await prisma.user.findFirst({ where: { nickname: { equals: payload.nickname.replace(/^@/, ''), mode: 'insensitive' } }, select: { id: true } }) : null
    if (payload.nickname && !existingUser) return res.status(404).json({ message: 'No user has this nickname.' })
    if (payload.role === LearningCenterRole.ADMIN && !existingUser) return res.status(404).json({ message: 'Administrator must already have a Ivygoo account.' })
    if (existingUser) {
      await requireClassPlan(existingUser.id)
      if (payload.role === LearningCenterRole.TEACHER || payload.role === LearningCenterRole.ADMIN) await requireTeacherPlan(existingUser.id)
      const existingMember = await prisma.learningCenterMember.findUnique({ where: { centerId_userId: { centerId: access.centerId, userId: existingUser.id } } })
      if (existingMember?.role === LearningCenterRole.OWNER) return res.status(409).json({ message: 'The class owner cannot be reassigned.' })
      if (payload.role === LearningCenterRole.STUDENT && existingMember && STAFF_ROLES.includes(existingMember.role)) {
        return res.status(409).json({ message: 'This person is already a staff member. Change their role from Members first.' })
      }
      const member = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(776392)`
        if (payload.role === LearningCenterRole.ADMIN && existingMember?.role !== LearningCenterRole.ADMIN) {
          const count = await tx.learningCenterMember.count({ where: { centerId: access.centerId, role: LearningCenterRole.ADMIN, status: LearningCenterMemberStatus.ACTIVE } })
          if (count >= 2) return null
        }
        const updated = await tx.learningCenterMember.upsert({
          where: { centerId_userId: { centerId: access.centerId, userId: existingUser.id } },
          update: { role: payload.role, status: LearningCenterMemberStatus.ACTIVE, title: payload.title || null },
          create: { centerId: access.centerId, userId: existingUser.id, role: payload.role, title: payload.title || null },
        })
        await cleanMemberGroups(tx, access.centerId, updated, payload.role)
        if (payload.groupId && payload.role === LearningCenterRole.STUDENT) {
          await tx.learningCenterGroupMember.upsert({
            where: { groupId_memberId: { groupId: payload.groupId, memberId: updated.id } },
            update: {},
            create: { groupId: payload.groupId, memberId: updated.id },
          })
        }
        return updated
      })
      if (!member) return res.status(409).json({ message: 'A class can have only two administrators besides its owner.' })
      return res.status(201).json({ status: 'MEMBER_ADDED', memberId: member.id })
    }
    const invitation = await prisma.learningCenterInvitation.create({
      data: {
        centerId: access.centerId,
        groupId: payload.groupId || null,
        invitedById: req.user!.id,
        email: payload.email?.toLowerCase() || null,
        code: inviteCode(),
        role: payload.role,
        expiresAt: new Date(Date.now() + 7 * 86_400_000),
      },
    })
    return res.status(201).json({
      status: 'INVITATION_CREATED',
      invitation: {
        code: invitation.code,
        expiresAt: invitation.expiresAt.toISOString(),
        joinPath: `/learning-center/join/${invitation.code}`,
      },
    })
  }),
)

router.patch(
  '/:slug/members/:memberId/role',
  requireAuth,
  validateBody(z.object({ role: z.enum(['ADMIN', 'TEACHER', 'STUDENT']) })),
  asyncHandler(async (req, res) => {
    const access = await requireCenterAccess(res, req.params.slug, req.user!.id, [LearningCenterRole.OWNER])
    if (!access) return
    const member = await prisma.learningCenterMember.findFirst({ where: { id: req.params.memberId, centerId: access.centerId, status: LearningCenterMemberStatus.ACTIVE } })
    if (!member || member.role === LearningCenterRole.OWNER) return res.status(404).json({ message: 'Member not found.' })
    const role = req.body.role as LearningCenterRole
    if (role === LearningCenterRole.ADMIN && member.role !== LearningCenterRole.ADMIN) {
      const admins = await prisma.learningCenterMember.count({ where: { centerId: access.centerId, role: LearningCenterRole.ADMIN, status: LearningCenterMemberStatus.ACTIVE } })
      if (admins >= 2) return res.status(409).json({ message: 'A class can have only two administrators besides its owner.' })
    }
    const updated = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(776392)`
      if (role === LearningCenterRole.ADMIN && member.role !== LearningCenterRole.ADMIN) {
        const admins = await tx.learningCenterMember.count({ where: { centerId: access.centerId, role: LearningCenterRole.ADMIN, status: LearningCenterMemberStatus.ACTIVE } })
        if (admins >= 2) return null
      }
      const updatedMember = await tx.learningCenterMember.update({ where: { id: member.id }, data: { role } })
      await cleanMemberGroups(tx, access.centerId, updatedMember, role)
      return updatedMember
    })
    if (!updated) return res.status(409).json({ message: 'A class can have only two administrators besides its owner.' })
    return res.json({ member: updated })
  }),
)

router.get(
  '/:slug/assignments',
  requireAuth,
  asyncHandler(async (req, res) => {
    const access = await requireCenterAccess(res, req.params.slug, req.user!.id)
    if (!access) return
    const allowedStudents = await studentScope(access)
    const assignments = await prisma.learningCenterAssignment.findMany({
      where: {
        centerId: access.centerId,
        archivedAt: null,
        ...(access.role === LearningCenterRole.STUDENT
          ? { submissions: { some: { studentId: access.userId } } }
          : access.role === LearningCenterRole.TEACHER
            ? { OR: [{ createdById: access.userId }, { group: { teacherId: access.userId } }] }
            : {}),
      },
      orderBy: { dueAt: 'asc' },
      include: {
        group: { select: { id: true, name: true } },
        createdBy: { select: { id: true, fullName: true } },
        submissions: {
          where: { studentId: { in: allowedStudents } },
          include: { student: { select: { id: true, fullName: true, avatarUrl: true } } },
        },
      },
    })
    return res.json({
      assignments: assignments.map((assignment) => {
        const pipeline = { assigned: 0, inProgress: 0, completed: 0, overdue: 0 }
        for (const submission of assignment.submissions) {
          const status = assignmentStatus({ ...submission, assignment })
          if (status === 'COMPLETED') pipeline.completed += 1
          else if (status === 'IN_PROGRESS') pipeline.inProgress += 1
          else if (status === 'OVERDUE') pipeline.overdue += 1
          else pipeline.assigned += 1
        }
        return {
          id: assignment.id,
          title: assignment.title,
          description: assignment.description,
          kind: assignment.kind,
          examTrack: assignment.examTrack,
          routePath: assignment.routePath,
          targetScore: assignment.targetScore,
          dueAt: assignment.dueAt.toISOString(),
          publishedAt: assignment.publishedAt.toISOString(),
          group: assignment.group,
          studentId: assignment.studentId,
          createdBy: assignment.createdBy,
          submissions: assignment.submissions.map((submission) => ({ ...submission, status: assignmentStatus({ ...submission, assignment }) })),
          pipeline,
        }
      }),
    })
  }),
)

router.post(
  '/:slug/assignments',
  requireAuth,
  validateBody(assignmentSchema),
  asyncHandler(async (req, res) => {
    const access = await requireCenterAccess(res, req.params.slug, req.user!.id, STAFF_ROLES)
    if (!access) return
    const payload = req.body as z.infer<typeof assignmentSchema>
    if (new Date(payload.dueAt).getTime() <= Date.now()) return res.status(400).json({ message: 'Choose a deadline in the future.' })
    const allowedStudents = await studentScope(access)
    let studentIds: string[] = []
    if (payload.groupId) {
      const group = await prisma.learningCenterGroup.findFirst({
        where: {
          id: payload.groupId,
          centerId: access.centerId,
          archivedAt: null,
          ...(access.role === LearningCenterRole.TEACHER ? { teacherId: access.userId } : {}),
        },
        include: { members: { include: { member: { select: { userId: true } } } } },
      })
      if (!group) return res.status(400).json({ message: 'Group is outside your teaching scope.' })
      studentIds = group.members.map((entry) => entry.member.userId).filter((id) => allowedStudents.includes(id))
    } else if (payload.studentId && allowedStudents.includes(payload.studentId)) {
      studentIds = [payload.studentId]
    } else if (!payload.studentId) {
      studentIds = allowedStudents
    } else {
      return res.status(400).json({ message: 'Student is outside your teaching scope.' })
    }
    studentIds = [...new Set(studentIds)]
    if (!studentIds.length) return res.status(400).json({ message: 'The selected audience has no active students.' })
    const assignment = await prisma.$transaction(async (tx) => {
      const created = await tx.learningCenterAssignment.create({
        data: {
          centerId: access.centerId,
          groupId: payload.groupId || null,
          studentId: payload.studentId || null,
          createdById: req.user!.id,
          title: payload.title,
          description: payload.description || null,
          kind: payload.kind,
          examTrack: payload.examTrack,
          routePath: payload.routePath,
          targetScore: payload.targetScore || null,
          dueAt: new Date(payload.dueAt),
          submissions: { create: studentIds.map((studentId) => ({ studentId })) },
        },
        include: { group: { select: { id: true, name: true } }, submissions: true },
      })
      await tx.notification.createMany({
        data: studentIds.map((userId) => ({
          userId,
          type: NotificationType.SYSTEM,
          title: `New class assignment: ${payload.title}`,
          message: `${access.center.name} assigned you new ${payload.examTrack} work. Due ${new Date(payload.dueAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}.`,
          metadata: {
            kind: 'CLASS_ASSIGNMENT', assignmentId: created.id, centerSlug: access.center.slug,
            centerName: access.center.name, examTrack: payload.examTrack, dueAt: payload.dueAt,
          },
        })),
      })
      return created
    })
    return res.status(201).json({ assignment })
  }),
)

router.patch(
  '/:slug/submissions/:submissionId',
  requireAuth,
  validateBody(submissionSchema),
  asyncHandler(async (req, res) => {
    const access = await requireCenterAccess(res, req.params.slug, req.user!.id)
    if (!access) return
    const existing = await prisma.learningCenterAssignmentSubmission.findFirst({
      where: { id: req.params.submissionId, assignment: { centerId: access.centerId, archivedAt: null } },
    })
    if (!existing) return res.status(404).json({ message: 'Assignment submission not found.' })
    if (access.role === LearningCenterRole.STUDENT && existing.studentId !== access.userId) {
      return res.status(403).json({ message: 'You can update only your own assignment.' })
    }
    if (access.role === LearningCenterRole.TEACHER) {
      const allowed = await studentScope(access)
      if (!allowed.includes(existing.studentId)) return res.status(403).json({ message: 'Student is outside your teaching scope.' })
    }
    const payload = req.body as z.infer<typeof submissionSchema>
    const now = new Date()
    const updated = await prisma.learningCenterAssignmentSubmission.update({
      where: { id: existing.id },
      data: {
        status: payload.status,
        progress: payload.status === LearningSubmissionStatus.COMPLETED ? 100 : payload.progress,
        startedAt: existing.startedAt ?? (payload.status !== LearningSubmissionStatus.ASSIGNED ? now : undefined),
        submittedAt: payload.status === LearningSubmissionStatus.COMPLETED ? now : null,
      },
    })
    return res.json({ submission: updated })
  }),
)

router.get(
  '/:slug/leaderboard',
  requireAuth,
  validateQuery(z.object({
    exam: z.enum(['SAT', 'IELTS']).default('SAT'),
    metric: z.enum(['SCORE', 'IMPROVEMENT']).default('SCORE'),
    days: z.coerce.number().int().min(0).max(365).default(0),
    groupId: z.string().trim().max(191).optional(),
  })),
  asyncHandler(async (req, res) => {
    const access = await requireCenterAccess(res, req.params.slug, req.user!.id)
    if (!access) return
    const exam = String(req.query.exam ?? 'SAT') as 'SAT' | 'IELTS'
    const metric = String(req.query.metric ?? 'SCORE') as 'SCORE' | 'IMPROVEMENT'
    const days = Number(req.query.days ?? 0)
    const groupId = typeof req.query.groupId === 'string' ? req.query.groupId : undefined
    const { summaries, results } = await loadStudentSummaries(access, days, groupId)
    const rows = summaries
      .map((student) => ({
        id: student.id,
        fullName: student.fullName,
        nickname: student.nickname,
        avatarUrl: student.avatarUrl,
        score: exam === 'SAT' ? student.currentSatSource === 'PROFILE' ? null : student.currentSat : student.currentIeltsSource === 'PROFILE' ? null : student.currentIelts,
        highest: exam === 'SAT' ? student.highestSat : student.highestIelts,
        improvement: (() => {
          const points = (results.get(student.id) ?? []).filter((result) => result.examType === exam && isScored(result))
          return progressGrowth(points)
        })(),
        attempts: (results.get(student.id) ?? []).filter((result) => result.examType === exam && isScored(result)).length,
        currentStreak: student.currentStreak,
      }))
      .filter((row) => row.score !== null && row.attempts > 0)
      .sort((a, b) => metric === 'IMPROVEMENT' ? b.improvement - a.improvement || (b.highest ?? 0) - (a.highest ?? 0) : (b.highest ?? 0) - (a.highest ?? 0) || b.attempts - a.attempts)
      .map((row, index) => ({ rank: index + 1, ...row }))
    return res.json({ exam, metric, rows })
  }),
)

export default router
