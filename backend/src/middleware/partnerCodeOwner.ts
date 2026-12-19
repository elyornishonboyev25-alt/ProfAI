import type { NextFunction, Request, Response } from 'express'
import { prisma } from '../lib/prisma.js'

/** Code changes belong to this saved account, regardless of other owner roles. */
export async function requirePartnerCodeOwner(req: Request, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (!req.user) return res.status(401).json({ message: 'Authentication required.' })
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: { email: true } })
    if (user?.email.trim().toLowerCase() !== 'elyornishonboyev000@gmail.com') {
      return res.status(403).json({ code: 'PROMO_EDIT_FORBIDDEN', message: 'Only the primary owner can change partner codes.' })
    }
    return next()
  } catch (error) { return next(error) }
}
