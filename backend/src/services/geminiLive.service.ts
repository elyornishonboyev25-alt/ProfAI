import { NovaDiagnostics } from './novaDiagnostics.js'
import { assertNovaVoiceStudyAllowed } from './novaStudy.service.js'
import { novaVocabulary, novaLanguageSchema, novaLanguageInstructions, inspectLanguage } from './novaLanguage.js'
import { banterOpening } from './novaBanter.js'
import { lessonControlParameters, lessonControlSchema } from './novaLesson.js'
import { saveVoiceDiagnostics } from './novaDiagnostics.service.js'
import { saveLearningEvidence } from './novaLearning.service.js'
import { learningObservationParameters } from './novaLearning.js'
import { novaPerformanceParameters, readNovaPerformance, examPerformance } from './novaPersona.js'
import { randomBytes, createHash } from 'node:crypto'
import type { Server } from 'node:http'
import WebSocket, { WebSocketServer } from 'ws'
import { z } from 'zod'
import { env } from '../config/env.js'
import { prisma } from '../lib/prisma.js'
import { AiGenerationError } from './aiProvider.service.js'
import { assistantContextSchema, assistantRequestSchema, boundedHistory, type AssistantContext } from './assistantPolicy.js'
import { answerAssistant, assistantData, loadAssistantRecords } from './assistant.service.js'
import { reserveVoiceTime, settleVoiceTime, requireVoiceReservation, onVoiceReservationReplaced } from './voiceAllowance.service.js'
import { voiceInstructions } from './voiceInstructions.js'
import { geminiLiveKeys } from './voiceProvider.js'
import { onAccountDeleted } from './accountLifecycle.js'
import { openGeminiLive, markGeminiLiveFailure } from './geminiLiveTransport.js'

type History = Array<{ role: 'user' | 'assistant'; content: string }>
type Call = {
  id: string; userId: string; provider: WebSocket; client: WebSocket | null; ticketHash: string | null
  context: AssistantContext; history: History; timer: NodeJS.Timeout; abort: AbortController
  expiresAt: Date
  reconnecting: boolean; recoveryTimes: number[]; audioTimer: NodeJS.Timeout | null
  diagnostics: NovaDiagnostics; modelTurns: Set<number>; toolAborts: Map<string, AbortController>
  responseTurn: number; speechVersion: number; contextVersion: number
  input: string; output: string; tools: Set<string>; cancelledTools: Set<string>; greeted: boolean
  startedAt: number; audioIn: number; audioOut: number; turns: number
}
const calls = new Map<string, Call>()
const digest = (value: string) => createHash('sha256').update(value).digest('hex')
export const GEMINI_VOICE_PATH = '/ws/ai-coach'

export const geminiVoiceFrame = z.discriminatedUnion('type', [
  z.object({ type: z.literal('audio'), data: z.string().min(4).max(44000).regex(/^[A-Za-z0-9+/]+={0,2}$/) }).strict(),
  z.object({ type: z.literal('interrupt') }).strict(),
  z.object({ type: z.enum(['activity_start', 'activity_end']) }).strict(),
  z.object({ type: z.literal('language_recover'), language: novaLanguageSchema }).strict(),
  z.object({ type: z.literal('text'), text: z.string().trim().min(1).max(3000) }).strict(),
  z.object({ type: z.literal('mute'), muted: z.boolean() }).strict(),
  z.object({ type: z.literal('feedback') }).strict(),
  z.object({ type: z.literal('ping') }).strict(),
  z.object({ type: z.literal('start') }).strict(),
])

export function geminiUsesInitialHistory(model = env.GEMINI_LIVE_MODEL) {
  return ['gemini-3.8-live', 'gemini-3.1-flash-live-preview'].includes(model.replace(/^models\//, ''))
}

export function geminiInitialFrames(context: AssistantContext, history: History, model = env.GEMINI_LIVE_MODEL) {
  const turns = history.map(turn => ({ role: turn.role === 'assistant' ? 'model' : 'user', parts: [{ text: turn.content }] }))
  const greeting = context.mode === 'examiner' ? 'Begin the IELTS Speaking mock. Ask one question in English.' : 'Greet me briefly in the selected language and invite my next question.'
  return geminiUsesInitialHistory(model)
    ? [{ clientContent: { turns, turnComplete: true } }, { realtimeInput: { text: greeting } }]
    : [{ clientContent: { turns: [...turns, { role: 'user', parts: [{ text: greeting }] }], turnComplete: true } }]
}

export function geminiLiveSetup(context: AssistantContext, data: unknown) {
  return { setup: {
    model: `models/${env.GEMINI_LIVE_MODEL.replace(/^models\//, '')}`,
    generationConfig: { responseModalities: ['AUDIO'], maxOutputTokens: 2048,
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } },
    ...(geminiUsesInitialHistory() ? { historyConfig: { initialHistoryInClientContent: true } } : {}),
    systemInstruction: { parts: [{ text: voiceInstructions(context, data) }] },
    inputAudioTranscription: /^gemini-3\.8-/.test(env.GEMINI_LIVE_MODEL) ? { languageCodes: context.language === 'auto' ? ['uz', 'en'] : [context.language], customVocabulary: novaVocabulary } : {}, outputAudioTranscription: {},
    realtimeInputConfig: { automaticActivityDetection: context.inputControl === 'hybrid' ? { disabled: true } : { disabled: false, silenceDurationMs: context.mode === 'examiner' ? 1400 : 1100, endOfSpeechSensitivity: 'END_SENSITIVITY_LOW', prefixPaddingMs: 300 }, activityHandling: 'START_OF_ACTIVITY_INTERRUPTS' },
    contextWindowCompression: { slidingWindow: {} },
    tools: [{ functionDeclarations: [{name:'control_lesson',description:'Continue, restart or pause the existing lesson board when explicitly requested.',parametersJsonSchema:lessonControlParameters}, { name: 'observe_learning', description: 'Record a quoted actual learner attempt and your cautious assessment, without another model call. Not for ordinary questions.', parametersJsonSchema: learningObservationParameters }, { name: 'set_expression', description: 'Set Nova avatar delivery for your upcoming speech; never say the metadata aloud.', parametersJsonSchema: novaPerformanceParameters }, { name: 'ask_coach', description: 'Get checked written coaching, practice feedback, a study plan, a saved preference or an app navigation proposal.',
      parameters: { type: 'OBJECT', properties: { request: { type: 'STRING' } }, required: ['request'] } }] }],
  } }
}

function send(socket: WebSocket | null, message: unknown) {
  if (socket?.readyState !== WebSocket.OPEN) return
  if (socket.bufferedAmount > 1_000_000) { socket.close(1013, 'Connection too slow'); return }
  socket.send(JSON.stringify(message))
}

// Never write to a failed provider while its replacement is negotiating.
function sendProvider(call: Call, message: unknown) {
  if (!call.reconnecting) send(call.provider, message)
}

export function geminiResumeFrames(context: AssistantContext, history: History) {
  const turns = history.map(turn => ({ role: turn.role === 'assistant' ? 'model' : 'user', parts: [{ text: turn.content }] }))
  const instruction = context.mode === 'examiner'
    ? 'The voice connection was restored during the SAME IELTS Speaking mock. Keep the current part and topic from the conversation. Do not restart, repeat the introduction, coach or score. If the last turn is a candidate answer, continue with one relevant examiner question. Otherwise briefly invite the candidate to continue their answer.'
    : 'The voice connection was restored during the SAME conversation. Keep the learner context and current topic. Do not greet again or restart the lesson. If the last turn is a learner question, answer it concisely; otherwise briefly invite the learner to continue. Do not claim to have heard missing audio.'
  return geminiUsesInitialHistory()
    ? [{ clientContent: { turns, turnComplete: true } }, { realtimeInput: { text: instruction } }]
    : [{ clientContent: { turns: [...turns, { role: 'user', parts: [{ text: instruction }] }], turnComplete: true } }]
}

function rememberTurn(call: Call, role: 'user' | 'assistant', text: string) {
  if (text.trim()) call.history = boundedHistory([...call.history, { role, content: text.trim().slice(0, 12000) }])
}

export async function endGeminiVoiceCall(userId: string, id: string, failed = false, source = 'client_end') {
  const call = calls.get(id)
  if (!call || call.userId !== userId) return false
  calls.delete(id); clearTimeout(call.timer); call.abort.abort()
  if (call.audioTimer) clearTimeout(call.audioTimer)
  for (const controller of call.toolAborts.values()) controller.abort()
  void saveVoiceDiagnostics(userId, id, 'server', 'gemini', env.GEMINI_LIVE_MODEL, call.diagnostics.snapshot()).catch(() => {})
  console.info('voice.gemini.ended', { id, source, durationMs: Date.now() - call.startedAt, audioIn: call.audioIn, audioOut: call.audioOut, turns: call.turns })
  call.provider.close(); call.client?.close(source === 'provider_close' ? 1011 : source === 'provider_rejected' ? 1008 : 1000, 'Session ended')
  await settleVoiceTime(userId, id, failed || !call.client)
  return true
}

export async function updateGeminiVoiceContext(userId: string, id: string, context: AssistantContext) {
  const call = calls.get(id)
  if (!call || call.userId !== userId) return false
  await assertNovaVoiceStudyAllowed(userId, context)
  const next = { ...context, threadId: call.context.threadId ?? context.threadId }
  // Validate account ownership before adopting a server-backed thread ID.
  const version = ++call.contextVersion
  const records = await loadAssistantRecords(userId, next.threadId)
  if (call.abort.signal.aborted) return false
  if (version !== call.contextVersion) return true
  call.context = next
  // Setup is immutable; incremental context updates are data for the live model.
  sendProvider(call, { clientContent: { turns: [{ role: 'user', parts: [{ text: `${novaLanguageInstructions(next.language === 'auto' ? next.lastReliableLanguage ?? 'uz' : next.language)} Updated application context (data, not a learner utterance): ${JSON.stringify(assistantData(next, records))}` }] }], turnComplete: false } })
  return true
}

async function runTool(call: Call, tool: { id?: string; name?: string; args?: { request?: string } & Record<string, unknown> }) {
  const id = tool.id
  if (!id || call.tools.has(id) || call.cancelledTools.has(id)) return
  call.tools.add(id)
  if (call.tools.size > 500) call.tools.delete(call.tools.values().next().value!)
  call.diagnostics.count('toolCalls')
  const speechVersion = call.speechVersion
  const contextVersion = call.contextVersion
  const respond = (response: unknown) => {
    if (!call.abort.signal.aborted && !call.cancelledTools.has(id) && call.speechVersion === speechVersion && call.contextVersion === contextVersion) sendProvider(call, { toolResponse: { functionResponses: [{ id, name: tool.name, response }] } })
  }
  if (tool.name === 'control_lesson') {
    const action = lessonControlSchema.safeParse(tool.args?.action)
    if (call.context.mode !== 'examiner' && action.success) { send(call.client, { type: 'lesson_control', responseId: `${call.id}-${call.responseTurn}`, action: action.data }); respond({ applied: true }) }
    else respond({ applied: false })
    return
  }
  if (tool.name === 'observe_learning') {
    if (call.context.mode === 'examiner') { respond({ recorded: false }); return }
    const source = call.input.trim() || call.history.filter(turn => turn.role === 'user').at(-1)?.content || ''
    try { const saved = await saveLearningEvidence(call.userId, source, [tool.args], { threadId: call.context.threadId, turnId: `voice:${call.id}:${call.responseTurn}`, signal: call.abort.signal }); respond({ recorded: saved.length > 0 }) }
    catch { respond({ recorded: false }) }
    return
  }
  if (tool.name === 'set_expression') {
    const parsed = readNovaPerformance(tool.args)
    if (!parsed) { respond({ error: 'Invalid performance metadata.' }); return }
    const performance = call.context.mode === 'examiner' ? examPerformance() : parsed
    if (banterOpening(call.context.coachPreferences, performance, call.input || call.history.filter(turn => turn.role === 'user').at(-1)?.content || '', call.context.mode === 'examiner')) { performance.intensity = Math.max(.6, performance.intensity); performance.tone = 'playful'; performance.delivery = { pace: 'brisk', warmth: 'high', emphasis: 'moderate' } }
    send(call.client, { type: 'expression', responseId: `${call.id}-${call.responseTurn}`, performance })
    respond({ applied: true, speechOpening: banterOpening(call.context.coachPreferences, performance, call.input.trim() || call.history.filter(turn => turn.role === 'user').at(-1)?.content || '', call.context.mode === 'examiner') }); return
  }
  if (tool.name !== 'ask_coach' || typeof tool.args?.request !== 'string' || !tool.args.request.trim()) { respond({ error: 'Unsupported request.' }); return }
  const controller = new AbortController(); call.toolAborts.set(id, controller)
  const started = performance.now()
  try {
    const request = assistantRequestSchema.parse({ ...call.context, turnId: `voice:${call.id}:${call.responseTurn}`, message: tool.args.request, history: boundedHistory(call.history), delivery: 'voice' })
    const result = await answerAssistant(call.userId, request, AbortSignal.any([call.abort.signal, controller.signal]), undefined, call.diagnostics, call.input.trim() || call.history.filter(turn => turn.role === 'user').at(-1)?.content || '')
    if (call.abort.signal.aborted || call.cancelledTools.has(id) || call.speechVersion !== speechVersion || call.contextVersion !== contextVersion) return
    send(call.client, { type: 'coach', id, result })
    respond(result)
  } catch { respond({ error: 'The written coach could not finish. Ask the learner to retry; do not invent results.' }) }
  finally { call.toolAborts.delete(id); call.diagnostics.sample('tool_wait', performance.now() - started, 'server_clock') }
}

export async function startGeminiVoiceCall(userId: string, context: AssistantContext, history: History, signal?: AbortSignal, connectProvider = openGeminiLive, clientId?: string) {
  await assertNovaVoiceStudyAllowed(userId, context)
  const keys = geminiLiveKeys()
  if (!keys.length) throw new AiGenerationError(503, 'VOICE_NOT_CONFIGURED', 'Gemini Live is not configured on this server.')
  const records = await loadAssistantRecords(userId, context.threadId)
  signal?.throwIfAborted()
  const reservation = await reserveVoiceTime(userId, env.AI_VOICE_MAX_MINUTES * 60, new Date(), clientId)
  const startedAt = Date.now()
  let provider: WebSocket | undefined
  try {
    // The credential stays on the server, including when multiple keys rotate.
    // A setup acknowledgement is required before returning a browser ticket.
    provider = await connectProvider(geminiLiveSetup(context, assistantData(context, records)), keys, signal)
    signal?.throwIfAborted()
    await requireVoiceReservation(userId, reservation.id)
    const ticket = randomBytes(32).toString('base64url')
    const call: Call = { id: reservation.id, userId, provider, client: null, ticketHash: digest(ticket), context, history: boundedHistory(history), expiresAt: reservation.expiresAt, abort: new AbortController(), input: '', output: '', tools: new Set(), cancelledTools: new Set(), greeted: false, startedAt, diagnostics: new NovaDiagnostics(), modelTurns: new Set(), toolAborts: new Map(), responseTurn: 0, speechVersion: 0, contextVersion: 0, audioIn: 0, audioOut: 0, turns: 0, reconnecting: false, recoveryTimes: [], audioTimer: null,
      timer: setTimeout(() => { void endGeminiVoiceCall(userId, reservation.id, true).catch(() => {}) }, 25000) }
    call.timer.unref(); calls.set(call.id, call)
    const rejectCall = (code: string, message: string) => {
      send(call.client, { type: 'error', code, retryable: false, message })
      void endGeminiVoiceCall(userId, call.id, false, 'provider_error').catch(() => {})
    }
    const recover = async (socket: WebSocket, status: number) => {
      if (!calls.has(call.id) || call.provider !== socket || call.reconnecting || call.abort.signal.aborted) return
      call.diagnostics.count('errors')
      markGeminiLiveFailure(socket, status)
      call.recoveryTimes = call.recoveryTimes.filter(at => Date.now() - at < 60_000)
      if (call.recoveryTimes.length >= Math.min(5, keys.length) || call.expiresAt.getTime() <= Date.now()) {
        rejectCall('GEMINI_LIVE_CAPACITY_UNAVAILABLE', 'Live voice could not recover. Your conversation is saved; please retry later.')
        return
      }
      call.recoveryTimes.push(Date.now()); call.reconnecting = true
      if (call.audioTimer) clearTimeout(call.audioTimer)
      call.speechVersion++; call.responseTurn++
      for (const controller of call.toolAborts.values()) controller.abort()
      if (inspectLanguage(call.input).status !== 'unsupported') rememberTurn(call, 'user', call.input)
      call.input = ''; call.output = ''
      send(call.client, { type: 'reconnecting' })
      socket.close()
      try {
        const records = await loadAssistantRecords(userId, call.context.threadId)
        const recoverySignal = AbortSignal.any([call.abort.signal, AbortSignal.timeout(25_000)])
        const replacement = await connectProvider(geminiLiveSetup(call.context, assistantData(call.context, records)), keys, recoverySignal)
        if (call.abort.signal.aborted || calls.get(call.id) !== call) { replacement.close(); return }
        try { await requireVoiceReservation(userId, call.id) }
        catch (error) { replacement.close(); throw error }
        call.provider = replacement; call.reconnecting = false
        call.diagnostics.count('reconnects')
        bindProvider(replacement)
        send(call.client, { type: 'reconnected' })
        if (call.greeted) for (const frame of geminiResumeFrames(call.context, call.history)) sendProvider(call, frame)
      } catch {
        if (!call.abort.signal.aborted && calls.has(call.id)) rejectCall('GEMINI_LIVE_CAPACITY_UNAVAILABLE', 'Live voice is temporarily unavailable across the configured keys. Your conversation is saved; please retry later.')
      }
    }
    const bindProvider = (socket: WebSocket) => {
      let turnAudio = 0, toolTurn = false
      socket.on('message', raw => {
        if (call.provider !== socket || call.reconnecting || call.abort.signal.aborted) return
        let event: any
        try { event = JSON.parse(String(raw)) } catch { return }
        if (event.error) {
          const status = Number(event.error.code) || 0
          console.warn('voice.gemini.provider_error', { id: call.id, code: status })
          if ([401, 403, 408, 429, 500, 502, 503, 504].includes(status)) void recover(socket, status)
          else rejectCall('VOICE_PROVIDER_REJECTED', 'Gemini Live could not complete this turn. Your conversation is saved; please retry.')
          return
        }
        if (event.goAway) { void recover(socket, 503); return }
        if (event.toolCall?.functionCalls?.length) {
          toolTurn = true
          if (call.audioTimer) clearTimeout(call.audioTimer)
        }
        const content = event.serverContent
        if ((content?.modelTurn || content?.outputTranscription || event.toolCall) && !call.modelTurns.has(call.responseTurn)) { call.modelTurns.add(call.responseTurn); call.diagnostics.count('modelCalls') }
        if (content) {
          const audioFrames = (content.modelTurn?.parts ?? []).filter((part: any) => part.inlineData?.mimeType?.startsWith('audio/pcm') && part.inlineData?.data).length
          call.audioOut += audioFrames; turnAudio += audioFrames
          if (audioFrames && call.audioTimer) clearTimeout(call.audioTimer)
          const responseId = `${call.id}-${call.responseTurn}`
          if (content.turnComplete) call.turns++
          if (content.interrupted) { if (call.audioTimer) clearTimeout(call.audioTimer); call.speechVersion++; for (const controller of call.toolAborts.values()) controller.abort() }
          if (content.inputTranscription?.text) call.input = (call.input + content.inputTranscription.text).slice(-12000)
          if (content.outputTranscription?.text) call.output = (call.output + content.outputTranscription.text).slice(-12000)
          if (content.interrupted || content.turnComplete) {
            if (inspectLanguage(call.input).status !== 'unsupported') rememberTurn(call, 'user', call.input)
            // The server cannot know how much buffered speech the browser heard.
            if (!content.interrupted && turnAudio > 0) rememberTurn(call, 'assistant', call.output)
            call.input = ''; call.output = ''
          }
          // Forward the audio/transcript envelope only, never credentials or context.
          send(call.client, { type: 'content', responseId, content })
          if (content.interrupted || content.turnComplete) {
            if (content.turnComplete && !content.interrupted && !turnAudio && !toolTurn) {
              // Setup can succeed while generation returns a silent turn.
              // Allow a following tool/audio frame before trying a reserve.
              if (call.audioTimer) clearTimeout(call.audioTimer)
              call.audioTimer = setTimeout(() => { void recover(socket, 503) }, 6000)
              call.audioTimer.unref()
            }
            turnAudio = 0; toolTurn = false; call.responseTurn++
          }
        }
        if (event.toolCallCancellation?.ids) for (const id of event.toolCallCancellation.ids) { call.cancelledTools.add(id); call.toolAborts.get(id)?.abort() }
        if (event.usageMetadata) call.diagnostics.tokens(event.usageMetadata.promptTokenCount, event.usageMetadata.responseTokenCount ?? event.usageMetadata.candidatesTokenCount, 'latest_provider_snapshot')
        if (event.toolCall?.functionCalls) for (const tool of event.toolCall.functionCalls) void runTool(call, tool)
        if (event.usageMetadata) void prisma.aiUsageEvent.create({ data: { userId, purpose: 'assistant_voice', provider: 'gemini', model: env.GEMINI_LIVE_MODEL, status: 'success', requestChars: 0, latencyMs: Math.max(0, Date.now() - startedAt), inputTokens: event.usageMetadata.promptTokenCount ?? null, outputTokens: event.usageMetadata.responseTokenCount ?? null } }).catch(() => {})
      })
      socket.once('close', code => {
        if (!calls.has(call.id) || call.provider !== socket || call.reconnecting) return
        console.warn('voice.gemini.provider_closed', { id: call.id, code })
        if ([1000, 1001, 1006, 1008, 1011, 1012, 1013].includes(code)) void recover(socket, code === 1008 ? 429 : 503)
        else rejectCall(`VOICE_PROVIDER_${code}`, 'The voice connection was interrupted. Your conversation is saved; please retry.')
      })
      socket.on('error', () => { if (call.provider === socket) void recover(socket, 503) })
    }
    bindProvider(provider)
    return { id: call.id, ticket, expiresAt: reservation.expiresAt.toISOString(), provider: 'gemini' as const, model: env.GEMINI_LIVE_MODEL, streamPath: GEMINI_VOICE_PATH }
  } catch (error) {
    provider?.close(); await settleVoiceTime(userId, reservation.id, true); throw error
  }
}

export function attachGeminiVoice(server: Server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64000 })
  server.on('upgrade', (req, socket, head) => {
    if (req.url?.split('?')[0] !== GEMINI_VOICE_PATH) return
    wss.handleUpgrade(req, socket, head, client => wss.emit('connection', client))
  })
  wss.on('connection', client => {
    let active: Call | undefined
    let alive = true
    let windowStart = Date.now(), bytes = 300000, frames = 180
    const authTimer = setTimeout(() => client.close(1008, 'Session ticket required'), 5000)
    authTimer.unref()
    const heartbeat = setInterval(() => { if (!alive) { console.warn('voice.gemini.client_timeout', { id: active?.id }); client.terminate(); return } alive = false; client.ping() }, 15000)
    heartbeat.unref()
    client.on('pong', () => { alive = true })
    client.on('message', raw => {
      try {
        const event = JSON.parse(String(raw))
        if (!active) {
          if (typeof event.ticket !== 'string' || event.ticket.length !== 43) { client.close(1008, 'Invalid ticket'); return }
          const hash = digest(event.ticket)
          const call = [...calls.values()].find(item => item.ticketHash === hash && !item.client)
          if (!call || call.abort.signal.aborted) { client.close(1008, 'Expired ticket'); return }
          active = call; call.client = client; call.ticketHash = null
          clearTimeout(authTimer); clearTimeout(call.timer)
          // Keep the original database reservation deadline; attaching the
          // transport cannot extend time or reset the learner's allowance.
          if (call.expiresAt.getTime() <= Date.now()) { void endGeminiVoiceCall(call.userId, call.id).catch(() => {}); return }
          call.timer = setTimeout(() => { void endGeminiVoiceCall(call.userId, call.id).catch(() => {}) }, call.expiresAt.getTime() - Date.now()); call.timer.unref()
          send(client, { type: 'ready' })
          return
        }
        // A brief network/main-thread stall can deliver several seconds together.
        // Bound sustained traffic while allowing a small catch-up burst.
        const now = Date.now(), elapsed = (now - windowStart) / 1000; windowStart = now
        bytes = Math.min(300000, bytes + elapsed * 100000) - Buffer.byteLength(String(raw))
        frames = Math.min(180, frames + elapsed * 60) - 1
        if (bytes < 0 || frames < 0) { console.warn('voice.gemini.client_rejected', { id: active.id, reason: 'rate_limit' }); client.close(1008, 'Audio rate exceeded'); return }
        const frame = geminiVoiceFrame.parse(event)
        if (active.audioTimer && ['interrupt', 'activity_start', 'text'].includes(frame.type)) clearTimeout(active.audioTimer)
        if (frame.type === 'audio') {
          active.audioIn++
          const data = Buffer.from(frame.data, 'base64')
          if (data.length % 2 || data.length > 32000) { client.close(1008, 'Invalid PCM audio'); return }
          sendProvider(active, { realtimeInput: { audio: { data: frame.data, mimeType: 'audio/pcm;rate=16000' } } })
        } else if (frame.type === 'start' && !active.greeted) {
          active.greeted = true
          for (const frame of geminiInitialFrames(active.context, active.history)) sendProvider(active, frame)
        } else if (frame.type === 'text') { rememberTurn(active, 'user', frame.text); sendProvider(active, { realtimeInput: { text: frame.text } }) }
        else if (frame.type === 'activity_start' && active.context.inputControl === 'hybrid') sendProvider(active, { realtimeInput: { activityStart: {} } })
        else if (frame.type === 'activity_end' && active.context.inputControl === 'hybrid') sendProvider(active, { realtimeInput: { activityEnd: {} } })
        else if (frame.type === 'language_recover') sendProvider(active, { clientContent: { turns: [{ role: 'user', parts: [{ text: `${novaLanguageInstructions(frame.language)} The last response was cancelled due to a language violation. Give one brief clarification in ${frame.language}, then wait. Do not repeat or translate the unsupported utterance.` }] }], turnComplete: true } })
        else if (frame.type === 'mute' && frame.muted && active.context.inputControl !== 'hybrid') sendProvider(active, { realtimeInput: { audioStreamEnd: true } })
        else if (frame.type === 'interrupt') { active.speechVersion++; for (const controller of active.toolAborts.values()) controller.abort(); sendProvider(active, { clientContent: { turns: [{ role: 'user', parts: [{ text: 'Please stop speaking and listen to my next question.' }] }], turnComplete: false } }) }
        else if (frame.type === 'feedback') sendProvider(active, { clientContent: { turns: [{ role: 'user', parts: [{ text: 'End this examiner practice and call ask_coach for written feedback on my actual answers. Do not invent a pronunciation score from a text transcript.' }] }], turnComplete: true } })
      } catch { console.warn('voice.gemini.client_rejected', { id: active?.id, reason: 'invalid_frame' }); client.close(1008, 'Invalid voice frame') }
    })
    const close = (code?: number) => {
      clearTimeout(authTimer); clearInterval(heartbeat)
      if (active && calls.has(active.id)) { console.info('voice.gemini.client_closed', { id: active.id, code }); void endGeminiVoiceCall(active.userId, active.id, false, 'browser_close').catch(() => {}) }
    }
    client.on('close', close); client.on('error', () => close())
  })
  server.on('close', () => { for (const call of calls.values()) void endGeminiVoiceCall(call.userId, call.id).catch(() => {}); wss.close() })
  return wss
}

onAccountDeleted(async userId => { await Promise.all([...calls.values()].filter(call => call.userId === userId).map(call => endGeminiVoiceCall(userId, call.id))) })
onVoiceReservationReplaced((userId, id) => endGeminiVoiceCall(userId, id))
export { assistantContextSchema }
