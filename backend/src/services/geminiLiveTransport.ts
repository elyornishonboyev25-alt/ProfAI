import WebSocket from 'ws'
import { AiGenerationError } from './aiProvider.service.js'
import { geminiKeyPool } from './geminiKeyPool.js'

const endpoint = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent'
type OpenSocket = (url: string, options: WebSocket.ClientOptions) => WebSocket
const credentials = new WeakMap<WebSocket, { key: string; model: string }>()

/** Internal only: quarantine the credential owning an interrupted stream. */
export function markGeminiLiveFailure(socket: WebSocket, status: number) {
  const credential = credentials.get(socket)
  if (credential) geminiKeyPool.failed(credential.key, credential.model, { status, retryAfterMs: status >= 500 ? 60_000 : 0 })
}

/** Exercise generation and PCM input, not just the provider's setup acknowledgement. */
export function verifyGeminiLiveAudio(socket: WebSocket, signal: AbortSignal, initialHistory = false) {
  return new Promise<{ audioFrames: number; turns: number }>((resolve, reject) => {
    let audioFrames = 0, turns = 0, turnAudio = 0, silentTurns = 0, done = false
    const finish = (error?: Error) => {
      if (done) return
      done = true
      clearInterval(pcm)
      socket.off('message', message); socket.off('close', closed); socket.off('error', failed)
      signal.removeEventListener('abort', aborted)
      if (error) reject(error); else resolve({ audioFrames, turns })
    }
    const failed = () => finish(new Error('GEMINI_AUDIO_STREAM_ERROR'))
    const closed = (code: number) => finish(Object.assign(new Error('GEMINI_AUDIO_STREAM_CLOSED'), { providerCloseCode: code }))
    const aborted = () => finish(new Error('GEMINI_AUDIO_STREAM_TIMEOUT'))
    const ask = (text: string) => socket.send(JSON.stringify(initialHistory ? { realtimeInput: { text } } : { clientContent: { turns: [{ role: 'user', parts: [{ text }] }], turnComplete: true } }))
    const message = (raw: WebSocket.RawData) => {
      try {
        const event = JSON.parse(String(raw))
        if (event.error) { finish(new Error('GEMINI_AUDIO_GENERATION_REJECTED')); return }
        if (event.toolCall?.functionCalls) socket.send(JSON.stringify({ toolResponse: { functionResponses: event.toolCall.functionCalls.map((tool: any) => ({ id: tool.id, name: tool.name, response: tool.name === 'set_expression' ? { applied: true } : { error: 'Readiness check does not execute coaching.' } })) } }))
        for (const part of event.serverContent?.modelTurn?.parts ?? []) if (part.inlineData?.mimeType?.startsWith('audio/pcm') && part.inlineData.data) { audioFrames++; turnAudio++ }
        if (event.serverContent?.turnComplete) {
          // Initial-history acknowledgement can complete without generated
          // speech. Require two audible turns rather than counting that ack.
          if (!turnAudio) { if (++silentTurns >= 3) finish(new Error('GEMINI_AUDIO_MISSING')); return }
          turnAudio = 0
          turns++
          if (turns === 1) ask('For this connection check, say only: Ready. Do not use tools.')
          else if (audioFrames) finish()
          else finish(new Error('GEMINI_AUDIO_MISSING'))
        }
      } catch { finish(new Error('GEMINI_AUDIO_INVALID_RESPONSE')) }
    }
    const pcm = setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ realtimeInput: { audio: { mimeType: 'audio/pcm;rate=16000', data: Buffer.alloc(3200).toString('base64') } } }))
    }, 100)
    socket.on('message', message); socket.once('close', closed); socket.once('error', failed)
    signal.addEventListener('abort', aborted, { once: true })
    if (signal.aborted) aborted()
    else {
      if (initialHistory) socket.send(JSON.stringify({ clientContent: { turnComplete: true } }))
      ask('For this connection check, say only: Hello. Do not use tools.')
    }
  })
}

/** Authenticate server-side and require an accepted model setup before streaming. */
export async function openGeminiLive(setup: unknown, keys: string[], signal?: AbortSignal,
  openSocket: OpenSocket = (url, options) => new WebSocket(url, options)) {
  signal?.throwIfAborted()
  const model = (setup as { setup?: { model?: string } })?.setup?.model ?? 'live'
  for (const key of geminiKeyPool.available(model, keys.slice(0, 5))) {
    if (geminiKeyPool.retryAfter(model, key)) continue
    signal?.throwIfAborted()
    const socket = openSocket(endpoint, { headers: { 'x-goog-api-key': key }, handshakeTimeout: 12000, maxPayload: 2_000_000 })
    const ready = await new Promise<boolean>(resolve => {
      let done = false
      const finish = (accepted: boolean) => {
        if (done) return
        done = true; clearTimeout(timer); signal?.removeEventListener('abort', aborted)
        socket.off('message', message); socket.off('close', closed); socket.off('error', failed); socket.off('unexpected-response', rejected)
        // ws can emit an error while a connecting socket is being closed.
        if (!accepted) { socket.on('error', () => {}); socket.close() }
        resolve(accepted)
      }
      const unavailable = (status = 503) => {
        geminiKeyPool.failed(key, model, { status, retryAfterMs: 0 }); finish(false)
      }
      const timer = setTimeout(() => unavailable(), 15000)
      const aborted = () => finish(false), closed = (code: number) => unavailable(code === 1008 ? 429 : 503), failed = () => unavailable()
      const rejected = (_request: unknown, response: { statusCode?: number; resume: () => void }) => {
        geminiKeyPool.failed(key, model, { status: response.statusCode ?? 503, retryAfterMs: 0 })
        response.resume(); finish(false)
      }
      const message = (raw: WebSocket.RawData) => {
        try {
          const event = JSON.parse(String(raw))
          if (event.setupComplete) finish(true)
          else if (event.error) {
            geminiKeyPool.failed(key, model, { status: Number(event.error.code), retryAfterMs: 0 })
            finish(false)
          }
        } catch { /* Ignore unrelated provider messages. */ }
      }
      signal?.addEventListener('abort', aborted, { once: true })
      socket.once('open', () => { if (!done) socket.send(JSON.stringify(setup)) })
      socket.on('message', message); socket.once('close', closed); socket.once('error', failed)
      socket.once('unexpected-response', rejected)
      if (signal?.aborted) aborted()
    })
    if (signal?.aborted) { socket.on('error', () => {}); socket.close(); signal.throwIfAborted() }
    if (ready) { credentials.set(socket, { key, model }); return socket }
  }
  signal?.throwIfAborted()
  throw new AiGenerationError(502, 'GEMINI_LIVE_CONNECTION_FAILED', 'Gemini 3.8 Live could not connect. Please retry; check model access and quota if this continues.')
}
