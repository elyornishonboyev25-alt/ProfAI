import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { miniAppDocument } from './middleware/miniAppDocument.js'
import morgan from 'morgan'
import cookieParser from 'cookie-parser'
import { env, isProduction } from './config/env.js'
import { aiRateLimit, apiRateLimit, speakingAssessmentRateLimit, speakingMediaRateLimit, voiceRequestRateLimit } from './middleware/rateLimit.js'
import { requireAuth } from './middleware/auth.js'
import { enforceStudyAccess } from './middleware/studyAccess.js'
import { errorHandler, notFoundHandler } from './middleware/error.js'
import healthRoutes from './routes/health.routes.js'
import authRoutes from './routes/auth.routes.js'
import accountDataRoutes from './routes/accountData.routes.js'
import testsRoutes from './routes/tests.routes.js'
import listeningDownloadsRoutes from './routes/listeningDownloads.routes.js'
import dashboardRoutes from './routes/dashboard.routes.js'
import profileRoutes from './routes/profile.routes.js'
import leaderboardRoutes from './routes/leaderboard.routes.js'
import shadowingRecordingsRoutes, { shadowingUploadLimit } from './routes/shadowingRecordings.routes.js'
import shadowingRoutes from './routes/shadowing.routes.js'
import podcastsRoutes from './routes/podcasts.routes.js'
import reviewsRoutes from './routes/reviews.routes.js'
import sharedResultsRoutes from './routes/sharedResults.routes.js'
import examResultsRoutes from './routes/examResults.routes.js'
import aiWorkspaceRoutes from './routes/aiWorkspace.routes.js'
import aiGenerationRoutes from './routes/aiGeneration.routes.js'
import assistantRoutes from './routes/assistant.routes.js'
import realtimeCoachRoutes from './routes/realtimeCoach.routes.js'
import speakingAudioRoutes from './routes/speakingAudio.routes.js'
import guestDiagnosticRoutes from './routes/guestDiagnostic.routes.js'
import learningCentersRoutes from './routes/learningCenters.routes.js'
import supportRoutes from './routes/support.routes.js'
import ownerLearningRoutes from './routes/ownerLearning.routes.js'
import billingRoutes from './routes/billing.routes.js'
import launchGiftRoutes from './routes/launchGift.routes.js'
import productReleaseRoutes from './routes/productRelease.routes.js'
import { promoRoutes, telegramRoutes, telegramWebhookRoutes } from './routes/telegram.routes.js'
import { paymentCallbacks, stripeCallback } from './routes/paymentCallbacks.routes.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const frontendDistPath = path.resolve(__dirname, '../../dist')

export const app = express()

app.set('trust proxy', 1)

app.use(helmet())
app.use(
  cors({
    origin: isProduction
      ? env.CORS_ORIGIN
      : (origin, callback) => {
        // Allow any localhost origin or the configured CORS_ORIGIN in development
        if (!origin || /^https?:\/\/localhost(:\d+)?$/.test(origin) || origin === env.CORS_ORIGIN) {
          callback(null, true)
        } else {
          callback(new Error('Not allowed by CORS'))
        }
      },
    credentials: true,
  }),
)
app.use(cookieParser())
app.post('/api/v1/billing/callbacks/stripe', express.raw({ type: 'application/json', limit: '256kb' }), stripeCallback)
app.use(morgan(isProduction ? 'combined' : 'dev'))

// Authenticate and throttle large multimodal AI payloads before parsing them.
// All other API routes keep the tighter global 1 MB body limit below.
app.use(
  '/api/v1/ai/generate',
  requireAuth,
  enforceStudyAccess,
  (req, res, next) => req.method === 'GET' && /^\/writing\/submissions\/[^/]+$/.test(req.path) ? next() : aiRateLimit(req, res, next),
  express.json({ limit: '6mb' }),
  aiGenerationRoutes,
)
app.use('/api/v1/ai/speaking-audio', requireAuth, enforceStudyAccess,
  (req, res, next) => (['/voice', '/transcribe'].includes(req.path) ? speakingMediaRateLimit : speakingAssessmentRateLimit)(req, res, next),
  express.json({ limit: '12mb' }), speakingAudioRoutes)
app.use('/api/v1/ai/assistant', requireAuth, enforceStudyAccess, aiRateLimit, express.json({ limit: '6mb' }), assistantRoutes)
app.use('/api/v1/ai/voice', requireAuth,
  (req, res, next) => ['/end', '/heartbeat'].includes(req.path) ? next() : enforceStudyAccess(req, res, next),
  voiceRequestRateLimit,
  express.json({ limit: '384kb' }), realtimeCoachRoutes)

// Authenticate and bound voice uploads before accepting the larger JSON body.
app.post('/api/v1/shadowing-recordings', requireAuth, shadowingUploadLimit, express.json({ limit: '5mb' }))

app.use('/api/v1/account-data', requireAuth, enforceStudyAccess, apiRateLimit, express.json({ limit: '6mb' }), accountDataRoutes)

app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: false }))
// Telegram delivers updates from its own servers; keep it outside the per-IP API limiter.
app.use('/api/v1/telegram', telegramWebhookRoutes)
app.use(apiRateLimit)

app.use('/api/v1/health', healthRoutes)
app.use('/api/v1/auth', authRoutes)
app.use('/api/v1/tests', requireAuth, enforceStudyAccess, testsRoutes)
app.use('/api/v1/listening-downloads', requireAuth, enforceStudyAccess, listeningDownloadsRoutes)
app.use('/api/v1/dashboard', requireAuth, enforceStudyAccess, dashboardRoutes)
app.use('/api/v1/profile', profileRoutes)
app.use('/api/v1/leaderboard', requireAuth, enforceStudyAccess, leaderboardRoutes)
app.use('/api/v1/shadowing', requireAuth, enforceStudyAccess, shadowingRoutes)
app.use('/api/v1/shadowing-recordings', requireAuth, enforceStudyAccess, shadowingRecordingsRoutes)
app.use('/api/v1/podcasts', requireAuth, enforceStudyAccess, podcastsRoutes)
app.use('/api/v1/reviews', reviewsRoutes)
app.use('/api/v1/shared-results', sharedResultsRoutes)
app.use('/api/v1/exam-results', requireAuth, enforceStudyAccess, examResultsRoutes)
app.use('/api/v1/ai-workspace', requireAuth, enforceStudyAccess, aiWorkspaceRoutes)
app.use('/api/v1/guest-diagnostic', requireAuth, enforceStudyAccess, guestDiagnosticRoutes)
app.use('/api/v1/learning-centers', learningCentersRoutes)
app.use('/api/v1/support', supportRoutes)
app.use('/api/v1/owner/learners', ownerLearningRoutes)
app.use(['/api/v1/billing/access', '/api/v1/billing/welcome/plan', '/api/v1/billing/welcome/goals', '/api/v1/billing/welcome/activity'], requireAuth, enforceStudyAccess)
app.use('/api/v1/billing', billingRoutes)
app.use('/api/v1/launch-gift', launchGiftRoutes)
app.use('/api/v1/releases', productReleaseRoutes)
app.use('/api/v1/billing/callbacks', paymentCallbacks)
app.use('/api/v1/telegram', telegramRoutes)
app.use('/api/v1/promo', promoRoutes)

app.get('/googleea0efe504503609e.html', (_req, res) => {
  res.type('html').send('google-site-verification: googleea0efe504503609e.html')
})

if (isProduction && fs.existsSync(frontendDistPath)) {
  app.use(miniAppDocument)
  app.use(express.static(frontendDistPath))
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.sendFile(path.join(frontendDistPath, 'index.html'))
  })
}

app.use(notFoundHandler)
app.use(errorHandler)
