import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import vm from 'node:vm'

const bundle = await build({
  stdin: { contents: "export { useAiAssistantStore } from './src/store/aiAssistantStore'", resolveDir: process.cwd() },
  bundle: true, write: false, platform: 'node', format: 'cjs', tsconfig: 'tsconfig.json',
  define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' },
})
const chatKey = 'profai-ai-chat'
const overflowKey = `profai:store-overflow:${chatKey}`
const owner = 'user:storage-regression'
const message = { id: 'offline-message', role: 'user', content: 'Keep my unsent question.', createdAt: '2026-12-16T00:00:00.000Z', pendingSync: true }

function storage() {
  const values = new Map()
  return {
    values, blocked: false, full: false,
    getItem(key) { if (this.blocked) throw new Error('Storage denied'); return values.get(key) ?? null },
    setItem(key, value) {
      if (this.blocked) throw new Error('Storage denied')
      if (this.full) { const error = new Error('Storage quota exceeded'); error.name = 'QuotaExceededError'; throw error }
      values.set(key, value)
    },
    removeItem(key) { if (this.blocked) throw new Error('Storage denied'); values.delete(key) },
  }
}

function load(localStorage, sessionStorage = storage()) {
  const module = { exports: {} }
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module, exports: module.exports, console, setTimeout, clearTimeout,
    window: { localStorage, sessionStorage, addEventListener() {} },
  })
  return module.exports.useAiAssistantStore
}

test('a full local cache cannot crash the dock startup, and offline chat survives reload', () => {
  const local = storage(), session = storage()
  local.full = true
  let store = load(local, session)
  let id
  assert.doesNotThrow(() => { id = store.getState().ensureActiveThread(owner) })
  assert.ok(id.startsWith('local-'))
  assert.doesNotThrow(() => store.getState().pushMessage(owner, id, message))
  assert.ok(session.values.has(overflowKey), 'The independent session backup retains the pending question')

  store = load(local, session)
  assert.equal(store.getState().ensureActiveThread(owner), id)
  assert.equal(store.getState().threadsByOwner[owner][0].messages[0].content, message.content)
  assert.equal(store.getState().threadsByOwner[owner][0].messages[0].pendingSync, true)

  local.full = false
  store.getState().renameThread(owner, id, 'Recovered conversation')
  assert.equal(session.values.has(overflowKey), false, 'Successful persistence retires the overflow copy')
  store = load(local, session)
  assert.equal(store.getState().threadsByOwner[owner][0].title, 'Recovered conversation')
  assert.equal(store.getState().threadsByOwner[owner][0].messages[0].id, message.id)
})

test('migration of existing history finishes even when local storage fills up', async () => {
  const local = storage(), session = storage()
  local.values.set(chatKey, JSON.stringify({ version: 4, state: {
    threadsByOwner: { [owner]: [{ id: 'saved', title: 'Existing history', messages: [message], synced: false }] },
  } }))
  local.full = true
  const store = load(local, session)
  await store.persist.rehydrate()
  assert.equal(store.persist.hasHydrated(), true)
  assert.equal(store.getState().threadsByOwner[owner][0].messages[0].id, message.id)
  assert.doesNotThrow(() => store.getState().ensureActiveThread(owner))
  assert.ok(session.values.has(overflowKey))
})

test('denied browser stores keep page startup and live chat usable in memory', () => {
  const local = storage(), session = storage()
  local.blocked = true
  session.blocked = true
  const store = load(local, session)
  let id
  assert.doesNotThrow(() => { id = store.getState().ensureActiveThread(owner) })
  assert.doesNotThrow(() => store.getState().pushMessage(owner, id, message))
  assert.equal(store.getState().threadsByOwner[owner][0].messages[0].content, message.content)
  assert.doesNotThrow(() => store.getState().setVoiceLevel(0.5))
  assert.equal(store.getState().voiceLevel, 0.5)
})

test('healthy persistence keeps image attachments and streaming fragments out of saved history', () => {
  const local = storage(), store = load(local)
  const id = store.getState().ensureActiveThread(owner)
  store.getState().pushMessage(owner, id, { ...message, images: ['data:image/png;base64,temporary'] })
  store.getState().pushMessage(owner, id, { ...message, id: 'partial', status: 'streaming' })
  const saved = JSON.parse(local.values.get(chatKey)).state.threadsByOwner[owner][0].messages
  assert.equal(saved.length, 1)
  assert.equal(saved[0].id, message.id)
  assert.equal('images' in saved[0], false)
  assert.equal(store.getState().threadsByOwner[owner][0].messages.length, 2)
})
