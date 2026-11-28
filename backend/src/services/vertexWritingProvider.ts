import { GoogleAuth } from 'google-auth-library'
import { env } from '../config/env.js'
import type { GenerateAiTextInput } from './aiProvider.service.js'
import { CLAUDE_WRITING_MODEL, ClaudeWritingError as VertexWritingError, requestClaudeWriting, type ClaudeWritingRequest } from './claudeWritingProtocol.js'

export const VERTEX_WRITING_MODEL = CLAUDE_WRITING_MODEL
export { VertexWritingError }

let cachedAuth: { project: string; credentialsJson: string; auth: GoogleAuth } | undefined

function getAuth() {
  const project = env.VERTEX_WRITING_PROJECT_ID
  const credentialsJson = env.VERTEX_WRITING_CREDENTIALS_JSON.trim()
  if (cachedAuth?.project === project && cachedAuth.credentialsJson === credentialsJson) return cachedAuth.auth

  let credentials
  if (credentialsJson) {
    // This optional hosting secret accepts service-account credentials only.
    // Workload Identity Federation and credential files use standard ADC instead.
    try {
      const parsed = JSON.parse(credentialsJson)
      if (parsed?.type !== 'service_account' || typeof parsed.client_email !== 'string' || typeof parsed.private_key !== 'string') {
        throw new Error('Invalid credential type')
      }
      credentials = { type: 'service_account', client_email: parsed.client_email, private_key: parsed.private_key }
    } catch {
      throw new VertexWritingError('VERTEX_WRITING_AUTH')
    }
  }
  const auth = new GoogleAuth({ projectId: project, scopes: ['https://www.googleapis.com/auth/cloud-platform'], credentials })
  cachedAuth = { project, credentialsJson, auth }
  return auth
}

async function authenticate(url: string, signal?: AbortSignal) {
  const getHeaders = async () => (await getAuth().getClient()).getRequestHeaders(url)
  if (!signal) return getHeaders()
  signal.throwIfAborted()
  let abort: () => void = () => {}
  const cancelled = new Promise<never>((_resolve, reject) => {
    abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    if (signal.aborted) abort()
  })
  try { return await Promise.race([getHeaders(), cancelled]) }
  finally { signal.removeEventListener('abort', abort) }
}

export async function requestVertexWriting(input: GenerateAiTextInput, request: ClaudeWritingRequest) {
  if (input.purpose !== 'writing_evaluation' || input.audio?.length) throw new VertexWritingError('VERTEX_WRITING_UNSUPPORTED')
  if (!env.VERTEX_WRITING_PROJECT_ID) throw new VertexWritingError('VERTEX_WRITING_NOT_CONFIGURED')
  input.signal?.throwIfAborted()

  const location = env.VERTEX_WRITING_LOCATION
  const host = location === 'global' ? 'aiplatform.googleapis.com'
    : location === 'us' ? 'aiplatform.us.rep.googleapis.com' : 'aiplatform.eu.rep.googleapis.com'
  const url = `https://${host}/v1/projects/${encodeURIComponent(env.VERTEX_WRITING_PROJECT_ID)}/locations/${location}/publishers/anthropic/models/${VERTEX_WRITING_MODEL}:rawPredict`
  let headers
  try {
    headers = await authenticate(url, input.signal)
  } catch {
    input.signal?.throwIfAborted()
    throw new VertexWritingError('VERTEX_WRITING_AUTH')
  }
  input.signal?.throwIfAborted()

  return requestClaudeWriting(input, request, {
    url, headers: { ...headers }, errorPrefix: 'VERTEX_WRITING', vertex: true,
  })
}
