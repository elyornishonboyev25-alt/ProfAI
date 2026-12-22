import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { exportListeningPart, LISTENING_DOWNLOAD_EMAIL, listeningDownloadCatalog } from '../services/listeningDownloads.service.js'

const router = Router()
const requestSchema = z.object({
  mode: z.literal('practice'),
  testId: z.string().min(1).max(120),
  sectionId: z.string().min(1).max(120),
}).strict()

router.post('/', requireAuth, asyncHandler(async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store')
  const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { email: true } })
  if (user?.email.toLowerCase() !== LISTENING_DOWNLOAD_EMAIL) return res.status(403).json({ message: 'Audio downloads are not available for this account.' })
  const parsed = requestSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: 'Open a Listening test in practice mode to download its parts.' })
  const { testId, sectionId } = parsed.data
  const alias = /^listening-(?:full|day)-(\d{1,2})$/.exec(testId)
  const sourceId = alias ? `ielts-listening-${Number(alias[1])}` : testId
  const paper = (await listeningDownloadCatalog()).find(test => test.id === sourceId)
  const part = paper?.parts.find(section => section.sectionId === sectionId)
  if (!part) return res.status(404).json({ message: 'The requested Listening part is not available.' })
  try {
    const { bytes, extension, mime } = await exportListeningPart(part)
    res.setHeader('Content-Disposition', `attachment; filename="${testId}-part-${part.part}.${extension}"`)
    res.type(mime)
    return res.send(bytes)
  } catch {
    return res.status(502).json({ message: 'The audio could not be downloaded. Please try again.' })
  }
}))

export default router
