import http from 'http'
import { app } from './app.js'
import { env } from './config/env.js'
import { prisma } from './lib/prisma.js'
import { runStartupHealthChecks } from './lib/startupHealth.js'
import { attachSpeakingSignaling } from './realtime/speakingSignaling.js'
import { startTelegramBot } from './services/telegram.service.js'
import { verifyAccessToken } from './utils/jwt.js'
import { acquireSessionUsage } from './services/authActivity.service.js'
import { attachGeminiVoice } from './services/geminiLive.service.js'
import { startWritingAssessmentWorker, stopWritingAssessmentWorker } from './services/writingSubmission.service.js'
import { startPaymentExpiryWorker, stopPaymentExpiryWorker } from './services/paymentExpiry.service.js'

async function bootstrap() {
  await runStartupHealthChecks()

  const httpServer = http.createServer(app)
  attachGeminiVoice(httpServer)
  // Live-partner speaking matchmaking + WebRTC signaling at ws://<host>/ws/speaking
  attachSpeakingSignaling(httpServer, async token => {
    const payload = verifyAccessToken(token)
    if (!payload.sid) return null
    await acquireSessionUsage(payload.sub, payload.sid)
    const user = await prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, nickname: true, avatarUrl: true, profile: { select: { isPublic: true } } } })
    if (!user?.nickname) return null
    return { userId: user.id, name: user.nickname, avatarUrl: user.avatarUrl, public: user.profile?.isPublic !== false }
  }, {
    load: async userId => {
      const rows = await prisma.speakingCallBlock.findMany({ where: { blockerId: userId }, select: { blocked: { select: { id: true, nickname: true, avatarUrl: true } } } })
      return rows.map(row => ({ userId: row.blocked.id, name: row.blocked.nickname ?? 'Learner', avatarUrl: row.blocked.avatarUrl }))
    },
    set: async (blockerId, blockedId, blocked) => {
      if (blocked) await prisma.speakingCallBlock.upsert({ where: { blockerId_blockedId: { blockerId, blockedId } }, create: { blockerId, blockedId }, update: {} })
      else await prisma.speakingCallBlock.deleteMany({ where: { blockerId, blockedId } })
    },
  })

  const server = httpServer.listen(env.PORT, () => {
    console.log(`Ivygoo API running on http://localhost:${env.PORT}`)
    console.log('Speaking signaling WebSocket ready at /ws/speaking')
    startWritingAssessmentWorker()
    startPaymentExpiryWorker()
    void startTelegramBot().catch(error => console.error('Telegram bot failed to start:', error instanceof Error ? error.message : error))
  })

  const shutdown = async () => {
    console.log('Shutting down server...')
    await stopWritingAssessmentWorker()
    await stopPaymentExpiryWorker()
    server.close(async () => {
      await prisma.$disconnect()
      process.exit(0)
    })
  }

  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)
}

bootstrap().catch(async (error) => {
  console.error('Fatal startup error:', error)
  await prisma.$disconnect().catch(() => {
    // best-effort disconnect
  })
  process.exit(1)
})
