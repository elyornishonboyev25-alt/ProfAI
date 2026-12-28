import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import express from 'express'

Object.assign(process.env, { NODE_ENV: 'test', DATABASE_URL: 'postgresql://test:test@localhost:1/test',
  ACCESS_TOKEN_SECRET: 'classroom-test-access-secret-only', REFRESH_TOKEN_SECRET: 'classroom-test-refresh-secret-only',
  TELEGRAM_BOT_TOKEN: ' 1234:test\n', TELEGRAM_WEBHOOK_SECRET: 'classroom-hook-secret', RESEND_API_KEY: 'test-email',
  AUTOMATED_BILLING_ENABLED: 'true', CLICK_SERVICE_ID: 'service', CLICK_MERCHANT_ID: 'merchant', CLICK_SECRET_KEY: 'click-test-secret' })
const models = ['botTeacher', 'botClass', 'botEnrollment', 'botSession', 'botOrder', 'botOrderItem', 'botCheckoutIntent', 'botEmailVerification', 'wheelSpin', 'user', 'learningCenter', 'learningCenterMember', 'learningCenterGroup', 'learningCenterGroupMember', 'paymentRequest', 'telegramChat', 'telegramLink']
let db, messages, emails, counter, testRate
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
    update: async ({ where, data, include }) => { const row = find(where); assert.ok(row, model); update(row, data); return view(model, row, include) },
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
  if (String(url).includes('cbu.uz')) { const [y, m, d] = new Date().toISOString().slice(0, 10).split('-'); return Response.json([{ Ccy: 'USD', Nominal: '1', Rate: testRate, Date: `${d}.${m}.${y}` }]) }
  const data = JSON.parse(options.body)
  if (String(url).includes('api.resend.com')) { emails.push(data); return Response.json({ id: 'email' }) }
  if (String(url).includes('api.telegram.org')) { messages.push(data); return Response.json({ ok: true, result: {} }) }
  return realFetch(url, options)
}
const core = await import('../dist/services/botClassroom.service.js')
const orders = await import('../dist/services/botOrders.service.js')
const bot = await import('../dist/services/botClassroomBot.js')
const { handleUpdate, announceSpin } = await import('../dist/services/telegram.service.js')
const { requestBotEmailVerification, verifyBotEmailCode } = await import('../dist/services/botEmailVerification.service.js')
const { clickSignature } = await import('../dist/services/paymentProviders.service.js')
const { paymentCallbacks } = await import('../dist/routes/paymentCallbacks.routes.js')
const { wheelRoutes } = await import('../dist/routes/telegram.routes.js')
const { env } = await import('../dist/config/env.js')
const { call: telegramCall } = await import('../dist/services/telegramApi.js')
const { priceBotItems, parseBotRate } = await import('../dist/services/botQuote.service.js')
const { botInvoiceMessages } = await import('../dist/services/botInvoicePresentation.js')
beforeEach(() => { db = Object.fromEntries(models.map(model => [model, []])); messages = []; emails = []; counter = 0; testRate = '12000'; env.AUTOMATED_BILLING_ENABLED = true })
async function classroom() { await core.setBotTeacherEmail('100', 'teacher@gmail.com'); return core.createBotClass('100', 'IELTS December') }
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
test('unpaid class links cancel after five minutes and release the wheel for a new invoice', async () => {
  const c = await classroom(); await student(c)
  db.wheelSpin.push({ id: 'spin-expiry', telegramId: '100', percent: 20, usedAt: null, expiresAt: new Date(Date.now() + 3600000) })
  const order = await orders.createBotOrder(c.id, '100')
  assert.ok(order.expiresAt.getTime() - order.createdAt.getTime() <= 5 * 60000)
  const old = db.botOrder.find(o => o.id === order.id)
  old.createdAt = new Date(Date.now() - 5 * 60000)
  const request = { merchant_trans_id: order.id, click_trans_id: 'expired', amount: String(order.amountUzs), action: '0', error: 0 }
  assert.equal((await orders.processBotClick(request)).error, -9)
  assert.equal(old.status, 'CANCELED')
  const fresh = await orders.createBotOrder(c.id, '100')
  assert.notEqual(fresh.id, old.id); assert.equal(fresh.discountPercent, 20)
  assert.equal(db.wheelSpin[0].usedAt, null)
  await orders.processBotClick({ ...request, merchant_trans_id: fresh.id, click_trans_id: 'prepared', amount: String(fresh.amountUzs) })
  const active = db.botOrder.find(o => o.id === fresh.id)
  active.createdAt = new Date(Date.now() - 10 * 60000); active.expiresAt = new Date(Date.now() - 1)
  assert.equal((await orders.processBotClick({ ...request, merchant_trans_id: fresh.id, click_trans_id: 'prepared', amount: String(fresh.amountUzs), action: '1', merchant_prepare_id: fresh.id })).error, 0)
  assert.equal(active.status, 'PAID')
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
test('the start menu offers lifetime group access and never sends vocabulary', async () => {
  await handleUpdate({ update_id: 1, message: { chat: { id: 200, type: 'private' }, from: { id: 200, language_code: 'uz' }, text: '/start' } })
  assert.ok(messages.at(-1).reply_markup.inline_keyboard.flat().some(b => b.callback_data === 'grp:start'))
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

test('teacher verifies Gmail before any class or invitation exists, then creates the named class', async () => {
  const user = { id: 100 }
  await bot.handleClassCallback('100', user, 'c:new', 'uz')
  assert.equal(db.botSession[0].step, 'TEACHER_EMAIL')
  await assert.rejects(core.createBotClass('100', 'Cannot bypass verification'), e => e.code === 'TEACHER_EMAIL_REQUIRED')
  await bot.handleClassText('100', user, 'teacher@gmail.com', 'uz')
  assert.equal(db.botClass.length, 0)
  assert.ok(!messages.some(m => m.text.includes('?start=cls_')))
  const code = emails[0].text.match(/Verification code: (\d{6})/)[1]
  await assert.rejects(bot.handleClassText('100', user, '000000', 'uz'), e => e.code === 'EMAIL_CODE_INVALID')
  assert.equal(db.botTeacher.length, 0)
  await bot.handleClassText('100', user, code, 'uz')
  assert.equal(db.botTeacher[0].email, 'teacher@gmail.com')
  assert.equal(db.botSession[0].step, 'CLASS_NAME'); assert.equal(db.botClass.length, 0)
  await bot.handleClassText('100', user, 'IELTS Evening', 'uz')
  assert.equal(db.botClass[0].ownerEmail, 'teacher@gmail.com')
  assert.equal(db.botEnrollment[0].isTeacher, true)
  assert.ok(messages.at(-1).text.includes('?start=cls_'))
  await bot.handleClassCallback('100', user, 'c:new', 'uz')
  assert.equal(db.botSession[0].step, 'CLASS_NAME'); assert.equal(emails.length, 1)
})

test('an old class-name session cannot bypass teacher verification', async () => {
  db.botSession.push({ chatId: '100', step: 'CLASS_NAME', expiresAt: new Date(Date.now() + 60000) })
  await bot.handleClassText('100', { id: 100 }, 'Old flow', 'uz')
  assert.equal(db.botClass.length, 0); assert.equal(db.botSession[0].step, 'TEACHER_EMAIL')
})

test('UZS line prices use the full percentage and decimal rate before rounding, and totals sum exactly', () => {
  const rate = { rate: '12021.82', nominal: '1', date: '2026-12-03', fetchedAt: '2026-12-03T07:00:00Z' }
  const result = priceBotItems([{ amountUsd: 999 }, { amountUsd: 499 }, { amountUsd: 499 }], 15, rate)
  assert.deepEqual(result.items.map(i => i.baseAmountUzs), [120098, 59989, 59989])
  assert.deepEqual(result.items.map(i => i.amountUzs), [102083, 50991, 50991])
  assert.equal(result.quote.amountUzs, 204065); assert.equal(result.quote.savingsUzs, 36011)
  assert.equal(priceBotItems([{ amountUsd: 499 }], 15, { ...rate, rate: '120218.2', nominal: '10' }).items[0].amountUzs, 50991)
  for (const percent of [0, 5, 10, 15, 20, 25, 50]) for (const count of [1, 2, 8, 200]) {
    const priced = priceBotItems(Array.from({ length: count }, () => ({ amountUsd: 499 })), percent, rate)
    assert.equal(priced.quote.amountUzs, priced.items.reduce((sum, i) => sum + i.amountUzs, 0))
    assert.equal(priced.quote.savingsUzs + priced.quote.amountUzs, priced.quote.subtotalUzs)
  }
})

test('official rates reject invalid, future and stale data rather than estimating', () => {
  const now = Date.parse('2026-12-03T07:00:00Z')
  const row = { Ccy: 'USD', Rate: '12021.82', Nominal: '1', Date: '03.12.2026' }
  assert.equal(parseBotRate([row], now).rate, '12021.82')
  for (const patch of [{ Date: '04.12.2026' }, { Date: '20.11.2026' }, { Date: '31.11.2026' }, { Rate: 'NaN' }, { Rate: '-1' }, { Nominal: '0' }, { Ccy: 'EUR' }]) assert.throws(() => parseBotRate([{ ...row, ...patch }], now))
})

test('an invoice preview has UZS prices but no Click URL; checkout keeps its exact displayed rate and amount', async () => {
  const c = await classroom(); await student(c); testRate = '12021.82'
  db.wheelSpin.push({ id: 'spin', telegramId: '100', percent: 15, usedAt: null, expiresAt: new Date(Date.now() + 600000) })
  await bot.showInvoice('100', c.id, 'uz')
  const quote = db.botOrder[0]
  assert.equal(quote.status, 'QUOTED')
  assert.ok(messages.every(m => !JSON.stringify(m.reply_markup ?? {}).includes('my.click.uz')))
  assert.ok(messages.at(-1).reply_markup.inline_keyboard.flat().some(b => b.callback_data === `c:checkout:${quote.id}`))
  assert.ok(!db.wheelSpin[0].usedAt)
  const total = quote.amountUzs; testRate = '13000'
  const checkout = await orders.createBotOrder(c.id, '100', quote.id)
  assert.equal(checkout.status, 'PENDING'); assert.equal(checkout.amountUzs, total)
  assert.equal(checkout.quote.rate, '12021.82')
  assert.equal(new URL(orders.botClickUrl(checkout)).searchParams.get('amount'), `${total}.00`)
  const result = await orders.processBotClick({ merchant_trans_id: checkout.id, amount: String(total), click_trans_id: 'paid', action: '0', error: 0 })
  assert.equal(result.error, 0)
})

test('invoice formatting lists teacher first, separated students, every discount price, and a bounded exact total', async () => {
  const c = await classroom(); await student(c); await student(c, 'second@gmail.com', '300'); testRate = '12021.82'
  db.wheelSpin.push({ id: 'spin', telegramId: '100', percent: 15, usedAt: null, expiresAt: new Date(Date.now() + 600000) })
  const quote = await orders.quoteBotOrder(c.id, '100')
  for (const lang of ['uz', 'ru', 'en']) {
    const parts = botInvoiceMessages(quote, 'IELTS <Evening>', lang); const text = parts.join('\n')
    assert.ok(text.indexOf('teacher@gmail.com') < text.indexOf('student@gmail.com'))
    assert.ok(text.includes('\n\n\n<b>👥'))
    assert.equal((text.match(/<s>/g) ?? []).length, 3)
    assert.ok(text.includes('102 083') && text.includes('50 991') && text.includes('204 065'))
    assert.ok(text.includes('&lt;Evening&gt;')); assert.ok(!text.includes('$'))
    assert.ok(parts.every(p => p.length <= 4096))
  }
})

test('expired, superseded or changed-roster quotes cannot silently generate a different payment amount', async () => {
  const c = await classroom(); await student(c)
  const old = await orders.quoteBotOrder(c.id, '100')
  const current = await orders.quoteBotOrder(c.id, '100')
  await assert.rejects(orders.createBotOrder(c.id, '100', old.id), e => e.code === 'QUOTE_EXPIRED')
  await assert.rejects(orders.createBotOrder(c.id, '999', current.id), e => e.code === 'ORDER_NOT_FOUND')
  await student(c, 'late@gmail.com', '300')
  await assert.rejects(orders.createBotOrder(c.id, '100', current.id), e => e.code === 'QUOTE_CHANGED')
  const fresh = await orders.quoteBotOrder(c.id, '100'); db.botOrder.find(o => o.id === fresh.id).expiresAt = new Date(Date.now() - 1)
  await assert.rejects(orders.createBotOrder(c.id, '100', fresh.id), e => e.code === 'QUOTE_EXPIRED')
})

test('rate outages do not produce an estimated invoice and do not break an already requested checkout', async () => {
  const c = await classroom(); await student(c)
  const savedFetch = globalThis.fetch
  try {
    globalThis.fetch = async () => new Response('unavailable', { status: 503 })
    await assert.rejects(orders.quoteBotOrder(c.id, '100'), e => e.code === 'RATE_UNAVAILABLE')
    assert.equal(db.botOrder.length, 0)
    globalThis.fetch = savedFetch
    const checkout = await orders.createBotOrder(c.id, '100')
    globalThis.fetch = async () => { throw new Error('network unavailable') }
    assert.equal((await orders.quoteBotOrder(c.id, '100')).id, checkout.id)
  } finally { globalThis.fetch = savedFetch }
})

test('a preview cannot receive a payment and Click amounts must match to the tiyin', async () => {
  const c = await classroom(); await student(c); const quote = await orders.quoteBotOrder(c.id, '100')
  const p = { merchant_trans_id: quote.id, amount: String(quote.amountUzs), click_trans_id: 'strict-money', action: '0', error: 0 }
  assert.equal((await orders.processBotClick(p)).error, -9)
  await orders.createBotOrder(c.id, '100', quote.id)
  for (const amount of [`${quote.amountUzs}.001`, `${quote.amountUzs}.01`, 'NaN', '-1', '1e5']) assert.equal((await orders.processBotClick({ ...p, amount })).error, -2)
  assert.equal((await orders.processBotClick({ ...p, amount: `${quote.amountUzs}.00` })).error, 0)
})

test('a 200-student invoice is split into bounded messages without losing any Gmail or line amount', async () => {
  const c = await classroom()
  for (let i = 0; i < 200; i++) await student(c, `student${i}@gmail.com`, String(200 + i))
  const quote = await orders.quoteBotOrder(c.id, '100')
  const parts = botInvoiceMessages(quote, c.name, 'uz')
  assert.ok(parts.length > 2); assert.ok(parts.every(p => p.length <= 4096))
  const text = parts.join('\n')
  for (let i = 0; i < 200; i++) assert.equal(text.split(`student${i}@gmail.com`).length, 2)
  assert.equal(quote.amountUzs, quote.items.reduce((sum, item) => sum + item.amountUzs, 0))
})

test('an empty classroom explains the next action instead of showing an unusable payment screen', async () => {
  const c = await classroom(); await bot.showInvoice('100', c.id, 'uz')
  assert.equal(db.botOrder.length, 0)
  assert.ok(messages.at(-1).text.includes('Avval o‘quvchilarni'))
  assert.ok(messages.at(-1).reply_markup.inline_keyboard.flat().some(b => b.callback_data === `c:view:${c.id}`))
})

test('class plan menus keep official UZS prices while personal purchases open the website', async () => {
  const c = await classroom()
  await bot.handleClassCallback('100', { id: 100 }, `c:plans:${c.id}`, 'uz')
  await bot.handleClassText('200', { id: 200 }, '/premium', 'uz')
  for (const message of messages) {
    assert.ok(!message.text.includes('$'))
    assert.ok(!JSON.stringify(message.reply_markup).includes('$'))
  }
  assert.ok(messages.some(m => JSON.stringify(m.reply_markup).includes('59 880 so‘m')))
  assert.ok(messages.at(-1).reply_markup.inline_keyboard.flat().some(b => b.url?.endsWith('/premium')))
  assert.ok(!messages.some(m => JSON.stringify(m.reply_markup).includes('c:personal:')))
  assert.equal(db.botOrder.length, 0)
})

test('personal purchase entry points and old buttons offer the wheel and website without creating orders', async () => {
  for (const lang of ['uz', 'ru', 'en']) {
    await bot.handleClassText('200', { id: 200 }, '/premium', lang)
    await bot.showInvoice('200', null, lang)
    for (const callback of ['c:personal:PRO', 'c:personal:MAX', 'c:invoice:personal', 'c:pay:personal']) {
      await bot.handleClassCallback('200', { id: 200 }, callback, lang)
    }
    for (const message of messages) {
      const buttons = message.reply_markup.inline_keyboard.flat()
      assert.ok(buttons.some(b => b.url?.endsWith('/premium')))
      assert.ok(buttons.some(b => b.url?.endsWith('/account')))
      assert.ok(buttons.some(b => b.web_app?.url.endsWith('/spin')))
      assert.ok(!buttons.some(b => b.url?.includes('my.click.uz') || b.callback_data?.startsWith('c:checkout:')))
    }
    messages = []
  }
  assert.equal(db.botOrder.length, 0); assert.equal(db.botEnrollment.length, 0); assert.equal(db.botSession.length, 0)
  await tx.botSession.create({ data: { chatId: '200', step: 'PERSONAL_EMAIL', reference: 'PRO', expiresAt: new Date(Date.now() + 60000) } })
  await bot.handleClassText('200', { id: 200 }, 'personal@gmail.com', 'uz')
  assert.equal(db.botEnrollment.length, 0); assert.equal(emails.length, 0); assert.equal(db.botSession.length, 0)
  await handleUpdate({ update_id: 1, message: { chat: { id: 200, type: 'private' }, from: { id: 200 }, text: '/start personal' } })
  assert.ok(messages.at(-1).reply_markup.inline_keyboard.flat().some(b => b.url?.endsWith('/premium')))
})

test('the service rejects new personal bot quotes and orders even when Click is unavailable', async () => {
  for (const enabled of [true, false]) {
    env.AUTOMATED_BILLING_ENABLED = enabled
    await assert.rejects(orders.quoteBotOrder(null, '200'), e => e.code === 'PERSONAL_CHECKOUT_ON_WEBSITE')
    await assert.rejects(orders.createBotOrder(null, '200'), e => e.code === 'PERSONAL_CHECKOUT_ON_WEBSITE')
  }
  assert.equal(db.botOrder.length, 0); assert.equal(db.botCheckoutIntent.length, 0)
})

test('legacy personal quotes, payment screens and deferred link requests cannot offer a new Click link', async () => {
  const legacy = await tx.botOrder.create({ data: { id: 'bot_legacy', classId: null, payerTelegramId: '200', status: 'QUOTED', amountUzs: 71880,
    expiresAt: new Date(Date.now() + 60000), items: { create: [] } } })
  await bot.handleClassCallback('200', { id: 200 }, `c:checkout:${legacy.id}`, 'uz')
  await bot.showOrder('200', legacy.id, 'uz')
  assert.equal(db.botOrder[0].status, 'QUOTED')
  await tx.botCheckoutIntent.create({ data: { id: 'personal:200', classId: null, payerTelegramId: '200', notifiedAt: null } })
  await orders.retryBotOrderNotifications()
  assert.equal(db.botOrder.length, 1)
  assert.ok(messages.every(message => !JSON.stringify(message.reply_markup).includes('my.click.uz')))
  db.botOrder[0].status = 'PENDING'
  assert.equal((await orders.processBotClick({ merchant_trans_id: legacy.id, click_trans_id: 'legacy', amount: '71880', action: '0', error: 0 })).error, -9)
  assert.equal(db.botOrder[0].preparedAt, null)
})

test('wheel prize messages send personal buyers to the website and class buyers back to their class invoice', async () => {
  await announceSpin('200', 25, new Date(Date.now() + 60000))
  const personal = messages.at(-1).reply_markup.inline_keyboard.flat()
  assert.ok(personal.some(b => b.url?.endsWith('/premium')))
  assert.ok(!JSON.stringify(personal).includes('start=personal'))
  await announceSpin('100', 25, new Date(Date.now() + 60000), 'class-test')
  assert.equal(messages.at(-1).reply_markup.inline_keyboard[0][0].callback_data, 'c:invoice:class-test')
})

test('an already prepared legacy personal payment can finish exactly once after the website transition', async () => {
  const seat = await tx.botEnrollment.create({ data: { classId: null, telegramId: '200', email: 'personal@gmail.com', plan: 'PRO', status: 'APPROVED' } })
  const order = await tx.botOrder.create({ data: { id: 'bot_prepared', classId: null, payerTelegramId: '200', status: 'PROCESSING', amountUzs: 71880,
    providerId: 'CLICK:legacy-prepared', preparedAt: new Date(), expiresAt: new Date(Date.now() - 60000),
    items: { create: [{ enrollmentId: seat.id, email: seat.email, plan: 'PRO', amountUsd: 599, isTeacher: false, amountUzs: 71880, baseAmountUzs: 71880 }] } } })
  const complete = { merchant_trans_id: order.id, merchant_prepare_id: order.id, click_trans_id: 'legacy-prepared', amount: '71880.00', action: '1', error: 0 }
  assert.equal((await orders.processBotClick(complete)).error, 0)
  const until = db.botEnrollment[0].paidUntil.getTime()
  assert.equal((await orders.processBotClick(complete)).error, 0)
  assert.equal(db.botEnrollment[0].paidUntil.getTime(), until)
  assert.equal(db.botOrder[0].status, 'PAID')
})

test('a personal bot wheel prize reaches only its linked website account while valid and unused', async () => {
  const { activeDiscount } = await import('../dist/services/wheel.service.js')
  await tx.telegramLink.create({ data: { userId: 'website-user', chatId: '200' } })
  db.wheelSpin.push({ id: 'personal-wheel', userId: null, telegramId: '200', percent: 25, usedAt: null, expiresAt: new Date(Date.now() + 60000) })
  assert.equal((await activeDiscount('website-user')).discount.percent, 25)
  assert.equal((await activeDiscount('another-user')).discount, null)
  db.wheelSpin[0].usedAt = new Date()
  assert.equal((await activeDiscount('website-user')).discount, null)
  db.wheelSpin[0].usedAt = null; db.wheelSpin[0].expiresAt = new Date(Date.now() - 1)
  assert.equal((await activeDiscount('website-user')).discount, null)
})

test('class wheel HTTP state and draw reject students before reading or drawing prizes', async () => {
  const c = await classroom()
  const launch = id => {
    const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id, language_code: 'uz' }) })
    const check = [...p.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => `${key}=${value}`).join('\n')
    const key = crypto.createHmac('sha256', 'WebAppData').update(env.TELEGRAM_BOT_TOKEN).digest()
    p.set('hash', crypto.createHmac('sha256', key).update(check).digest('hex'))
    return p.toString()
  }
  const app = express(); app.use(express.json()); app.use(wheelRoutes)
  app.use((error, _req, res, _next) => res.status(500).json({ message: error.message }))
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  try {
    for (const path of ['/state', '/spin']) {
      const response = await realFetch(`http://127.0.0.1:${server.address().port}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ initData: launch(200), classId: c.id }) })
      assert.equal(response.status, 403)
    }
    const own = await realFetch(`http://127.0.0.1:${server.address().port}/state`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ initData: launch(100), classId: c.id }) })
    assert.equal(own.status, 200); assert.equal((await own.json()).spin, null)
    assert.equal(db.wheelSpin.length, 0)
  } finally { await new Promise(resolve => server.close(resolve)) }
})
