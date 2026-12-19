import type { NextFunction, Request, Response } from 'express'
import { prisma } from '../lib/prisma.js'

// Learning history is private to Elyor, independently of the broader site
// owner permissions. Always check the saved account, never token role/handle.
export async function requireLearnerActivityOwner(req: Request, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (!req.user) return res.status(401).json({ message: 'Authentication required.' })
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: { email: true } })
    if (user?.email.trim().toLowerCase() !== 'elyornishonboyev000@gmail.com') return res.status(403).json({ message: 'You do not have permission to access this resource.' })
    return next()
  } catch (error) { return next(error) }
}
