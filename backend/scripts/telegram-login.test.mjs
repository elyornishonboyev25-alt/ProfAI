import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { telegramLogin, validTelegramLogin } from '../src/utils/telegramLogin.ts'

const token = 'example-bot-token'
const payload = telegramLogin.parse({
  id: 101, first_name: 'Learner', auth_date: 1800000000,
  hash: crypto.createHmac('sha256', crypto.createHash('sha256').update(token).digest())
    .update('auth_date=1800000000\nfirst_name=Learner\nid=101').digest('hex'),
})
const now = 1800000000000
test('accepts a recently signed Telegram widget identity', () => {
  assert.equal(validTelegramLogin(payload, token, now + 15000), true)
})
test('rejects stale, future, modified and unconfigured logins', () => {
  assert.equal(validTelegramLogin(payload, token, now + 301000), false)
  assert.equal(validTelegramLogin(payload, token, now - 31000), false)
  assert.equal(validTelegramLogin({ ...payload, id: 102 }, token, now), false)
  assert.equal(validTelegramLogin(payload, '', now), false)
  assert.equal(telegramLogin.safeParse({ ...payload, hash: '0' }).success, false)
})
