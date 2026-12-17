import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

test('partner migration enforces invoice uniqueness, money bounds and deletion-safe financial history in Postgres', async () => {
  const db = new PGlite()
  try {
    await db.exec(`CREATE TABLE "User" ("id" TEXT PRIMARY KEY);
      CREATE TABLE "PaymentRequest" ("id" TEXT PRIMARY KEY, "userId" TEXT REFERENCES "User"("id") ON DELETE CASCADE,
        "status" TEXT NOT NULL DEFAULT 'PENDING', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
      INSERT INTO "User" VALUES ('partner'), ('buyer');
      INSERT INTO "PaymentRequest" ("id", "userId") VALUES ('invoice', 'buyer');`)
    await db.exec(await readFile(new URL('../prisma/migrations/20261216090000_affiliate_partners/migration.sql', import.meta.url), 'utf8'))
    await db.exec(`INSERT INTO "AffiliatePartner" ("id", "email", "code", "userId") VALUES ('p', 'partner@gmail.com', 'PARTNERABCDEF123456', 'partner');
      INSERT INTO "AffiliateReferral" ("userId", "partnerId") VALUES ('buyer', 'p');
      INSERT INTO "AffiliateCommission" ("id", "partnerId", "paymentId", "plan", "currency", "paidAmountMinor", "commissionMinor")
      VALUES ('commission', 'p', 'invoice', 'PRO_1', 'UZS', 8000000, 1600000);`)
    await assert.rejects(db.exec(`INSERT INTO "AffiliateCommission" ("id", "partnerId", "paymentId", "plan", "currency", "paidAmountMinor", "commissionMinor")
      VALUES ('duplicate', 'p', 'invoice', 'PRO_1', 'UZS', 8000000, 1600000)`), /unique/i)
    await assert.rejects(db.exec(`UPDATE "AffiliateCommission" SET "commissionMinor" = 9000000`), /check/i)
    await db.exec(`DELETE FROM "User" WHERE "id" = 'buyer'`)
    assert.equal((await db.query('SELECT * FROM "AffiliateReferral"')).rows.length, 0)
    const { rows } = await db.query('SELECT "paymentId", "commissionMinor", "payoutStatus", "paidAt" FROM "AffiliateCommission"')
    assert.deepEqual(rows, [{ paymentId: null, commissionMinor: 1600000, payoutStatus: 'WAITING_SETUP', paidAt: null }])
    await db.exec(`DELETE FROM "AffiliatePartner" WHERE "id" = 'p'`)
    assert.equal((await db.query('SELECT * FROM "AffiliateCommission"')).rows.length, 0)
  } finally { await db.close() }
})
