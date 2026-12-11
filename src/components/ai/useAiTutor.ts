import { currentNovaStudy, receiveNovaToolResults, observeNovaStudyPermission, novaStudyScope } from '@/services/ai/novaStudySession'
import {useNovaLanguage} from './useNovaLanguage'
import {transcribeAnswer} from '@/lib/speakingAudio'
import {inspectLanguage, languageClarification} from '@/lib/novaLanguage'
import {readNovaLesson, describeLessonContext} from '@/lib/novaLesson'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { apiClient } from '@/lib/apiClient'
import { useAuthStore, type AuthState } from '@/store/authStore'
import {
  useAiAssistantStore,
  type AiAssistantMessage,
  type AiAssistantThread,
  type AiMemoryItem,
} from '@/store/aiAssistantStore'
import { hasPremiumAccess } from '@/utils/premiumAccess'
import { chatWithAssistant, type GeminiChatAction } from '@/services/geminiAI'
import {
  buildStudySnapshot,
  describeStudySnapshot,
  resolveStudyTest,
  type StudySnapshot,
} from '@/services/ai/studyContext'
import { composeScreenContext } from '@/services/ai/screenCapture'
import { describeRelevantSiteKnowledge } from '@/services/ai/siteKnowledge'
import { getAiWorkspace } from '@/services/ai/workspaces'
import { DEFAULT_COACH_PREFERENCES } from '@/services/ai/coachPreferences'
import { compressImageToDataUrl } from '@/utils/imageCompress'
import { addSavedWord } from '@/utils/myVocabularyStore'
import {
  useSpeechRecognition,
  cancelSpeech,
  speechLangToBcp47,
  type SpeechLang,
} from '@/lib/speech'
import { createMicMeter, type MicMeter } from '@/lib/audioMeter'
import { canRetryCoachAudio, cancelCoachAudio, coachAudioVersion, retryCoachAudio, speakCoachAudio, unlockCoachAudio } from '@/lib/coachAudio'
import type { AiPreferences, ChatLocale } from '@/types/platform'
import { premiumLanguage, type PremiumLanguage } from '@/i18n/premium'
import {
  createAiThread,
  deleteAiMemory,
  editAiMemory,
  deleteAiThread,
  fetchAiMemories,
  fetchAiThreads,
  persistAiMemories,
  persistAiMessage,
  renameAiThread,
} from '@/services/aiWorkspacePersistence'

const EMPTY_MESSAGES: AiAssistantMessage[] = []
const EMPTY_THREADS: AiAssistantThread[] = []
const EMPTY_MEMORIES: AiMemoryItem[] = []
let activeChatRequest: { owner: string; controller: AbortController } | null = null

function createId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `msg-${Date.now()}-${Math.round(Math.random() * 1000)}`
}

function createMessage(
  role: AiAssistantMessage['role'],
  content: string,
  images?: string[],
): AiAssistantMessage {
  return { id: createId(), role, content, createdAt: new Date().toISOString(), images }
}

// Strip emoji / markdown so the spoken reply sounds natural.
function cleanForSpeech(text: string) {
  return text
    .replace(/[*_`#>]/g, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export type SendOptions = { text?: string; images?: string[]; speak?: boolean }

export type PendingAiAction = {
  id: string
  action: GeminiChatAction
  label: string
}

const localizedNotices = new Map<string, Record<PremiumLanguage, string>>()

function localized(locale: PremiumLanguage, en: string, ru: string, uz: string) {
  const variants = { en, ru, uz }
  for (const text of Object.values(variants)) localizedNotices.set(text, variants)
  return locale === 'ru' ? ru : locale === 'uz' ? uz : en
}

function describeAction(action: GeminiChatAction, locale: PremiumLanguage): string {
  if (action.type === 'save_word') return localized(locale, `Save “${action.payload?.term ?? ''}” to My Vocabulary`, `Сохранить «${action.payload?.term ?? ''}» в словарь`, `“${action.payload?.term ?? ''}” so‘zini lug‘atga saqlash`)
  if (action.type === 'open_test') {
    const track = action.payload?.track === 'listening' ? 'Listening' : 'Reading'
    return localized(locale, `Open ${track} test`, `Открыть тест ${track}`, `${track} testini ochish`)
  }
  if (action.type === 'open_writing_test') return localized(locale, 'Open Writing test', 'Открыть тест Writing', 'Writing testini ochish')
  if (action.type === 'start_mock') {
    const mock = action.payload?.mock?.toUpperCase() ?? 'IELTS'
    return localized(locale, `Start ${mock} mock exam`, `Начать пробный экзамен ${mock}`, `${mock} mock imtihonini boshlash`)
  }
  return localized(locale, 'Open the suggested page', 'Открыть предложенную страницу', 'Tavsiya qilingan sahifani ochish')
}

export function useAiTutor(surface: 'workspace' | 'floating' | 'talk' = 'workspace') {
  const { i18n } = useTranslation()
  const uiLocale = premiumLanguage(i18n.resolvedLanguage ?? i18n.language)
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((state: AuthState) => state.user)
  // Every registered learner has a text balance; Live AI checks its own plan.
  const hasPremium = Boolean(user)
  const ownerKey = user?.id ? `user:${user.id}` : 'guest'
  useEffect(() => {
    const changed = () => { if (activeChatRequest?.owner === ownerKey) activeChatRequest.controller.abort('study_changed') }
    window.addEventListener('nova:study-changed', changed)
    return () => window.removeEventListener('nova:study-changed', changed)
  }, [ownerKey])
  const coachPreferences = useAiAssistantStore(state => state.coachPreferencesByOwner[ownerKey]) ?? DEFAULT_COACH_PREFERENCES

  const chatThreads = useAiAssistantStore((s) => s.threadsByOwner[ownerKey] ?? EMPTY_THREADS)
  const activeThreadId = useAiAssistantStore((s) => s.activeThreadIds[ownerKey] ?? null)
  const threadsLoading = useAiAssistantStore((s) => s.threadsLoading[ownerKey] ?? false)
  const threadsLoaded = useAiAssistantStore((s) => s.threadsLoaded[ownerKey] ?? false)
  const memories = useAiAssistantStore((s) => s.memoriesByOwner[ownerKey] ?? EMPTY_MEMORIES)
  const activeThread = chatThreads.find((thread) => thread.id === activeThreadId) ?? null
  const messages = activeThread?.messages ?? EMPTY_MESSAGES
  const latestLanguage = [...messages].reverse().find(message => message.language)?.language
  const conversationLanguage = useNovaLanguage(ownerKey, activeThread?.clientId ?? activeThreadId ?? 'new', latestLanguage?.lastReliable ?? uiLocale, latestLanguage?.selection)
  const isSending = useAiAssistantStore((s) => s.isSending)
  const error = useAiAssistantStore((s) => s.error)
  const voiceState = useAiAssistantStore((s) => s.voiceState)
  const voiceLevel = useAiAssistantStore((s) => s.voiceLevel)
  const activeWorkspace = useAiAssistantStore((s) => s.activeWorkspace)
  const setSending = useAiAssistantStore((s) => s.setSending)
  const setError = useAiAssistantStore((s) => s.setError)
  const pushStoredMessage = useAiAssistantStore((s) => s.pushMessage)
  const setThreadLoading = useAiAssistantStore((s) => s.setThreadLoading)
  const setThreads = useAiAssistantStore((s) => s.setThreads)
  const addThread = useAiAssistantStore((s) => s.addThread)
  const startNewThread = useAiAssistantStore((s) => s.startNewThread)
  const ensureActiveThread = useAiAssistantStore((s) => s.ensureActiveThread)
  const setActiveThread = useAiAssistantStore((s) => s.setActiveThread)
  const renameStoredThread = useAiAssistantStore((s) => s.renameThread)
  const removeStoredThread = useAiAssistantStore((s) => s.removeThread)
  const setStoredMemories = useAiAssistantStore((s) => s.setMemories)
  const upsertStoredMemories = useAiAssistantStore((s) => s.upsertMemories)
  const removeStoredMemory = useAiAssistantStore((s) => s.removeMemory)
  const setVoiceState = useAiAssistantStore((s) => s.setVoiceState)
  const setVoiceLevel = useAiAssistantStore((s) => s.setVoiceLevel)
  const voiceLang = conversationLanguage.language
  const setStoredVoiceLang = useAiAssistantStore((s) => s.setVoiceLang)

  const [draft, setDraft] = useState('')
  const [images, setImages] = useState<string[]>([])
  const [preferredLocale, setPreferredLocale] = useState<SpeechLang>('en')
  const [preferredName, setPreferredName] = useState<string | null>(null)
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const storedPendingActions = useAiAssistantStore((s) => s.pendingActions)
  const pendingActions = storedPendingActions.map((item) => ({ ...item, label: describeAction(item.action, uiLocale) }))
  const setPendingActions = useAiAssistantStore((s) => s.setPendingActions)
  const updateStoredMessage = useAiAssistantStore((s) => s.updateMessage)
  const removeStoredMessage = useAiAssistantStore((s) => s.removeMessage)
  const pushMessage = useCallback(
    (threadId: string, message: AiAssistantMessage) => pushStoredMessage(ownerKey, threadId, message),
    [ownerKey, pushStoredMessage],
  )

  const ttsSupported = typeof Audio !== 'undefined'
  const recognition = useSpeechRecognition(speechLangToBcp47(voiceLang))
  // When true, the final transcript is auto-sent + spoken when listening stops.
  const voiceTurnRef = useRef(false)
  const voiceRunRef = useRef(0)
  const meterVersionRef = useRef(0)
  const voiceOutputVersionRef = useRef<number | null>(null)
  const levelTimerRef = useRef<number | null>(null)
  // Real microphone metering + hands-free silence detection.
  const meterRef = useRef<MicMeter | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const recordedRef = useRef<Blob[]>([])
  const heldVoiceRef = useRef(false)
  const rafRef = useRef<number | null>(null)
  const autoStopRef = useRef<(() => void) | null>(null)
  const stoppingVoiceRef = useRef(false)
  const workspace = getAiWorkspace(activeWorkspace)

  useEffect(() => {
    if (user && hasPremium) ensureActiveThread(ownerKey)
  }, [activeThreadId, ensureActiveThread, hasPremium, ownerKey, user])

  // Hydrate account-private chat history and long-term memory once. Multiple
  // mounted tutor surfaces share the same store, so the loading flag de-duplicates
  // requests from the floating chat, full page, and talk overlay.
  useEffect(() => {
    if (!user || !hasPremium || threadsLoaded || threadsLoading) return
    setThreadLoading(ownerKey, true)

    void Promise.all([fetchAiThreads(), fetchAiMemories()])
      .then(([loadedThreads, loadedMemories]) => {
        if (useAuthStore.getState().user?.id !== user.id) { setThreadLoading(ownerKey, false); return }
        setThreads(ownerKey, loadedThreads)
        ensureActiveThread(ownerKey)
        setStoredMemories(ownerKey, loadedMemories)
      })
      .catch(() => {
        if (useAuthStore.getState().user?.id === user.id) ensureActiveThread(ownerKey)
        setThreadLoading(ownerKey, false)
      })
  }, [
    ensureActiveThread,
    hasPremium,
    ownerKey,
    setStoredMemories,
    setThreadLoading,
    setThreads,
    threadsLoaded,
    threadsLoading,
    user,
  ])

  const createNewChat = useCallback(async (): Promise<string> => {
    if (activeChatRequest?.owner === ownerKey) activeChatRequest.controller.abort('chat_changed')
    cancelCoachAudio()
    setPendingActions([])
    setError(null)
    setDraft('')
    setImages([])
    return startNewThread(ownerKey)
  }, [startNewThread, ownerKey, setError, setPendingActions])

  const selectChat = useCallback((threadId: string) => {
    if (activeChatRequest?.owner === ownerKey) activeChatRequest.controller.abort('chat_changed')
    cancelSpeech()
    cancelCoachAudio()
    setPendingActions([])
    setActiveThread(ownerKey, threadId)
  }, [ownerKey, setActiveThread])

  const renameChat = useCallback(async (threadId: string, title: string) => {
    const normalized = title.replace(/\s+/g, ' ').trim().slice(0, 80)
    if (!normalized) return
    renameStoredThread(ownerKey, threadId, normalized)
    const thread = useAiAssistantStore.getState().threadsByOwner[ownerKey]?.find((item) => item.id === threadId)
    if (thread?.synced) await renameAiThread(threadId, normalized).catch(() => null)
  }, [ownerKey, renameStoredThread])

  const deleteChat = useCallback(async (threadId: string) => {
    const thread = chatThreads.find((item) => item.id === threadId)
    removeStoredThread(ownerKey, threadId)
    if (thread?.synced) await deleteAiThread(threadId).catch(() => null)
    if (chatThreads.length <= 1) await createNewChat()
  }, [chatThreads, createNewChat, ownerKey, removeStoredThread])

  const forgetMemory = useCallback(async (memoryId: string) => {
    await deleteAiMemory(memoryId)
    if (useAuthStore.getState().user?.id === user?.id) removeStoredMemory(ownerKey, memoryId)
  }, [ownerKey, removeStoredMemory, user?.id])
  const editMemory = useCallback(async (memoryId: string, value: string, revision: number) => {
    const saved = await editAiMemory(memoryId, value, revision)
    if (useAuthStore.getState().user?.id === user?.id) upsertStoredMemories(ownerKey, [saved])
  }, [ownerKey, user?.id, upsertStoredMemories])

  // Load the learner's preferred language + name once.
  useEffect(() => {
    if (!user || !hasPremium) return
    let mounted = true
    void apiClient
      .get<AiPreferences>('/profile/ai-preferences')
      .then((prefs) => {
        if (!mounted) return
        const locale = prefs.preferredLocale.toLowerCase().startsWith('uz') ? 'uz' : prefs.preferredLocale.toLowerCase().startsWith('ru') ? 'ru' : 'en'
        setPreferredLocale(locale)
        if (prefs.preferredName) setPreferredName(prefs.preferredName)
      })
      .catch(() => {})
    return () => {
      mounted = false
    }
  }, [hasPremium, user?.id])

  // Playback amplitude comes from the actual audio analyser.
  const stopLevelPulse = useCallback(() => {
    if (levelTimerRef.current) {
      window.clearInterval(levelTimerRef.current)
      levelTimerRef.current = null
    }
    setVoiceLevel(0)
  }, [setVoiceLevel])

  // Real mic metering: drives the orb from the learner's actual voice and auto-stops
  // the turn after a short silence (hands-free). Returns false if the mic is unavailable
  // so the caller can fall back to the synthetic pulse.
  const stopListeningMeter = useCallback(() => {
    // Permission can resolve after close/unmount or after a newer start.
    meterVersionRef.current++
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (meterRef.current) {
      meterRef.current.stop()
      meterRef.current = null
    }
  }, [])

  const startListeningMeter = useCallback(async (): Promise<{ ok: true } | { ok: false; error?: unknown; cancelled?: boolean }> => {
    const version = meterVersionRef.current
    try {
      const meter = await createMicMeter()
      if (version !== meterVersionRef.current) { meter.stop(); return { ok: false, cancelled: true } }
      meterRef.current = meter
      let spoke = false
      let lastLoud = Date.now()
      let lastVisualUpdate = 0
      const tick = (now: number) => {
        if (!meterRef.current) return
        const level = meterRef.current.getLevel()
        if (now - lastVisualUpdate >= 50) {
          setVoiceLevel(level)
          lastVisualUpdate = now
        }
        if (level > 0.14) {
          spoke = true
          lastLoud = Date.now()
        }
        if (!heldVoiceRef.current && spoke && Date.now() - lastLoud > 1700) {
          autoStopRef.current?.()
          return
        }
        rafRef.current = requestAnimationFrame(tick)
      }
      rafRef.current = requestAnimationFrame(tick)
      return { ok: true }
    } catch (error) {
      if (version !== meterVersionRef.current) return { ok: false, cancelled: true }
      return { ok: false, error }
    }
  }, [setVoiceLevel])

  const dispatchAction = useCallback(
    (action: GeminiChatAction, snapshot?: StudySnapshot) => {
      if (action.type === 'save_word' && action.payload?.term && action.payload.definition) {
        addSavedWord({ term: action.payload.term, definition: action.payload.definition, example: action.payload.example ?? '', synonym: action.payload.synonym ?? '', context: action.payload.context ?? 'speaking', source: 'ai', origin: 'Nova' })
        return
      }
      if (action.type === 'navigate' && action.target) {
        navigate(action.target)
        return
      }
      if (action.type === 'open_writing_test' && action.payload?.testId) {
        navigate(`/ielts/writing/test/${action.payload.testId}`, {
          state: {
            autoStart: true,
            timerEnabled: action.payload.timerEnabled ?? true,
            durationMinutes: action.payload.durationMinutes,
          },
        })
        return
      }
      if (action.type === 'start_mock') {
        navigate(action.payload?.mock === 'sat' ? '/mock/sat' : '/mock/ielts')
        return
      }
      if (action.type === 'open_test' && action.payload?.track) {
        const snap = snapshot ?? buildStudySnapshot(user?.id ?? null)
        const track = action.payload.track
        const entry = resolveStudyTest(snap, track, {
          testId: action.payload.testId,
          ordinal: action.payload.ordinal,
          unfinished: action.payload.unfinished,
        })
        if (!entry) {
          navigate(`/ielts/${track}/tests`, { state: { entry: 'ielts-catalog' } })
          return
        }
        const timerEnabled = action.payload.timerEnabled ?? false
        const launchPreset = timerEnabled
          ? { mode: 'simulation' as const, durationMinutes: action.payload.durationMinutes }
          : { mode: 'practice' as const }
        navigate(`/test/${track}/${entry.testId}`, { state: { entry: 'ielts-catalog', launchPreset } })
      }
    },
    [navigate, user?.id],
  )

  const send = useCallback(
    async (options: SendOptions = {}) => {
      const text = (options.text ?? draft).trim()
      observeNovaStudyPermission(text)
      const studyScope = novaStudyScope()
      const outImages = options.images ?? images
      if ((!text && outImages.length === 0) || useAiAssistantStore.getState().isSending) return
      setSending(true)
      const replyVersion = coachAudioVersion()
      if (options.speak) voiceOutputVersionRef.current = replyVersion
      let threadId = activeThreadId ?? await createNewChat()
      const draftThread = useAiAssistantStore.getState().threadsByOwner[ownerKey]?.find((thread) => thread.id === threadId)
      // A blank draft stays local. Create its server record once the
      // learner actually sends a message, keeping existing offline messages safe.
      if (draftThread && !draftThread.synced && draftThread.messages.length === 0) {
        try {
          const savedThread = await createAiThread(uiLocale)
          if (useAuthStore.getState().user?.id !== user?.id) { setSending(false); return }
          addThread(ownerKey, savedThread)
          threadId = savedThread.id
        } catch { /* Keep this conversation locally if persistence is unavailable. */ }
      }
      if (useAuthStore.getState().user?.id !== user?.id) { setSending(false); return }
      const firstTurn = messages.length === 0

      setDraft('')
      setImages([])
      setError(null)
      setSending(true)
      setVoiceState('thinking')
      const controller = new AbortController()
      const timeout = window.setTimeout(() => controller.abort('timeout'), 90000)
      activeChatRequest = { owner: ownerKey, controller }

      const userMessage = createMessage('user', text, outImages.length ? outImages : undefined)
      pushMessage(threadId, userMessage)
      const userPersistPromise = threadId.startsWith('local-')
        ? Promise.resolve(null)
        : persistAiMessage(threadId, userMessage, voiceLang, user?.id).catch(() => null)

      const history = messages
        .filter((m) => !m.status && (m.role === 'user' || m.role === 'assistant'))
        .slice(-24)
        .map((m) => ({ role: m.role, content: m.content }))

      const currentLocale: SpeechLang = voiceLang
      setPreferredLocale(currentLocale)

      const snapshot = buildStudySnapshot(user?.id ?? null)
      const screenContext = composeScreenContext(text, location.pathname)
      const siteKnowledge = describeRelevantSiteKnowledge(text)
      const assistantMessage = { ...createMessage('assistant', ''), status: 'streaming' as const }
      pushMessage(threadId, assistantMessage)

      try {
        const response = await chatWithAssistant(text, history, location.pathname, {
          ...currentNovaStudy(),
          coachPreferences,
          studyContext: describeStudySnapshot(snapshot),
          learnerName: preferredName,
          screenContext,
          turnId: userMessage.id,
          workspaceContext: `${workspace.title}: ${workspace.prompt}`,
          siteKnowledge,
          images: outImages,
          responseLanguage: conversationLanguage.observe(text).selection,
          lastReliableLanguage: conversationLanguage.lastReliable, interfaceLanguage: uiLocale,
          lessonContext: describeLessonContext(messages),
          memories: memories.map(({ key, value }) => ({ key, value })),
          generateTitle: firstTurn,
          workspace: activeWorkspace,
          threadId: threadId.startsWith('local-') ? undefined : threadId,
          delivery: options.speak ? 'voice' : 'text',
          signal: controller.signal,
          onReply: (reply) => {
            if (!controller.signal.aborted && useAuthStore.getState().user?.id === user?.id) updateStoredMessage(ownerKey, threadId, assistantMessage.id, { content: reply })
          },
        })
        if (controller.signal.aborted || useAuthStore.getState().user?.id !== user?.id) return
        receiveNovaToolResults(response.toolResults, navigate, studyScope)
        updateStoredMessage(ownerKey, threadId, assistantMessage.id, { content: response.reply, lesson: readNovaLesson(response.lesson), language: { selection: response.languageState?.selection ?? conversationLanguage.selection, response: response.replyLanguage ?? voiceLang, lastReliable: response.replyLanguage ?? voiceLang }, expression: response.expression, performance: response.performance, understanding: response.understanding, deliverySegments: response.deliverySegments, status: undefined })
        if (!threadId.startsWith('local-')) {
          // Preserve message order without holding up audio or the next turn.
          void userPersistPromise.then(() => persistAiMessage(threadId, { ...assistantMessage, content: response.reply, expression: response.expression, performance: response.performance, lesson: readNovaLesson(response.lesson), language: {selection: response.languageState?.selection ?? conversationLanguage.selection, response: response.replyLanguage ?? voiceLang, lastReliable: response.replyLanguage ?? voiceLang}, understanding: response.understanding, deliverySegments: response.deliverySegments, status: undefined }, response.replyLanguage ?? voiceLang, user?.id)).catch(() => null)
        }

        if (response.lessonControl) { const board = [...messages].reverse().find(message => message.lesson); if (board) window.dispatchEvent(new CustomEvent('nova:lesson-control', { detail: { target: 'chat:' + board.id, action: response.lessonControl } })) }
        if (response.replyLanguage) conversationLanguage.observe(response.reply)
        if (firstTurn && response.title) void renameChat(threadId, response.title)
        if (response.persistenceWarnings?.length) setError(localized(uiLocale, 'The reply is ready, but some notes were not saved. Review your memory before retrying.', 'Ответ готов, но часть заметок не сохранена. Проверьте память перед повтором.', "Javob tayyor, lekin ayrim qaydlar saqlanmadi. Qayta urinishdan oldin xotirani tekshiring."))
        if (Array.isArray(response.savedMemories)) { if (response.savedMemories.length) upsertStoredMemories(ownerKey, response.savedMemories) }
        else if (response.memoryUpdates.length > 0) {
          void persistAiMemories(response.memoryUpdates).then((saved) => {
            if (useAuthStore.getState().user?.id === user?.id) upsertStoredMemories(ownerKey, saved)
          }).catch(() => {
            if (useAuthStore.getState().user?.id !== user?.id) return
            const now = new Date().toISOString()
            upsertStoredMemories(
              ownerKey,
              response.memoryUpdates.map((memory) => ({
                id: `local-memory-${memory.key}`,
                ...memory,
                createdAt: now,
                updatedAt: now,
              })),
            )
          })
        }

        // Text matches each new message; voice retains its microphone/TTS language.
        const controlsAudio = response.toolResults?.some(result => result.ok && (result.effect?.type === 'play_segment' || result.effect?.type === 'study_control'))
        if (options.speak && !controlsAudio && replyVersion === coachAudioVersion() && ttsSupported && response.reply.trim()) {
          speakCoachAudio(cleanForSpeech(response.reply), response.replyLanguage ?? voiceLang, {
            loading: (loading) => { if (loading) { voiceOutputVersionRef.current = coachAudioVersion(); stopLevelPulse(); setVoiceState('thinking') } },
            level: setVoiceLevel,
            started: (currentPerformance = response.performance) => {
              setVoiceError(null); setVoiceState('speaking')
              if (currentPerformance) useAiAssistantStore.getState().setVoicePresentation({ owner: ownerKey, threadId, responseId: assistantMessage.id, performance: currentPerformance })
            },
            ended: () => {
              useAiAssistantStore.getState().setVoicePresentation(null)
              voiceOutputVersionRef.current = null
              stopLevelPulse()
              setVoiceState('idle')
            },
            failed: () => {
              stopLevelPulse()
              setVoiceState('idle')
              setVoiceError(localized(uiLocale, 'Nova’s natural voice could not play. Retry audio to continue.', 'Не удалось воспроизвести естественный голос Новы. Повторите аудио, чтобы продолжить.', 'Novaning tabiiy ovozini eshittirib bo‘lmadi. Davom etish uchun audioni qayta yoqing.'))
            },
          }, response.performance, response.deliverySegments?.map(segment => ({ ...segment, text: cleanForSpeech(segment.text) })))
        } else if (!options.speak || replyVersion === coachAudioVersion()) {
          setVoiceState('idle')
        }

        // Navigation and test launches always remain under the learner's control.
        // The UI renders explicit Allow / Dismiss buttons beneath the answer.
        setPendingActions(
          response.actions.slice(0, 3).map((action) => ({
            id: createId(),
            action,
            label: describeAction(action, uiLocale),
          })),
        )
      } catch {
        if (controller.signal.aborted && controller.signal.reason !== 'timeout') {
          setVoiceState('idle')
          const partial = useAiAssistantStore.getState().threadsByOwner[ownerKey]?.find((thread) => thread.id === threadId)?.messages.find((message) => message.id === assistantMessage.id)?.content
          if (partial) updateStoredMessage(ownerKey, threadId, assistantMessage.id, { status: 'interrupted' })
          else removeStoredMessage(ownerKey, threadId, assistantMessage.id)
          return
        }
        removeStoredMessage(ownerKey, threadId, assistantMessage.id)
        setError(localized(uiLocale, 'Unable to process your request. Please try again.', 'Не удалось обработать запрос. Повторите попытку.', 'So‘rovingizni bajarib bo‘lmadi. Qayta urinib ko‘ring.'))
        setVoiceState('idle')
        stopLevelPulse()
        await userPersistPromise
      } finally {
        window.clearTimeout(timeout)
        window.dispatchEvent(new Event('profai:billing-updated'))
        if (activeChatRequest?.controller === controller) activeChatRequest = null
        setSending(false)
      }
    },
    [
      activeThreadId, createNewChat, draft, images, isSending, memories, messages, ownerKey, preferredName,
      location.pathname, user?.id,
      ttsSupported, setDraft, setError, setSending, setVoiceState, pushMessage, dispatchAction,
      renameChat, stopLevelPulse, upsertStoredMemories, voiceLang, conversationLanguage.selection, conversationLanguage.lastReliable, conversationLanguage.observe, coachPreferences, workspace, uiLocale, activeWorkspace, updateStoredMessage, removeStoredMessage, addThread,
    ],
  )

  const setVoiceLang = useCallback((language: SpeechLang) => {
    voiceRunRef.current++
    voiceTurnRef.current = false
    stopListeningMeter()
    recognition.abort()
    cancelSpeech()
    cancelCoachAudio()
    useAiAssistantStore.getState().setVoicePresentation(null)
    stopLevelPulse()
    setVoiceState('idle')
    setVoiceError(null)
    conversationLanguage.choose(language)
    setStoredVoiceLang(language)
    setPreferredLocale(language)
  }, [recognition.abort, setStoredVoiceLang, setVoiceState, stopLevelPulse, stopListeningMeter])

  // ── Voice control ──────────────────────────────────────────────────────────
  const startVoice = useCallback(async (fromHold = false) => {
    if (!hasPremiumAccess(useAuthStore.getState().user)) {
      window.dispatchEvent(new CustomEvent('profai:premium-required', { detail: 'Live AI' }))
      return
    }
    const run = ++voiceRunRef.current
    recognition.abort()
    cancelSpeech()
    cancelCoachAudio()
    unlockCoachAudio()
    stopLevelPulse()
    stopListeningMeter()
    recognition.reset()
    setVoiceError(null)
    stoppingVoiceRef.current = false
    voiceTurnRef.current = true
    if (!recognition.supported && typeof MediaRecorder === 'undefined') {
      setVoiceError(localized(uiLocale, 'Voice input requires Chrome or Edge with microphone access.', 'Для голосового ввода нужен Chrome или Edge с доступом к микрофону.', 'Ovozli kiritish uchun mikrofon ruxsati bilan Chrome yoki Edge kerak.'))
      voiceTurnRef.current = false
      return
    }

    // Request real microphone access first. This gives us a reliable permission/device
    // result instead of showing a listening animation while capture is actually blocked.
    const meterResult = await startListeningMeter()
    if (fromHold && !heldVoiceRef.current) { stopListeningMeter(); return }
    if (run !== voiceRunRef.current || (!meterResult.ok && meterResult.cancelled)) return
    if (!meterResult.ok) {
      stopListeningMeter()
      const errorName = meterResult.error instanceof DOMException ? meterResult.error.name : ''
      const detail =
        errorName === 'NotFoundError' || errorName === 'DevicesNotFoundError'
          ? localized(uiLocale, 'No microphone was found. Connect one and try again.', 'Микрофон не найден. Подключите его и повторите попытку.', 'Mikrofon topilmadi. Qurilmani ulang va qayta urinib ko‘ring.')
          : errorName === 'NotReadableError' || errorName === 'TrackStartError'
            ? localized(uiLocale, 'The microphone is busy in another app. Close it there and try again.', 'Микрофон занят другим приложением. Закройте его и повторите попытку.', 'Mikrofon boshqa dastur tomonidan band. Uni yoping va qayta urinib ko‘ring.')
            : errorName === 'SecurityError' || !window.isSecureContext
              ? localized(uiLocale, 'Microphone access requires HTTPS or localhost.', 'Доступ к микрофону требует HTTPS или localhost.', 'Mikrofon faqat HTTPS yoki localhost orqali ishlaydi.')
              : localized(uiLocale, 'Microphone permission is blocked. Use the lock icon in the address bar and set Microphone to Allow.', 'Доступ к микрофону заблокирован. Нажмите на значок замка в адресной строке и разрешите доступ к микрофону.', 'Mikrofonga ruxsat bloklangan. Manzil satridagi qulf belgisidan Microphone → Allow ni tanlang.')
      setVoiceError(detail)
      voiceTurnRef.current = false
      setVoiceState('idle')
      return
    }

    setVoiceState('listening')
    recordedRef.current = []
    if (typeof MediaRecorder !== 'undefined' && meterRef.current?.stream) {
      try { const chunks: Blob[] = []; recordedRef.current = chunks; const recorder = new MediaRecorder(meterRef.current.stream); recorderRef.current = recorder; recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }; recorder.start(250) } catch { recorderRef.current = null }
    }
    if (recognition.supported && !recognition.start() && !recorderRef.current) {
      voiceTurnRef.current = false
      stopListeningMeter()
      setVoiceState('idle')
    }
  }, [uiLocale, recognition, setVoiceState, startListeningMeter, stopLevelPulse, stopListeningMeter])

  const stopVoice = useCallback(async () => {
    if (stoppingVoiceRef.current) return
    const run = voiceRunRef.current
    stoppingVoiceRef.current = true
    let recorded: Blob | null = null
    const recorder = recorderRef.current; recorderRef.current = null
    if (recorder && recorder.state !== 'inactive') {
      recorded = await new Promise<Blob>(resolve => { recorder.onstop = () => resolve(new Blob(recordedRef.current, { type: recorder.mimeType })); recorder.stop() })
    }
    stopListeningMeter()
    stopLevelPulse()
    setVoiceState('thinking')
    // Wait for SpeechRecognition.onend: Chrome emits the final phrase after stop().
    let transcript = (await recognition.stop()).trim()
    if (run !== voiceRunRef.current || useAuthStore.getState().user?.id !== user?.id) return
    if (recorded?.size) {
      try { transcript = await transcribeAnswer(recorded, undefined, { language: conversationLanguage.selection, lastReliableLanguage: conversationLanguage.lastReliable }, user?.id) }
      catch { /* Retain the browser's actual transcript if server ASR is unavailable. */ }
    }
    if (run !== voiceRunRef.current) return
    if (inspectLanguage(transcript).status === 'unsupported') { voiceTurnRef.current = false; setVoiceError(languageClarification(voiceLang)); setVoiceState('idle'); return }
    if (voiceTurnRef.current && transcript) {
      voiceTurnRef.current = false
      void send({ text: transcript, speak: true })
    } else {
      voiceTurnRef.current = false
      setVoiceState('idle')
      if (!recognition.error) {
        setVoiceError(localized(uiLocale, 'No speech was detected. Try again and speak a little closer to the microphone.', 'Речь не обнаружена. Говорите ближе к микрофону и повторите попытку.', 'Ovoz aniqlanmadi. Mikrofonga yaqinroq gapirib, yana urinib ko‘ring.'))
      }
    }
    stoppingVoiceRef.current = false
  }, [uiLocale, recognition, send, setVoiceState, stopLevelPulse, stopListeningMeter])

  useEffect(() => {
    if (!recognition.error || recorderRef.current) return
    voiceRunRef.current++
    voiceTurnRef.current = false
    setVoiceError(localized(uiLocale, 'Voice recognition failed. Please try again.', 'Не удалось распознать речь. Повторите попытку.', 'Ovozni aniqlab bo‘lmadi. Qayta urinib ko‘ring.'))
    setVoiceState('idle')
    stopListeningMeter()
    stopLevelPulse()
  }, [recognition.error, uiLocale, setVoiceState, stopLevelPulse, stopListeningMeter])

  // Keep the silence-detector pointed at the latest stopVoice.
  useEffect(() => {
    autoStopRef.current = stopVoice
  }, [stopVoice])

  const stopSpeaking = useCallback(() => {
    cancelSpeech()
    cancelCoachAudio()
    useAiAssistantStore.getState().setVoicePresentation(null)
    stopLevelPulse()
    setVoiceState('idle')
  }, [setVoiceState, stopLevelPulse])

  const cancelVoice = useCallback(() => {
    heldVoiceRef.current = false
    const recorder = recorderRef.current; recorderRef.current = null
    if (recorder && recorder.state !== 'inactive') { recorder.ondataavailable = null; recorder.stop() }
    recordedRef.current = []
    voiceRunRef.current++
    voiceTurnRef.current = false
    voiceOutputVersionRef.current = null
    stoppingVoiceRef.current = true
    cancelSpeech()
    cancelCoachAudio()
    useAiAssistantStore.getState().setVoicePresentation(null)
    stopListeningMeter()
    stopLevelPulse()
    recognition.abort()
    recognition.reset()
    setVoiceError(null)
    setVoiceState('idle')
  }, [recognition.abort, recognition.reset, setVoiceState, stopLevelPulse, stopListeningMeter])

  const ownsVoice = useCallback(() => voiceTurnRef.current || meterRef.current !== null ||
    (voiceOutputVersionRef.current !== null && voiceOutputVersionRef.current === coachAudioVersion()), [])
  const cancelVoiceRef = useRef(cancelVoice)
  cancelVoiceRef.current = cancelVoice
  useEffect(() => {
    const cancelOwnedVoice = () => { if (ownsVoice()) cancelVoiceRef.current() }
    const unsubscribe = useAiAssistantStore.subscribe((state, previous) => {
      if ((surface === 'talk' && previous.talkOpen && !state.talkOpen) ||
          (surface === 'floating' && previous.isOpen && !state.isOpen) ||
          (surface !== 'talk' && !previous.isExamModeActive && state.isExamModeActive)) {
        cancelOwnedVoice()
        recognition.reset()
        setVoiceError(null)
      }
    })
    window.addEventListener('pagehide', cancelOwnedVoice)
    return () => {
      unsubscribe()
      window.removeEventListener('pagehide', cancelOwnedVoice)
      cancelOwnedVoice()
      // Invalidate pending permission even if no stream has arrived yet.
      voiceRunRef.current++
      stopListeningMeter()
      recognition.abort()
      stopLevelPulse()
    }
  }, [ownsVoice, recognition.abort, recognition.reset, stopLevelPulse, stopListeningMeter, surface])

  const previousVoicePath = useRef(location.pathname)
  useEffect(() => {
    if (previousVoicePath.current !== location.pathname) {
      if (ownsVoice()) cancelVoiceRef.current()
      if (surface === 'talk') useAiAssistantStore.getState().closeTalk()
      previousVoicePath.current = location.pathname
    }
  }, [location.pathname, ownsVoice, surface])

  // ── Images ─────────────────────────────────────────────────────────────────
  const addImages = useCallback(async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'))
    for (const file of list.slice(0, 4)) {
      try {
        // Reuse the avatar compressor but keep more detail for screenshots.
        const dataUrl = await compressImageToDataUrl(file, { size: 1024, quality: 0.8 })
        setImages((prev) => [...prev, dataUrl].slice(0, 4))
      } catch {
        setError(localized(uiLocale, 'That image could not be read. Try a different one.', 'Не удалось прочитать изображение. Попробуйте другое.', 'Rasmni o‘qib bo‘lmadi. Boshqa rasmni sinab ko‘ring.'))
      }
    }
  }, [setError, uiLocale])

  const removeImage = useCallback((index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index))
  }, [])

  const clear = useCallback(() => {
    cancelVoice()
    setImages([])
    setPendingActions([])
    setVoiceError(null)
    void createNewChat()
  }, [cancelVoice, createNewChat])

  const approveAction = useCallback((id: string) => {
    const current = useAiAssistantStore.getState().pendingActions
    const pending = current.find((item) => item.id === id)
    if (pending) dispatchAction(pending.action)
    setPendingActions(current.filter((item) => item.id !== id))
  }, [dispatchAction])

  const dismissAction = useCallback((id: string) => {
    setPendingActions(useAiAssistantStore.getState().pendingActions.filter((item) => item.id !== id))
  }, [])

  const acceptCoachResult = useCallback((response: import('@/services/geminiAI').GeminiChatResponse) => {
    receiveNovaToolResults(response.toolResults, navigate)
    if (response.savedMemories?.length) upsertStoredMemories(ownerKey, response.savedMemories)
    if (response.persistenceWarnings?.length) setError(localized(uiLocale, 'Some notes were not saved. Review your memory before retrying.', 'Часть заметок не сохранена. Проверьте память перед повтором.', 'Ayrim qaydlar saqlanmadi. Qayta urinishdan oldin xotirani tekshiring.'))
    setPendingActions(response.actions.map((action) => ({ id: createId(), action, label: describeAction(action, uiLocale) })))
  }, [ownerKey, setPendingActions, setError, uiLocale, upsertStoredMemories])

  const cancelSend = useCallback(() => { if (activeChatRequest?.owner === ownerKey) activeChatRequest.controller.abort('user') }, [ownerKey])
  const previousOwnerRef = useRef(ownerKey)
  useEffect(() => {
    if (previousOwnerRef.current !== ownerKey) {
      cancelVoice()
      useAiAssistantStore.getState().endChatSession(previousOwnerRef.current)
      cancelCoachAudio()
      previousOwnerRef.current = ownerKey
      setPendingActions([])
      setError(null)
    }
    if (activeChatRequest && activeChatRequest.owner !== ownerKey) {
      activeChatRequest.controller.abort('account_changed')
    }
  }, [cancelVoice, ownerKey, setPendingActions, setError])

  return {
    conversationLanguage,
    user,
    hasPremium,
    chatThreads,
    activeThread,
    activeThreadId,
    threadsLoading,
    threadsLoaded,
    memories,
    messages,
    isSending,
    error: error ? localizedNotices.get(error)?.[uiLocale] ?? error : null,
    draft,
    setDraft,
    images,
    addImages,
    removeImage,
    send,
    cancelSend,
    acceptCoachResult,
    clear,
    createNewChat,
    selectChat,
    renameChat,
    deleteChat,
    forgetMemory,
    editMemory,
    preferredLocale,
    preferredName,
    activeWorkspace,
    workspace,
    coachPreferences,
    pendingActions,
    approveAction,
    dismissAction,
    // voice
    voiceState,
    voiceLevel,
    voiceLang,
    setVoiceLang,
    voiceSupported: recognition.supported || typeof MediaRecorder !== 'undefined',
    beginPushToTalk: () => { heldVoiceRef.current = true; cancelCoachAudio(); void startVoice(true) },
    endPushToTalk: (cancel = false) => { heldVoiceRef.current = false; if (cancel) cancelVoice(); else window.setTimeout(() => void stopVoice(), 220) },
    voiceError: voiceError ? localizedNotices.get(voiceError)?.[uiLocale] ?? voiceError : null,
    canReplayVoice: canRetryCoachAudio(),
    retryVoiceReply: () => { setVoiceError(null); retryCoachAudio() },
    ttsSupported,
    isListening: recognition.listening,
    interimTranscript: recognition.interimTranscript,
    startVoice,
    stopVoice,
    stopSpeaking,
    cancelVoice,
  }
}

export type AiTutorController = ReturnType<typeof useAiTutor>
