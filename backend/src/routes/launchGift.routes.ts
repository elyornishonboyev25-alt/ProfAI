import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { claimLaunchGift, launchGiftFor, launchGiftStats } from '../services/launchGift.service.js'
import { prisma } from '../lib/prisma.js'

const router = Router()

// Public counter for the guest invitation.
router.get('/stats', asyncHandler(async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  return res.json(await launchGiftStats())
}))

router.get('/', requireAuth, asyncHandler(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  if (await prisma.launchGift.findUnique({where:{userId:req.user!.id}})) return res.json(await launchGiftFor(req.user!.id))
  return res.json({eligible:false,active:false,claimed: false,retired:true})
}))

router.post('/claim', requireAuth, asyncHandler(async (req,res)=>{
  if (await prisma.launchGift.findUnique({where:{userId:req.user!.id}})) return res.json(await claimLaunchGift(req.user!.id))
  return res.status(410).json({code:'OFFER_RETIRED',message:'Open your welcome bonus instead.'})
}))

export default router
