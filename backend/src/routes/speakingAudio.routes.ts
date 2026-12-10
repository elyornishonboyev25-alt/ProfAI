import { Router } from 'express'
import { novaLanguageChoiceSchema, novaLanguageSchema, inspectLanguage, languageClarification, latinUzbekTranscript } from '../services/novaLanguage.js'
import { z } from 'zod'
import { generateExaminerAudio, transcribeSpeakingAudio, type VoiceAudio } from '../services/speakingAudio.service.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { assessSpeakingAudio, assessSpeakingTranscript, generateSpeakingRewrites, speakingAssessmentSchema, speakingTranscriptSchema } from '../services/speakingAssessment.service.js'
import { AiGenerationError } from '../services/aiProvider.service.js'
import { withStudyAccess } from '../services/billing.service.js'
import { assessPronunciationPractice, pronunciationPracticeSchema } from '../services/pronunciationPractice.service.js'

import { novaPerformanceSchema } from '../services/novaPersona.js'

const router = Router()
const voiceCache = new Map<string, { audio: VoiceAudio; expires: number; bytes: number }>()
const maxVoiceCacheBytes = 16 * 1024 * 1024
let voiceCacheBytes = 0
const voiceInFlight = new Map<string, Promise<VoiceAudio | null>>()

function removeCachedVoice(key: string) {
  voiceCacheBytes -= voiceCache.get(key)?.bytes ?? 0
  voiceCache.delete(key)
}

router.post('/pronunciation', asyncHandler(async (req, res) => {
  const input = pronunciationPracticeSchema.parse(req.body)
  const controller = new AbortController()
  const close = () => { if (!res.writableEnded) controller.abort() }
  res.on('close', close)
  try { return res.json(await withStudyAccess(req.user!.id, 'speaking', () => assessPronunciationPractice(req.user!.id, input, controller.signal))) }
  catch (error) {
    if (controller.signal.aborted) return
    if (error instanceof AiGenerationError) return res.status(error.statusCode).json({ message: error.message, code: error.code })
    throw error
  } finally { res.off('close', close) }
}))

router.post('/rewrites', asyncHandler(async (req, res) => {
  const { history } = speakingTranscriptSchema.pick({ history: true }).strict().parse(req.body)
  const controller = new AbortController()
  const close = () => { if (!res.writableEnded) controller.abort() }
  res.on('close', close)
  try {
    const improvedAnswers = await withStudyAccess(req.user!.id, 'speaking', async () => {
      try { return await generateSpeakingRewrites(req.user!.id, history, controller.signal) }
      catch (error) {
        if (error instanceof AiGenerationError) throw error
        throw new AiGenerationError(502, 'SPEAKING_REWRITE_INCOMPLETE', 'Could not improve this answer. Your original is saved; please retry.')
      }
    })
    return res.json({ improvedAnswers })
  } catch (error) {
    if (controller.signal.aborted) return
    if (error instanceof AiGenerationError) return res.status(error.statusCode).json({ message: error.message, code: error.code })
    throw error
  } finally { res.off('close', close) }
}))

router.post('/assess-transcript', asyncHandler(async (req, res) => {
  const payload = speakingTranscriptSchema.parse(req.body)
  const controller = new AbortController()
  const close = () => { if (!res.writableEnded) controller.abort() }
  res.on('close', close)
  try { return res.json(await withStudyAccess(req.user!.id, 'speaking', () => assessSpeakingTranscript(req.user!.id, payload, controller.signal))) }
  catch (error) {
    if (controller.signal.aborted) return
    if (error instanceof AiGenerationError) return res.status(error.statusCode).json({ message: error.message, code: error.code, details: { retryAfterMs: error.retryAfterMs } })
    throw error
  } finally { res.off('close', close) }
}))

router.post('/assess', asyncHandler(async (req, res) => {
  const payload = speakingAssessmentSchema.parse(req.body)
  if (payload.audio.reduce((sum, clip) => sum + Buffer.from(clip.data, 'base64').length, 0) > 8000000) return res.status(413).json({ message: 'Audio samples are too large. Use shorter recordings.' })
  const controller = new AbortController()
  res.on('close', () => { if (!res.writableEnded) controller.abort() })
  try { return res.json(await withStudyAccess(req.user!.id, 'speaking', () => assessSpeakingAudio(req.user!.id, payload, controller.signal))) }
  catch (error) {
    if (controller.signal.aborted) return
    if (error instanceof AiGenerationError) return res.status(error.statusCode).json({ message: error.message, code: error.code, details: { retryAfterMs: error.retryAfterMs } })
    throw error
  }
}))

router.post('/voice', asyncHandler(async (req, res) => {
  const { text, voice, language, purpose, performance } = z.object({
    text: z.string().trim().min(1).max(1500),
    voice: z.enum(['marin', 'cedar']).default('marin'),
    language: z.enum(['en', 'uz', 'ru']).default('en'),
    purpose: z.enum(['examiner', 'nova']).default('examiner'),
    performance: novaPerformanceSchema.optional(),
  }).strict().parse(req.body)
  // Synthesis depends only on these exact inputs. Reuse identical examiner
  // prompts across users; recordings, transcripts and assessments are not cached here.
  const cacheKey = JSON.stringify([voice, language, text, purpose, performance])
  for (const [key, entry] of voiceCache) if (entry.expires <= Date.now()) removeCachedVoice(key)
  const cached = voiceCache.get(cacheKey)
  if (cached && cached.expires > Date.now()) return res.json(cached.audio)
  let pending = voiceInFlight.get(cacheKey)
  if (!pending) {
    pending = generateExaminerAudio(text, voice, language, purpose === 'nova' ? { performance } : undefined).then((audio) => {
      if (audio) {
        const bytes = (cacheKey.length + audio.audioBase64.length) * 2
        while (voiceCache.size && (voiceCache.size >= 128 || voiceCacheBytes + bytes > maxVoiceCacheBytes)) removeCachedVoice(voiceCache.keys().next().value!)
        if (bytes <= maxVoiceCacheBytes) {
          voiceCache.set(cacheKey, { audio, expires: Date.now() + 30 * 60_000, bytes })
          voiceCacheBytes += bytes
        }
      }
      return audio
    }).finally(() => voiceInFlight.delete(cacheKey))
    voiceInFlight.set(cacheKey, pending)
  }
  const audio = await pending
  if (!audio) return res.status(503).json({ message: 'Examiner voice is temporarily unavailable.' })
  return res.json(audio)
}))

router.post('/transcribe', asyncHandler(async (req, res) => {
  const { audioBase64, mimeType, nova } = z.object({
    nova: z.object({ language: novaLanguageChoiceSchema, lastReliableLanguage: novaLanguageSchema.optional() }).strict().optional(),
    audioBase64: z.string().min(100).max(7_500_000).regex(/^[A-Za-z0-9+/]+={0,2}$/),
    mimeType: z.enum(['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav']),
  }).strict().parse(req.body)
  if (Buffer.from(audioBase64, 'base64').length > 5_500_000) return res.status(413).json({ message: 'Recording is too large.' })
  const text = await transcribeSpeakingAudio(audioBase64, mimeType, nova)
  if (text === null) return res.status(503).json({ message: 'Speech transcription is temporarily unavailable. Your recording can be retried.' })
  return res.json({ text: nova ? latinUzbekTranscript(text) : text, ...(nova ? { observation: inspectLanguage(text) } : {}) })
}))

export default router
