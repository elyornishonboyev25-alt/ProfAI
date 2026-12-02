import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import express from 'express'

Object.assign(process.env, { NODE_ENV: 'test', DATABASE_URL: 'postgresql://test:test@localhost:1/test',
  ACCESS_TOKEN_SECRET: 'classroom-test-access-secret-only', REFRESH_TOKEN_SECRET: 'classroom-test-refresh-secret-only',
  TELEGRAM_BOT_TOKEN: ' 1234:test\n', TELEGRAM_WEBHOOK_SECRET: 'classroom-hook-secret', RESEND_API_KEY: 'test-email',
  AUTOMATED_BILLING_ENABLED: 'true', CLICK_SERVICE_ID: 'service', CLICK_MERCHANT_ID: 'merchant', CLICK_SECRET_KEY: 'click-test-secret' })
const models = ['botClass', 'botEnrollment', 'botSession', 'botOrder', 'botOrderItem', 'botCheckoutIntent', 'botEmailVerification', 'wheelSpin', 'user', 'learningCenter', 'learningCenterMember', 'learningCenterGroup', 'learningCenterGroupMember', 'paymentRequest', 'telegramChat', 'telegramLink']
let db, messages, emails, counter
function relation(model, row, key) {
  if (model === 'botOrder' && key === 'items') return db.botOrderItem.filter(i => i.orderId === row.id)
  if (model === 'botOrder' && key === 'classroom') return db.botClass.find(c => c.id === row.classId)
  if (model === 'botOrderItem' && key === 'order') return db.botOrder.find(o => o.id === row.orderId)
  if (model === 'botOrderItem' && key === 'enrollment') return db.botEnrollment.find(e => e.id === row.enrollmentId)
  if (model === 'botClass' && key === 'enrollments') return db.botEnrollment.filter(e => e.classId === row.id)
  if (model === 'botEnrollment' && key === 'classroom') return db.botClass.find(c => c.id === row.classId)
  if (model === 'learningCenter' && key === 'groups') return db.learningCenterGroup.filter(g => g.centerId === row.id)
  return row[key]
}
function matches(model, row, where = {}) {
  return Object.entries(where).every(([key, value]) => {
    if (key === 'OR') return value.some(w => matches(model, row, w))
    if (key === 'AND') return value.every(w => matches(model, row, w))
    if (key.includes('_') && value && typeof value === 'object') return matches(model, row, value)
    const actual = relation(model, row, key)
    if (value && typeof value === 'object' && !(value instanceof Date)) {
      if ('some' in value) return actual.some(r => matches(key === 'enrollments' ? 'botEnrollment' : key, r, value.some))
      if (key === 'order') return matches('botOrder', actual, value)
      return Object.entries(value).every(([op, v]) => op === 'in' ? v.includes(actual) : op === 'notIn' ? !v.includes(actual) : op === 'not' ? actual !== v :
        op === 'gt' ? actual > v : op === 'gte' ? actual >= v : op === 'lt' ? actual < v : op === 'lte' ? actual <= v : op === 'equals' ? (value.mode === 'insensitive' ? actual?.toLowerCase() === v.toLowerCase() : actual === v) : op === 'mode')
    }
    return actual === value
  })
}
function view(model, row, include) {
  if (!row) return null
  const result = { ...row }
  for (const [key, options] of Object.entries(include ?? {})) {
    const related = relation(model, row, key)
    const target = { items: 'botOrderItem', classroom: 'botClass', enrollment: 'botEnrollment', groups: 'learningCenterGroup' }[key]
    result[key] = Array.isArray(related) ? related.map(r => view(target, r, options.include)) : view(target, related, options.include)
  }
  return result
}
const tx = { $queryRaw: async () => [] }
for (const model of models) {
  const find = where => db[model].find(r => matches(model, r, where))
  const update = (row, data) => { for (const [key, value] of Object.entries(data)) row[key] = value && typeof value === 'object' && 'increment' in value ? row[key] + value.increment : value; row.updatedAt = new Date(); return { ...row } }
  tx[model] = {
    findUnique: async ({ where, include }) => view(model, find(where), include),
    findUniqueOrThrow: async args => { const row = await tx[model].findUnique(args); if (!row) throw new Error(`Missing ${model}`); return row },
    findFirst: async ({ where, include } = {}) => view(model, find(where), include),
    findMany: async ({ where, include, take, skip = 0 } = {}) => db[model].filter(r => matches(model, r, where)).slice(skip, take ? skip + take : undefined).map(r => view(model, r, include)),
    count: async ({ where } = {}) => db[model].filter(r => matches(model, r, where)).length,
    create: async ({ data, include }) => {
      const row = { id: `c${String(++counter).padStart(24, '0')}`, createdAt: new Date(), updatedAt: new Date(), ...data }
      if (model === 'botEnrollment') Object.assign(row, { classId: null, userId: null, isTeacher: false, plan: 'PRO', status: 'PENDING', startsAt: null, paidUntil: null, ...data })
      if (model === 'botClass') Object.assign(row, { plan: 'PRO', ownerEmail: null, siteCenterId: null, ...data })
      if (model === 'botEmailVerification') Object.assign(row, { attempts: 0, ...data })
      if (model === 'botCheckoutIntent') Object.assign(row, { notifiedAt: null, ...data })
      if (model === 'botOrderItem') Object.assign(row, { notifiedAt: null, ...data })
      if (model === 'botOrder') {
        Object.assign(row, { status: 'PENDING', providerId: null, preparedAt: null, paidAt: null, notifiedAt: null, payerNotifiedAt: null, ...data })
        for (const item of data.items.create) await tx.botOrderItem.create({ data: { ...item, orderId: row.id } })
        delete row.items
      }
      if (model === 'learningCenter') {
        await tx.learningCenterMember.create({ data: { ...data.members.create, status: 'ACTIVE', centerId: row.id } })
        await tx.learningCenterGroup.create({ data: { ...data.groups.create, centerId: row.id } })
        delete row.members; delete row.groups
      }
      db[model].push(row)
      return view(model, row, include)
    },
    update: async ({ where, data }) => { const row = find(where); assert.ok(row, model); return update(row, data) },
    updateMany: async ({ where, data }) => { const rows = db[model].filter(r => matches(model, r, where)); rows.forEach(r => update(r, data)); return { count: rows.length } },
    upsert: async ({ where, create, update: data }) => { const row = find(where); return row ? update(row, data) : tx[model].create({ data: create }) },
    delete: async ({ where }) => { db[model] = db[model].filter(r => !matches(model, r, where)) },
    deleteMany: async ({ where } = {}) => { const n = db[model].length; db[model] = db[model].filter(r => !matches(model, r, where)); return { count: n - db[model].length } },
  }
}
let queue = Promise.resolve()
tx.$transaction = work => { const result = queue.then(async () => { const before = structuredClone(db); try { return await work(tx) } catch (e) { db = before; throw e } }); queue = result.catch(() => {}); return result }
globalThis.prisma = tx
const realFetch = globalThis.fetch
globalThis.fetch = async (url, options) => {
  if (String(url).includes('cbu.uz')) { const [y, m, d] = new Date().toISOString().slice(0, 10).split('-'); return Response.json([{ Ccy: 'USD', Nominal: '1', Rate: '12000', Date: `${d}.${m}.${y}` }]) }
  const data = JSON.parse(options.body)
  if (String(url).includes('api.resend.com')) { emails.push(data); return Response.json({ id: 'email' }) }
  if (String(url).includes('api.telegram.org')) { messages.push(data); return Response.json({ ok: true, result: {} }) }
  return realFetch(url, options)
}
const core = await import('../dist/services/botClassroom.service.js')
const orders = await import('../dist/services/botOrders.service.js')
const bot = await import('../dist/services/botClassroomBot.js')
const { handleUpdate } = await import('../dist/services/telegram.service.js')
const { requestBotEmailVerification, verifyBotEmailCode } = await import('../dist/services/botEmailVerification.service.js')
const { clickSignature } = await import('../dist/services/paymentProviders.service.js')
const { paymentCallbacks } = await import('../dist/routes/paymentCallbacks.routes.js')
const { env } = await import('../dist/config/env.js')
const { call: telegramCall } = await import('../dist/services/telegramApi.js')
beforeEach(() => { db = Object.fromEntries(models.map(model => [model, []])); messages = []; emails = []; counter = 0; env.AUTOMATED_BILLING_ENABLED = true })
async function classroom() { const c = await core.createBotClass('100', 'IELTS December'); await core.setBotOwnerEmail(c.id, '100', 'teacher@gmail.com'); return c }
async function student(c, email = 'student@gmail.com', telegramId = '200') { const r = await core.requestBotEnrollment(c.inviteCode, telegramId, email); await core.decideBotEnrollment(r.enrollment.id, '100', true); return r.enrollment }
async function pay(order, id = 'transaction') { const base = { merchant_trans_id: order.id, click_trans_id: id, amount: String(order.amountUzs), error: 0 }; assert.equal((await orders.processBotClick({ ...base, action: '0' })).error, 0); const complete = { ...base, action: '1', merchant_prepare_id: order.id }; assert.equal((await orders.processBotClick(complete)).error, 0); return complete }

test('Telegram configuration trims pasted token whitespace', () => {
  assert.equal(env.TELEGRAM_BOT_TOKEN, '1234:test')
})

test('Telegram startup errors expose the status without exposing credentials or provider messages', async () => {
  const savedFetch = globalThis.fetch
  globalThis.fetch = async () => Response.json({ ok: false, error_code: 401, description: 'untrusted-provider-text' }, { status: 401 })
  try {
    await assert.rejects(telegramCall('getMe', {}), error => {
      assert.equal(error.status, 401)
      assert.equal(error.message, 'Telegram getMe failed (HTTP 401)')
      assert.ok(!error.message.includes(env.TELEGRAM_BOT_TOKEN))
      return true
    })
  } finally { globalThis.fetch = savedFetch }
})

test('class names and Gmail input are validated and share links do not depend on usernames', async () => {
  assert.equal(core.normalizeBotEmail(' Student@GMAIL.com '), 'student@gmail.com')
  assert.throws(() => core.normalizeBotEmail('learner@yahoo.com'))
  const c = await classroom()
  assert.match(c.inviteCode, /^[a-f0-9]{32}$/)
  await assert.rejects(core.createBotClass('100', 'IELTS December'), e => e.code === 'DUPLICATE_CLASS')
  assert.equal((await core.requestBotEnrollment(c.inviteCode, '200', 'student@gmail.com')).enrollment.status, 'PENDING')
})
test('only the teacher approves a roster; duplicate emails and cross-class replacement are rejected', async () => {
  const c = await classroom(); const pending = await core.requestBotEnrollment(c.inviteCode, '200', 'student@gmail.com')
  await assert.rejects(core.decideBotEnrollment(pending.enrollment.id, '999', true), e => e.code === 'NOT_OWNER')
  await assert.rejects(core.requestBotEnrollment(c.inviteCode, '300', 'student@gmail.com'), e => e.code === 'EMAIL_ALREADY_SUBMITTED')
  assert.equal((await core.decideBotEnrollment(pending.enrollment.id, '100', true)).changed, true)
  assert.equal((await core.decideBotEnrollment(pending.enrollment.id, '100', true)).changed, false)
})
test('a returned Gmail can be corrected by its original Telegram sender', async () => {
  const c = await classroom(); const r = await core.requestBotEnrollment(c.inviteCode, '200', 'typo@gmail.com')
  await core.decideBotEnrollment(r.enrollment.id, '100', false)
  const corrected = await core.requestBotEnrollment(c.inviteCode, '200', 'correct@gmail.com')
  assert.equal(corrected.enrollment.id, r.enrollment.id); assert.equal(corrected.enrollment.email, 'correct@gmail.com')
})
test('the teacher spins once for the whole invoice; student spins never affect the class price', async () => {
  const c = await classroom(); await student(c); await student(c, 'second@gmail.com', '300')
  db.wheelSpin.push({ id: 'teacher-spin', telegramId: '100', percent: 20, usedAt: null, expiresAt: new Date(Date.now() + 3600000) }, { id: 'student-spin', telegramId: '200', percent: 50, usedAt: null, expiresAt: new Date(Date.now() + 3600000) })
  const invoice = await core.botInvoice(c.id, '100')
  assert.equal(invoice.items.length, 3); assert.equal(invoice.subtotalUsd, 999 + 499 + 499)
  assert.equal(invoice.amountUsd, Math.round(invoice.subtotalUsd * .8)); assert.equal(invoice.discountPercent, 20)
  assert.equal(invoice.wheelSpinId, 'teacher-spin')
})
test('Click unavailable preserves the roster and does not grant Premium', async () => {
  const c = await classroom(); await student(c); env.AUTOMATED_BILLING_ENABLED = false
  await assert.rejects(orders.createBotOrder(c.id, '100'), e => e.code === 'CLICK_UNAVAILABLE')
  assert.equal(db.botCheckoutIntent.length, 1)
  assert.equal((await core.botAccessForEmail(tx, 'student@gmail.com')).length, 0); assert.equal(db.botOrder.length, 0)
})
test('requested Click links are delivered once when the provider is connected', async () => {
  const c = await classroom(); await student(c); env.AUTOMATED_BILLING_ENABLED = false
  await assert.rejects(orders.createBotOrder(c.id, '100'))
  env.AUTOMATED_BILLING_ENABLED = true
  await orders.retryBotOrderNotifications(); await orders.retryBotOrderNotifications()
  assert.equal(messages.filter(m => m.chat_id === '100' && m.reply_markup?.inline_keyboard.flat().some(b => b.url?.includes('my.click.uz'))).length, 1)
  assert.equal(db.botOrder.length, 1)
})
test('paid receipts are tracked per recipient so retries do not resend successful messages', async () => {
  const c = await classroom(); await student(c); const order = await orders.createBotOrder(c.id, '100'); await pay(order)
  await orders.notifyBotOrder(order.id); const count = messages.length; await orders.notifyBotOrder(order.id)
  assert.equal(messages.length, count); assert.ok(db.botOrder[0].notifiedAt)
})
test('one teacher payment grants every approved seat; repeat callbacks do not extend access twice', async () => {
  const c = await classroom(); await student(c); await core.requestBotEnrollment(c.inviteCode, '300', 'pending@gmail.com')
  const order = await orders.createBotOrder(c.id, '100')
  assert.equal((await orders.createBotOrder(c.id, '100')).id, order.id)
  assert.equal((await core.botAccessForEmail(tx, 'student@gmail.com')).length, 0)
  const callback = await pay(order); const expiry = db.botEnrollment.find(s => s.email === 'student@gmail.com').paidUntil.getTime()
  assert.equal((await orders.processBotClick(callback)).error, 0)
  assert.equal(db.botEnrollment.find(s => s.email === 'student@gmail.com').paidUntil.getTime(), expiry)
  assert.equal((await core.botAccessForEmail(tx, 'teacher@gmail.com'))[0].audience, 'MAX')
  assert.equal((await core.botAccessForEmail(tx, 'student@gmail.com'))[0].audience, 'PRO')
  assert.equal((await core.botAccessForEmail(tx, 'pending@gmail.com')).length, 0)
})
test('late registrations materialize the same website class and student membership', async () => {
  const c = await classroom(); await student(c); await pay(await orders.createBotOrder(c.id, '100'))
  assert.equal(db.learningCenter.length, 0)
  db.user.push({ id: 'teacher-site', email: 'teacher@gmail.com' }, { id: 'student-site', email: 'student@gmail.com' })
  await core.syncBotAccount('student-site'); await core.syncBotAccount('teacher-site')
  assert.equal(db.learningCenter.length, 1); assert.equal(db.learningCenterGroup.length, 1)
  assert.ok(db.learningCenterMember.some(m => m.userId === 'teacher-site' && m.role === 'OWNER'))
  assert.ok(db.learningCenterMember.some(m => m.userId === 'student-site' && m.role === 'STUDENT'))
  assert.equal(db.learningCenterGroupMember.length, 1)
})
test('new students get a supplemental invoice; active seats are never charged again', async () => {
  const c = await classroom(); await student(c); await pay(await orders.createBotOrder(c.id, '100'))
  await student(c, 'late@gmail.com', '300'); const invoice = await core.botInvoice(c.id, '100')
  assert.deepEqual(invoice.items.map(i => i.email), ['late@gmail.com']); assert.equal(invoice.amountUsd, 499)
})
test('replacement transfers only remaining class time, records both students, and removes old class access', async () => {
  const c = await classroom(); const old = await student(c); db.user.push({ id: 't', email: 'teacher@gmail.com' }, { id: 's', email: 'student@gmail.com' })
  await pay(await orders.createBotOrder(c.id, '100'))
  const next = await student(c, 'replacement@gmail.com', '300'); const until = db.botEnrollment.find(s => s.id === old.id).paidUntil
  await core.replaceBotEnrollment(old.id, next.id, '100')
  assert.equal((await core.botAccessForEmail(tx, old.email)).length, 0)
  assert.equal((await core.botAccessForEmail(tx, next.email))[0].expiresAt.getTime(), until.getTime())
  assert.equal(db.learningCenterMember.find(m => m.userId === 's').status, 'LEFT')
  assert.equal(db.botEnrollment.find(s => s.id === old.id).replacedBy, next.id)
})
test('payment rejects wrong totals, unprepared completion, expired invoices and conflicting transaction ids', async () => {
  const c = await classroom(); await student(c); const order = await orders.createBotOrder(c.id, '100')
  const p = { merchant_trans_id: order.id, click_trans_id: 'a', amount: String(order.amountUzs), error: 0, action: '0' }
  assert.equal((await orders.processBotClick({ ...p, amount: '1' })).error, -2)
  assert.equal((await orders.processBotClick({ ...p, action: '1', merchant_prepare_id: order.id })).error, -6)
  assert.equal((await orders.processBotClick(p)).error, 0)
  assert.equal((await orders.processBotClick({ ...p, click_trans_id: 'b' })).error, -4)
  assert.equal((await core.botAccessForEmail(tx, 'student@gmail.com')).length, 0)
})
test('a reserved teacher discount cannot be used for another class invoice', async () => {
  const c = await classroom(); await student(c)
  db.wheelSpin.push({ id: 'spin', telegramId: '100', percent: 50, usedAt: null, expiresAt: new Date(Date.now() + 600000) })
  const first = await orders.createBotOrder(c.id, '100'); assert.equal(first.discountPercent, 50)
  const second = await core.createBotClass('100', 'Second class'); await core.setBotOwnerEmail(second.id, '100', 'teacher@gmail.com'); await student(second, 'other@gmail.com', '400')
  assert.equal((await core.botInvoice(second.id, '100')).discountPercent, 0)
  await pay(first); assert.ok(db.wheelSpin[0].usedAt)
})
test('bot Gmail codes are separate from login codes, expire, and lock after five incorrect attempts', async () => {
  await requestBotEmailVerification('200', 'student@gmail.com', 'JOIN_EMAIL', 'invite')
  assert.equal(emails.length, 1); const code = emails[0].text.match(/Verification code: (\d{6})/)[1]
  await assert.rejects(verifyBotEmailCode('999', code), e => e.code === 'EMAIL_CODE_INVALID')
  for (let i = 0; i < 5; i++) await assert.rejects(verifyBotEmailCode('200', '000000'), e => e.code === 'EMAIL_CODE_INVALID')
  await assert.rejects(verifyBotEmailCode('200', code), e => e.code === 'EMAIL_CODE_INVALID')
})
test('verified email continues the original bot step and sends a student confirmation plus teacher approval buttons', async () => {
  const c = await classroom(); await bot.startClassJoin('200', c.inviteCode, 'uz')
  await bot.handleClassText('200', { id: 200 }, 'student@gmail.com', 'uz')
  assert.equal(db.botEnrollment.filter(e => !e.isTeacher).length, 0)
  const code = emails[0].text.match(/Verification code: (\d{6})/)[1]
  await bot.handleClassText('200', { id: 200 }, code, 'uz')
  assert.ok(messages.some(m => m.chat_id === '200' && m.text.includes('qabul qilindi')))
  assert.ok(messages.some(m => m.chat_id === '100' && m.reply_markup?.inline_keyboard.flat().some(b => b.callback_data?.startsWith('c:yes:'))))
  for (const message of messages) for (const button of message.reply_markup?.inline_keyboard?.flat() ?? []) if (button.callback_data) assert.ok(Buffer.byteLength(button.callback_data) <= 64)
})
test('the start menu has a persistent wheel button and never sends vocabulary', async () => {
  await handleUpdate({ update_id: 1, message: { chat: { id: 200, type: 'private' }, from: { id: 200, language_code: 'uz' }, text: '/start' } })
  assert.ok(messages.at(-1).reply_markup.keyboard.flat().some(b => b.text.includes('Spinner')))
  assert.ok(!messages.some(m => /word of the day|kun so.zi/i.test(m.text)))
})
test('Click HTTP callback verifies the signature before touching a bot order', async () => {
  const c = await classroom(); await student(c); const order = await orders.createBotOrder(c.id, '100')
  const app = express(); app.use(express.urlencoded({ extended: false })); app.use(paymentCallbacks)
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  try {
    const p = { click_trans_id: 'secure-test', merchant_trans_id: order.id, amount: String(order.amountUzs), service_id: env.CLICK_SERVICE_ID, action: '0', error: '0', sign_time: 'now', sign_string: 'invalid' }
    const call = async body => (await realFetch(`http://127.0.0.1:${server.address().port}/click`, { method: 'POST', body: new URLSearchParams(body) })).json()
    assert.equal((await call(p)).error, -1)
    assert.equal(db.botOrder[0].status, 'PENDING')
    p.sign_string = clickSignature(p); assert.equal((await call(p)).error, 0)
    assert.equal(db.botOrder[0].status, 'PROCESSING')
  } finally { await new Promise(resolve => server.close(resolve)) }
})
