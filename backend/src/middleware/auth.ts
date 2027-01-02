import type { NextFunction, Request, Response } from 'express'
import { verifyAccessToken } from '../utils/jwt.js'
import { prisma } from '../lib/prisma.js'
import { acquireSessionUsage, deviceSignals } from '../services/authActivity.service.js'
import { recordLearningVisit } from '../services/activityStreak.service.js'

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  // Nested study routers can also be mounted behind authentication at app level.
  if (req.user) return next()
  const authHeader = req.headers.authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authentication required.' })
  }

  const token = authHeader.slice(7)

  let payload
  try {
    payload = verifyAccessToken(token)
  } catch {
    return res.status(401).json({ message: 'Invalid or expired access token.' })
  }

  try {
    const user = await prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, role: true, profile: { select: { timezone: true } } } })
    if (!user) {
      return res.status(401).json({ message: 'This account no longer exists. Create a new account to continue.', code: 'ACCOUNT_DELETED' })
    }
    if (payload.sid) {
      // Idle tabs stay signed in but do not hold the account against other devices.
      await acquireSessionUsage(user.id, payload.sid, req.get('X-Device-Id')?.toLowerCase() ?? '', {
        renew: req.get('X-Device-Activity') !== 'idle', signals: deviceSignals(req),
      })
    } else if (req.path !== '/activity/heartbeat') {
      return res.status(401).json({ message: 'Please refresh your session or sign in again.', code: 'SESSION_EXPIRED' })
    }
    req.user = {
      id: user.id,
      role: user.role,
    }
    if (req.get('X-Device-Activity') !== 'idle') {
      // An ordinary signed-in page request saves the day even if the separate
      // reward heartbeat is interrupted. Failed writes remain retryable.
      await recordLearningVisit(prisma, user.id, user.profile?.timezone).catch(() => {
        console.warn('Learning day save deferred; the next active request will retry.')
      })
    }
    return next()
  } catch (error) {
    return next(error)
  }
}

export function requireRole(allowed: Array<'ADMIN' | 'USER'>) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required.' })
    }

    if (!allowed.includes(req.user.role)) {
      return res.status(403).json({ message: 'You do not have permission to access this resource.' })
    }

    return next()
  }
}
