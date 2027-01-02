import { telegramLogin, validTelegramLogin } from '../utils/telegramLogin.js'
import { resolveLevelFromXp } from '../config/levelConfig.js'
import crypto from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { OAuth2Client } from 'google-auth-library'
import { prisma } from '../lib/prisma.js'
import { permanentlyDeleteAccount } from '../services/accountDeletion.service.js'
import { authRateLimit } from '../middleware/rateLimit.js'
import { validateBody } from '../middleware/validate.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { hashPassword, verifyPassword } from '../utils/password.js'
import {
  generateTokenId,
  getTokenExpiryDate,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/jwt.js'
import { env } from '../config/env.js'
import { requireAuth } from '../middleware/auth.js'
import { accountOverview } from '../services/billing.service.js'
import { sendAuthCode, type AuthCodePurpose } from '../services/authEmail.service.js'
import { AuthSessionError, assertDeviceAvailable, createAuthSession, requestDevice, sessionDeviceKey, DEVICE_USAGE_WINDOW_MS, type DeviceSignals } from '../services/authActivity.service.js'
import activityRoutes from './authActivity.routes.js'
import { verifyInitData } from '../services/wheel.service.js'
import { syncBotAccount } from '../services/botClassroom.service.js'

const router = Router()

const registerSchema = z.object({
  email: z.string().email().refine((value) => value.toLowerCase().endsWith('@gmail.com'), {
    message: 'Use your Gmail address.',
  }),
  password: z.string().min(8).max(72),
  verificationCode: z.string().regex(/^\d{6}$/),
})

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(72),
})

const refreshSchema = z.object({
  requestId: z.string().uuid().optional(),
  refreshToken: z.string().min(1),
})

const logoutSchema = z.object({
  refreshToken: z.string().min(1),
})

const deleteAccountSchema = z.object({
  email: z.string().email(),
  confirmation: z.literal('DELETE'),
})

const verificationRequestSchema = z.object({
  email: z.string().email().refine((value) => value.toLowerCase().endsWith('@gmail.com'), {
    message: 'Use your Gmail address.',
  }),
  purpose: z.enum(['REGISTER', 'RESET_PASSWORD', 'SIGN_IN']),
})

const emailLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email().endsWith('@gmail.com'),
  verificationCode: z.string().regex(/^\d{6}$/),
})

const passwordResetSchema = z.object({
  email: z.string().email(),
  verificationCode: z.string().regex(/^\d{6}$/),
  newPassword: z.string().min(8).max(72),
})

const googleAuthSchema = z.object({
  idToken: z.string().min(1),
  // When false (sign-in page) we refuse to create a brand-new account — the
  // user must register first. Defaults to true so the register page still
  // creates an account on first Google sign-up.
  allowCreate: z.boolean().optional().default(true),
})

const resolvedGoogleClientId = (env.GOOGLE_CLIENT_ID || env.VITE_GOOGLE_CLIENT_ID || '').trim()
const googleOAuthClient = new OAuth2Client()
const AUTH_CODE_TTL_MS = 10 * 60 * 1000
const AUTH_CODE_MAX_ATTEMPTS = 5

function normalizeEmail(value: string) {
  return value.trim().toLowerCase()
}

function codeHash(email: string, purpose: AuthCodePurpose, code: string) {
  return crypto
    .createHmac('sha256', env.ACCESS_TOKEN_SECRET)
    .update(`${normalizeEmail(email)}:${purpose}:${code}`)
    .digest('hex')
}

async function validateVerificationCode(email: string, purpose: AuthCodePurpose, code: string) {
  const verification = await prisma.authVerificationCode.findFirst({
    where: {
      email: normalizeEmail(email),
      purpose,
      consumedAt: null,
    },
    orderBy: { createdAt: 'desc' },
  })

  if (!verification) return { ok: false as const, code: 'CODE_NOT_FOUND' }
  if (verification.expiresAt <= new Date()) return { ok: false as const, code: 'CODE_EXPIRED' }
  if (verification.attempts >= AUTH_CODE_MAX_ATTEMPTS) return { ok: false as const, code: 'CODE_LOCKED' }

  const suppliedHash = codeHash(email, purpose, code)
  const valid = crypto.timingSafeEqual(Buffer.from(suppliedHash), Buffer.from(verification.codeHash))

  if (!valid) {
    await prisma.authVerificationCode.updateMany({
      where: { id: verification.id, consumedAt: null, attempts: { lt: AUTH_CODE_MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    })
    return { ok: false as const, code: 'CODE_INVALID' }
  }

  // Claim the code atomically: concurrent submissions must not reuse it.
  const claimed = await prisma.authVerificationCode.updateMany({
    where: {
      id: verification.id,
      consumedAt: null,
      attempts: { lt: AUTH_CODE_MAX_ATTEMPTS },
      expiresAt: { gt: new Date() },
    },
    data: { consumedAt: new Date() },
  })
  if (claimed.count !== 1) return { ok: false as const, code: 'CODE_INVALID' }
  return { ok: true as const }
}

async function sanitizeUser(user: {
  id: string
  email: string
  fullName: string
  role: 'USER' | 'ADMIN'
  xp: number
  level: number
  currentStreak: number
  nickname?: string | null
  avatarUrl?: string | null
  profile?: { onboardingCompletedAt: Date | null } | null
}) {
  await syncBotAccount(user.id)
  const wallet = await accountOverview(user.id)
  const premium = wallet.access.active && wallet.access.kind !== 'TRIAL'
  return {
    access: wallet.access,
    canCreateClass: wallet.canCreateClass,
    canJoinClass: wallet.canJoinClass,
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    premium,
    premiumExpiresAt: premium ? wallet.access.expiresAt : null,
    xp: user.xp,
    level: resolveLevelFromXp(user.xp),
    currentStreak: user.currentStreak,
    nickname: user.nickname ?? null,
    avatarUrl: user.avatarUrl ?? null,
    onboardingCompleted: Boolean(user.profile?.onboardingCompletedAt),
  }
}

function deriveFullNameFromEmail(email: string) {
  const localPart = email.split('@')[0] || 'Ivygoo Learner'
  const cleaned = localPart
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!cleaned) return 'Ivygoo Learner'

  return cleaned
    .split(' ')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
    .slice(0, 80)
}

// A reload can interrupt delivery after the rotation transaction commits.
// Recreate only that response, using the original issue time and a client
// nonce. The DB must still contain its exact, active successor hash.
const REFRESH_RETRY_MS = 5 * 60_000

function replacementToken(userId: string, previousId: string, requestId: string, issuedAt: Date) {
  return signRefreshToken({
    sub: userId,
    tokenId: hashToken(previousId + ':' + requestId),
    iat: Math.floor(issuedAt.getTime() / 1000),
  })
}

async function issueAuthTokens(args: {
  userId: string
  role: 'USER' | 'ADMIN'
  ipAddress?: string
  userAgent?: string
  deviceId: string
  signals?: DeviceSignals
  idle?: boolean
  method: string
  sessionId?: string | null
  previousTokenId?: string
  requestId?: string
}) {
  const expiresAt = getTokenExpiryDate(env.REFRESH_TOKEN_EXPIRES_IN)
  return prisma.$transaction(async (tx) => {
    let refreshToken: string | undefined
    if (args.sessionId) {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${args.userId} FOR UPDATE`
      const current = await tx.authSession.findUnique({ where: { id: args.sessionId } })
      if (!current || current.userId !== args.userId || current.endedAt || current.expiresAt <= new Date()) {
        throw new AuthSessionError(401, 'SESSION_EXPIRED', 'This session has ended. Please sign in again.')
      }
      if (!args.deviceId.startsWith('unknown-') && current.deviceId !== args.deviceId) {
        throw new AuthSessionError(401, 'SESSION_DEVICE_MISMATCH', 'Please sign in on this device.')
      }
      await assertDeviceAvailable(args.userId, sessionDeviceKey(current), tx)
      if (args.previousTokenId && args.requestId && current.deviceId === args.deviceId && !args.deviceId.startsWith('unknown-')) {
        const previous = await tx.refreshToken.findUnique({ where: { id: args.previousTokenId } })
        if (previous?.revokedAt) {
          const age = Date.now() - previous.revokedAt.getTime()
          if (age >= 0 && age <= REFRESH_RETRY_MS && previous.sessionId === current.id &&
              previous.userId === args.userId && previous.expiresAt > new Date()) {
            const retry = replacementToken(args.userId, previous.id, args.requestId, previous.revokedAt)
            const successor = await tx.refreshToken.findUnique({ where: { tokenHash: hashToken(retry) } })
            if (successor && !successor.revokedAt && successor.userId === args.userId &&
                successor.sessionId === current.id && successor.expiresAt > new Date()) {
              return {
                accessToken: signAccessToken({ sub: args.userId, role: args.role, sid: current.id }),
                refreshToken: retry,
              }
            }
          }
          throw new AuthSessionError(401, 'SESSION_EXPIRED', 'Refresh token expired or revoked.')
        }
      }
    }
    const session = args.sessionId
      ? await tx.authSession.update({ where: { id: args.sessionId }, data: { expiresAt, lastSeenAt: new Date(), ...(args.idle ? {} : { usageUntil: new Date(Date.now() + DEVICE_USAGE_WINDOW_MS) }) } })
      : await createAuthSession({ ...args, expiresAt }, tx)
    if (args.previousTokenId) {
      // Admission and rotation commit together, so rejection keeps the old token.
      const rotatedAt = new Date()
      const claimed = await tx.refreshToken.updateMany({ where: { id: args.previousTokenId, revokedAt: null, expiresAt: { gt: rotatedAt } }, data: { revokedAt: rotatedAt } })
      if (claimed.count !== 1) throw new AuthSessionError(401, 'SESSION_EXPIRED', 'Refresh token expired or revoked.')
      if (args.requestId && args.sessionId) {
        refreshToken = replacementToken(args.userId, args.previousTokenId, args.requestId, rotatedAt)
      }
    }
    const accessToken = signAccessToken({ sub: args.userId, role: args.role, sid: session.id })
    refreshToken ??= signRefreshToken({ sub: args.userId, tokenId: generateTokenId() })
    await tx.refreshToken.create({ data: {
      userId: args.userId, tokenHash: hashToken(refreshToken), expiresAt,
      ipAddress: args.ipAddress, userAgent: args.userAgent, sessionId: session.id,
    } })
    return { accessToken, refreshToken }
  })
}

async function verifyGoogleIdentityToken(idToken: string) {
  if (!resolvedGoogleClientId) {
    throw new Error('Google authentication is not configured on the server.')
  }

  const ticket = await googleOAuthClient.verifyIdToken({
    idToken,
    audience: resolvedGoogleClientId,
  })

  const payload = ticket.getPayload()
  if (!payload?.email || !payload.email_verified) {
    throw new Error('Google account email is not verified.')
  }

  const normalizedEmail = payload.email.toLowerCase().trim()
  const normalizedName = payload.name?.trim() || normalizedEmail.split('@')[0]
  const googleAvatarUrl = payload.picture && /^https:\/\//i.test(payload.picture) && payload.picture.length <= 2048
    ? payload.picture
    : null

  return {
    email: normalizedEmail,
    fullName: normalizedName,
    googleAvatarUrl,
  }
}

router.post(
  '/verification/request',
  authRateLimit,
  validateBody(verificationRequestSchema),
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body.email)
    const purpose = req.body.purpose as AuthCodePurpose
    if (!env.RESEND_API_KEY.trim()) {
      return res.status(503).json({
        message: 'Email delivery is not configured. Please contact support or continue with Google.',
        code: 'EMAIL_NOT_CONFIGURED',
      })
    }
    const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } })

    if (purpose === 'REGISTER' && existingUser) {
      return res.status(409).json({
        message: 'This Gmail is already registered. Sign in to continue with the same account.',
        code: 'ACCOUNT_EXISTS',
      })
    }

    // Password recovery never exposes whether an address exists. This prevents
    // account enumeration while keeping the UI response consistent.
    if (purpose === 'RESET_PASSWORD' && !existingUser) {
      return res.json({
        delivered: true,
        expiresInSec: AUTH_CODE_TTL_MS / 1000,
        message: 'If this Gmail is registered, a verification code has been sent.',
      })
    }

    const recentCode = await prisma.authVerificationCode.findFirst({
      where: { email, createdAt: { gt: new Date(Date.now() - 60_000) } },
      orderBy: { createdAt: 'desc' },
    })
    if (recentCode) {
      res.setHeader('Retry-After', '60')
      return res.status(429).json({ message: 'Please wait one minute before requesting another code.', code: 'CODE_COOLDOWN' })
    }

    const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0')
    await prisma.authVerificationCode.deleteMany({
      where: { email, purpose, consumedAt: null },
    })
    const verification = await prisma.authVerificationCode.create({
      data: {
        email,
        purpose,
        codeHash: codeHash(email, purpose, code),
        expiresAt: new Date(Date.now() + AUTH_CODE_TTL_MS),
      },
    })

    try {
      await sendAuthCode(email, code, purpose)
      return res.status(202).json({
        delivered: true,
        expiresInSec: AUTH_CODE_TTL_MS / 1000,
        message: 'Verification code sent. Check your Gmail inbox and spam folder.',
      })
    } catch {
      await prisma.authVerificationCode.delete({ where: { id: verification.id } }).catch(() => undefined)
      return res.status(503).json({
        message: 'We could not send the verification email. Please try again shortly.',
        code: 'EMAIL_DELIVERY_FAILED',
      })
    }
  }),
)

router.post(
  '/register',
  authRateLimit,
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { email, password, verificationCode } = req.body
    const normalizedEmail = normalizeEmail(email)
    const fullName = deriveFullNameFromEmail(normalizedEmail)

    const exists = await prisma.user.findUnique({ where: { email: normalizedEmail } })
    if (exists) {
      return res.status(409).json({
        message: 'This Gmail is already registered. Sign in to continue with the same account.',
        code: 'ACCOUNT_EXISTS',
      })
    }

    const verification = await validateVerificationCode(normalizedEmail, 'REGISTER', verificationCode)
    if (!verification.ok) {
      return res.status(400).json({
        message: verification.code === 'CODE_EXPIRED'
          ? 'Verification code expired. Request a new code.'
          : 'The verification code is incorrect or no longer valid.',
        code: verification.code,
      })
    }

    const passwordHash = await hashPassword(password)

    const user = await prisma.user.create({
      data: {
        fullName,
        email: normalizedEmail,
        passwordHash,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        xp: true,
        level: true,
        currentStreak: true,
        nickname: true,
        avatarUrl: true,
        profile: { select: { onboardingCompletedAt: true } },
      },
    })

    const tokens = await issueAuthTokens({
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      ...requestDevice(req),
      method: 'REGISTER',
    })

    return res.status(201).json({
      user: await sanitizeUser(user),
      ...tokens,
    })
  }),
)

router.post(
  '/login',
  authRateLimit,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body
    const normalizedEmail = normalizeEmail(email)

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        xp: true,
        level: true,
        currentStreak: true,
        nickname: true,
        avatarUrl: true,
        profile: { select: { onboardingCompletedAt: true } },
        passwordHash: true,
      },
    })

    if (!user) {
      return res.status(404).json({
        message: 'No account found for this email. Create an account to get started.',
        code: 'ACCOUNT_NOT_FOUND',
      })
    }

    const passwordValid = await verifyPassword(password, user.passwordHash)
    if (!passwordValid) {
      return res.status(401).json({
        message: 'Incorrect password. Please try again.',
        code: 'INVALID_PASSWORD',
      })
    }

    const tokens = await issueAuthTokens({
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      ...requestDevice(req),
      method: 'PASSWORD',
    })

    return res.json({
      user: await sanitizeUser(user),
      ...tokens,
    })
  }),
)

router.post(
  '/email/register',
  authRateLimit,
  validateBody(emailLoginSchema),
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body.email)
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } })
    if (existing) {
      return res.status(409).json({
        message: 'This Gmail is already registered. Sign in to continue with the same account.',
        code: 'ACCOUNT_EXISTS',
      })
    }

    const verification = await validateVerificationCode(email, 'REGISTER', req.body.verificationCode)
    if (!verification.ok) {
      return res.status(400).json({
        message: verification.code === 'CODE_EXPIRED'
          ? 'Verification code expired. Request a new code.'
          : 'The verification code is incorrect or no longer valid.',
        code: verification.code,
      })
    }

    let user
    try {
      user = await prisma.user.create({
        data: {
          email,
          fullName: deriveFullNameFromEmail(email),
          passwordHash: await hashPassword(crypto.randomBytes(32).toString('hex')),
        },
        include: { profile: { select: { onboardingCompletedAt: true } } },
      })
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
        return res.status(409).json({ message: 'This Gmail is already registered. Sign in instead.', code: 'ACCOUNT_EXISTS' })
      }
      throw error
    }
    const tokens = await issueAuthTokens({
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      ...requestDevice(req),
      method: 'REGISTER',
    })
    return res.status(201).json({ user: await sanitizeUser(user), ...tokens })
  }),
)

router.post('/telegram/web', authRateLimit, validateBody(telegramLogin), asyncHandler(async (req, res) => {
  const fields = telegramLogin.parse(req.body)
  if (!validTelegramLogin(fields, env.TELEGRAM_BOT_TOKEN.trim())) {
    return res.status(401).json({ message: 'Please sign in with Telegram again.' })
  }
  const chatId = String(fields.id)
  const include = { profile: { select: { onboardingCompletedAt: true } } }
  const link = await prisma.telegramLink.findUnique({ where: { chatId }, include: { user: { include } } })
  // Keep a stable identity even if the bot notification link is later removed.
  const email = 'tg-' + chatId + '@telegram.invalid'
  const user = link?.user ?? await prisma.user.upsert({
    where: { email }, update: {}, include,
    create: { email, fullName: [fields.first_name, fields.last_name].filter(Boolean).join(' '),
      passwordHash: await hashPassword(crypto.randomBytes(32).toString('hex')),
      telegramLink: { create: { chatId, username: fields.username } } }
  })
  const tokens = await issueAuthTokens({ userId: user.id, role: user.role, ipAddress: req.ip, userAgent: req.headers['user-agent'], ...requestDevice(req), method: 'TELEGRAM' })
  return res.json({ user: await sanitizeUser(user), ...tokens })
}))

router.post('/telegram', authRateLimit, validateBody(z.object({ initData: z.string().min(10).max(4096) })), asyncHandler(async (req, res) => {
  const identity = verifyInitData(req.body.initData, Date.now(), 5 * 60)
  const link = await prisma.telegramLink.findUnique({ where: { chatId: String(identity.id) }, select: { userId: true } })
  if (!link) return res.status(401).json({ code: 'TELEGRAM_NOT_LINKED', message: 'Sign in and connect your account to the Telegram bot first.' })
  const user = await prisma.user.findUnique({ where: { id: link.userId }, include: { profile: { select: { onboardingCompletedAt: true } } } })
  if (!user) return res.status(401).json({ code: 'ACCOUNT_DELETED', message: 'This account no longer exists.' })
  const tokens = await issueAuthTokens({ userId: user.id, role: user.role, ipAddress: req.ip, userAgent: req.headers['user-agent'], ...requestDevice(req), method: 'TELEGRAM' })
  return res.json({ user: await sanitizeUser(user), ...tokens })
}))

router.post(
  '/email/login',
  authRateLimit,
  validateBody(emailLoginSchema),
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body.email)
    const verification = await validateVerificationCode(email, 'SIGN_IN', req.body.verificationCode)
    if (!verification.ok) {
      return res.status(400).json({
        message: verification.code === 'CODE_EXPIRED'
          ? 'Verification code expired. Request a new code.'
          : 'The verification code is incorrect or no longer valid.',
        code: verification.code,
      })
    }

    // A verified Gmail opens the same account, preserving its ID and saved progress.
    // Only a consumed sign-in code can create a new account.
    const existing = await prisma.user.findUnique({ where: { email }, include: { profile: { select: { onboardingCompletedAt: true } } } })
    const user = existing ?? await prisma.user.upsert({
      where: { email }, update: {},
      create: { email, fullName: deriveFullNameFromEmail(email), passwordHash: await hashPassword(crypto.randomBytes(32).toString('hex')) },
      include: { profile: { select: { onboardingCompletedAt: true } } },
    })

    const tokens = await issueAuthTokens({
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      ...requestDevice(req),
      method: 'EMAIL_CODE',
    })
    return res.json({ user: await sanitizeUser(user), ...tokens, isNewUser: !existing })
  }),
)

router.post(
  '/password/reset',
  authRateLimit,
  validateBody(passwordResetSchema),
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body.email)
    const { verificationCode, newPassword } = req.body
    const verification = await validateVerificationCode(email, 'RESET_PASSWORD', verificationCode)

    if (!verification.ok) {
      return res.status(400).json({
        message: verification.code === 'CODE_EXPIRED'
          ? 'Verification code expired. Request a new code.'
          : 'The verification code is incorrect or no longer valid.',
        code: verification.code,
      })
    }

    const user = await prisma.user.findUnique({ where: { email }, select: { id: true } })
    if (!user) {
      return res.status(400).json({ message: 'The verification code is incorrect or no longer valid.', code: 'CODE_INVALID' })
    }

    const passwordHash = await hashPassword(newPassword)
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
      prisma.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      prisma.authSession.updateMany({ where: { userId: user.id, endedAt: null }, data: { endedAt: new Date() } }),
    ])

    return res.json({ message: 'Password updated. You can now sign in with your new password.' })
  }),
)

router.post(
  '/google',
  authRateLimit,
  validateBody(googleAuthSchema),
  asyncHandler(async (req, res) => {
    const { idToken, allowCreate } = req.body

    let identity: { email: string; fullName: string; googleAvatarUrl: string | null }
    try {
      identity = await verifyGoogleIdentityToken(idToken)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Google token validation failed.'
      const statusCode = message.includes('configured') ? 503 : 401
      return res.status(statusCode).json({ message })
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: identity.email },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        xp: true,
        level: true,
        currentStreak: true,
        nickname: true,
        avatarUrl: true,
        googleAvatarUrl: true,
        profile: { select: { onboardingCompletedAt: true } },
      },
    })

    if (!existingUser && !identity.email.endsWith('@gmail.com')) {
      return res.status(400).json({ message: 'Use your personal @gmail.com address.', code: 'GMAIL_REQUIRED' })
    }
    if (!existingUser && !allowCreate) {
      return res.status(404).json({
        message: 'No account found for this Google email. Create an account to get started.',
        code: 'ACCOUNT_NOT_FOUND',
      })
    }

    const user = existingUser
      ? await prisma.user.update({
        where: { id: existingUser.id },
        data: {
          googleAvatarUrl: identity.googleAvatarUrl,
          avatarUrl: !existingUser.avatarUrl || existingUser.avatarUrl === existingUser.googleAvatarUrl
            ? identity.googleAvatarUrl
            : existingUser.avatarUrl,
        },
        select: {
          id: true, email: true, fullName: true, role: true, xp: true, level: true,
          currentStreak: true, nickname: true, avatarUrl: true,
          profile: { select: { onboardingCompletedAt: true } },
        },
      })
      : await prisma.user.create({
        data: {
          fullName: identity.fullName,
          email: identity.email,
          googleAvatarUrl: identity.googleAvatarUrl,
          avatarUrl: identity.googleAvatarUrl,
          // Keep password auth path consistent while creating OAuth-first accounts.
          passwordHash: await hashPassword(`google-oauth-${crypto.randomUUID()}`),
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          xp: true,
          level: true,
          currentStreak: true,
          nickname: true,
          avatarUrl: true,
          profile: { select: { onboardingCompletedAt: true } },
        },
      })

    const tokens = await issueAuthTokens({
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      ...requestDevice(req),
      method: 'GOOGLE',
    })

    return res.status(existingUser ? 200 : 201).json({
      user: await sanitizeUser(user),
      ...tokens,
      isNewUser: !existingUser,
    })
  }),
)

router.get(
  '/google/config',
  authRateLimit,
  asyncHandler(async (_req, res) => {
    return res.json({
      enabled: Boolean(resolvedGoogleClientId),
      clientId: resolvedGoogleClientId || null,
    })
  }),
)

router.post(
  '/refresh',
  authRateLimit,
  validateBody(refreshSchema),
  asyncHandler(async (req, res) => {
    const { refreshToken } = req.body

    let payload: { sub: string; tokenId: string }
    try {
      payload = verifyRefreshToken(refreshToken)
    } catch {
      return res.status(401).json({ code: 'SESSION_EXPIRED', message: 'Invalid refresh token.' })
    }

    const tokenHash = hashToken(refreshToken)

    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            role: true,
            xp: true,
            level: true,
            currentStreak: true,
            nickname: true,
            avatarUrl: true,
            profile: { select: { onboardingCompletedAt: true } },
          },
        },
      },
    })

    if (!stored && !await prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true } })) {
      return res.status(401).json({ message: 'This account no longer exists. Create a new account to continue.', code: 'ACCOUNT_DELETED' })
    }

    if (!stored || stored.expiresAt <= new Date() || stored.userId !== payload.sub ||
        (stored.revokedAt && (!req.body.requestId || !stored.sessionId || Date.now() - stored.revokedAt.getTime() > REFRESH_RETRY_MS))) {
      return res.status(401).json({ code: 'SESSION_EXPIRED', message: 'Refresh token expired or revoked.' })
    }

    // Do all fallible profile/billing work before consuming the credential.
    const user = await sanitizeUser(stored.user)
    const tokens = await issueAuthTokens({
      requestId: req.body.requestId,
      userId: stored.user.id,
      role: stored.user.role,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      ...requestDevice(req),
      method: 'RESTORED',
      sessionId: stored.sessionId,
      idle: req.get('X-Device-Activity') === 'idle',
      previousTokenId: stored.id,
    })

    return res.json({
      user,
      ...tokens,
    })
  }),
)

router.post(
  '/logout',
  authRateLimit,
  validateBody(logoutSchema),
  asyncHandler(async (req, res) => {
    const { refreshToken } = req.body

    // A valid refresh credential can sign out its own browser even when its
    // access token has expired and another device currently owns usage.
    let payload
    try { payload = verifyRefreshToken(refreshToken) } catch {
      throw new AuthSessionError(401, 'SESSION_EXPIRED', 'Invalid refresh token.')
    }
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${payload.sub} FOR UPDATE`
      const stored = await tx.refreshToken.findUnique({ where: { tokenHash: hashToken(refreshToken) } })
      if (!stored || stored.userId !== payload.sub || stored.revokedAt || stored.expiresAt <= new Date()) {
        throw new AuthSessionError(401, 'SESSION_EXPIRED', 'Refresh token expired or revoked.')
      }
      if (stored.sessionId) {
        const session = await tx.authSession.findUnique({ where: { id: stored.sessionId } })
        if (session?.userId === payload.sub) {
          if (!session.deviceId.startsWith('unknown-') && session.deviceId !== req.get('X-Device-Id')?.toLowerCase()) {
            throw new AuthSessionError(401, 'SESSION_DEVICE_MISMATCH', 'Please sign out on that device.')
          }
          await tx.authSession.updateMany({ where: { deviceId: session.deviceId, userId: payload.sub, endedAt: null }, data: { endedAt: new Date() } })
        }
      }
      await tx.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null }, data: { revokedAt: new Date() },
      })
    })

    return res.status(204).send()
  }),
)

router.delete(
  '/account',
  authRateLimit,
  requireAuth,
  validateBody(deleteAccountSchema),
  asyncHandler(async (req, res) => {
    const { email, confirmation } = req.body
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { id: true, email: true },
    })

    if (!user) {
      return res.status(404).json({ message: 'User account was not found.' })
    }

    if (confirmation !== 'DELETE' || email.trim().toLowerCase() !== user.email.toLowerCase()) {
      return res.status(400).json({
        message: 'Account confirmation did not match.',
        code: 'ACCOUNT_CONFIRMATION_MISMATCH',
      })
    }

    await permanentlyDeleteAccount(user)

    return res.status(204).send()
  }),
)

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        xp: true,
        level: true,
        currentStreak: true,
        nickname: true,
        avatarUrl: true,
        profile: { select: { onboardingCompletedAt: true } },
      },
    })

    if (!user) {
      return res.status(404).json({ message: 'User not found.' })
    }

    return res.json({ user: await sanitizeUser(user) })
  }),
)

router.use(activityRoutes)

export default router
