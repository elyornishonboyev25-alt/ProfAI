import test from 'node:test'
import assert from 'node:assert/strict'
import { issueTelegramCode, consumeTelegramCode } from '../src/utils/telegramLogin.ts'

function database() {
  const rows = new Map()
  const authVerificationCode = {
    async create({ data }) {
      rows.set(data.id, data)
    },
    async findUnique({ where }) {
      return rows.get(where.id)
    },
    async deleteMany({ where }) {
      let count = 0
      for (const [id, row] of rows) {
        if (row.purpose !== where.purpose) continue
        if (
          where.OR
            ? row.email === where.OR[0].email || row.expiresAt <= where.OR[1].expiresAt.lte
            : id === where.id && row.expiresAt > where.expiresAt.gt && !row.consumedAt
        ) {
          rows.delete(id)
          count++
        }
      }
      return { count }
    },
  }
  return { rows, authVerificationCode }
}
test('the code identifies the private chat, can be redeemed only once and is never stored in plaintext', async () => {
  const db = database()
  const code = await issueTelegramCode(db, '1234567')
  assert.match(code, /^[A-F0-9]{12}$/)
  assert.ok(!JSON.stringify([...db.rows.values()]).includes(code))
  const claims = await Promise.all([
    consumeTelegramCode(db, code.toLowerCase()),
    consumeTelegramCode(db, code),
  ])
  assert.deepEqual(claims.sort(), ['1234567', null])
})
test('rejects replaced and expired codes without invalidating other users', async () => {
  const db = database()
  const old = await issueTelegramCode(db, '111')
  const other = await issueTelegramCode(db, '222')
  const fresh = await issueTelegramCode(db, '111')
  assert.equal(await consumeTelegramCode(db, old), null)
  assert.equal(await consumeTelegramCode(db, other), '222')
  for (const row of db.rows.values()) row.expiresAt = new Date(0)
  assert.equal(await consumeTelegramCode(db, fresh), null)
})
