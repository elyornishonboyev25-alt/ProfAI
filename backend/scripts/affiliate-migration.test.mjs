import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

test('code aliases remain unique, refer to their original partner and are cleaned up with the partner', async () => {
  const db = new PGlite()
  try {
    await db.exec(`CREATE TABLE "User" ("id" TEXT PRIMARY KEY); CREATE TABLE "PaymentRequest" ("id" TEXT PRIMARY KEY, "status" TEXT, "createdAt" TIMESTAMP(3));`)
    await db.exec(await readFile(new URL('../prisma/migrations/20261216090000_affiliate_partners/migration.sql', import.meta.url), 'utf8'))
    await db.exec(await readFile(new URL('../prisma/migrations/20261219090000_short_partner_codes/migration.sql', import.meta.url), 'utf8'))
    await db.exec(await readFile(new URL('../prisma/migrations/20261219120000_partner_code_aliases/migration.sql', import.meta.url), 'utf8'))
    await db.exec(`INSERT INTO "AffiliatePartner" ("id", "email", "code") VALUES ('a', 'a@gmail.com', 'ELYOR'), ('b', 'b@gmail.com', 'SECOND');
      INSERT INTO "AffiliateCodeAlias" ("code", "partnerId") VALUES ('FIRST6', 'a'), ('OLD123', 'a');`)
    await assert.rejects(db.exec(`INSERT INTO "AffiliateCodeAlias" ("code", "partnerId") VALUES ('FIRST6', 'b')`), /unique/i)
    await assert.rejects(db.exec(`INSERT INTO "AffiliateCodeAlias" ("code", "partnerId") VALUES ('MISSING', 'unknown')`), /foreign key/i)
    assert.equal((await db.query(`SELECT "partnerId" FROM "AffiliateCodeAlias" WHERE "code" = 'FIRST6'`)).rows[0].partnerId, 'a')
    await db.exec(`DELETE FROM "AffiliatePartner" WHERE "id" = 'a'`)
    assert.equal((await db.query(`SELECT * FROM "AffiliateCodeAlias"`)).rows.length, 0)
  } finally { await db.close() }
})

test('short-code migration preserves existing invitations and enforces unique legacy aliases', async () => {
  const db = new PGlite()
  try {
    await db.exec(`CREATE TABLE "User" ("id" TEXT PRIMARY KEY);
      CREATE TABLE "PaymentRequest" ("id" TEXT PRIMARY KEY, "status" TEXT, "createdAt" TIMESTAMP(3));`)
    await db.exec(await readFile(new URL('../prisma/migrations/20261216090000_affiliate_partners/migration.sql', import.meta.url), 'utf8'))
    await db.exec(`INSERT INTO "AffiliatePartner" ("id", "email", "code") VALUES ('a', 'a@gmail.com', 'PARTNERABCDEF123456'), ('b', 'b@gmail.com', 'PARTNER123456ABCDEF');`)
    await db.exec(await readFile(new URL('../prisma/migrations/20261219090000_short_partner_codes/migration.sql', import.meta.url), 'utf8'))
    assert.deepEqual((await db.query(`SELECT "code", "legacyCode" FROM "AffiliatePartner" WHERE "id" = 'a'`)).rows,
      [{ code: 'PARTNERABCDEF123456', legacyCode: null }])
    await db.exec(`UPDATE "AffiliatePartner" SET "code" = 'K7M4Q9', "legacyCode" = 'PARTNERABCDEF123456' WHERE "id" = 'a';`)
    await assert.rejects(db.exec(`UPDATE "AffiliatePartner" SET "legacyCode" = 'PARTNERABCDEF123456' WHERE "id" = 'b'`), /unique/i)
    await assert.rejects(db.exec(`UPDATE "AffiliatePartner" SET "code" = 'K7M4Q9' WHERE "id" = 'b'`), /unique/i)
  } finally { await db.close() }
})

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

test('public program migration backfills unique buyer grouping and preserves an inviter bonus when its source partner is deleted', async () => {
  const db = new PGlite()
  try {
    await db.exec(`CREATE TABLE "User" ("id" TEXT PRIMARY KEY);
      CREATE TABLE "PaymentRequest" ("id" TEXT PRIMARY KEY, "userId" TEXT REFERENCES "User"("id") ON DELETE CASCADE, "status" TEXT, "createdAt" TIMESTAMP(3));
      INSERT INTO "User" VALUES ('parent'), ('child'), ('buyer'); INSERT INTO "PaymentRequest" VALUES ('invoice', 'buyer', 'APPROVED', CURRENT_TIMESTAMP);`)
    await db.exec(await readFile(new URL('../prisma/migrations/20261216090000_affiliate_partners/migration.sql', import.meta.url), 'utf8'))
    await db.exec(`INSERT INTO "AffiliatePartner" ("id", "email", "code", "userId") VALUES ('a', 'a@gmail.com', 'PARTNER111111111111', 'parent'), ('b', 'b@gmail.com', 'PARTNER222222222222', 'child');
      INSERT INTO "AffiliateCommission" ("id", "partnerId", "paymentId", "plan", "currency", "paidAmountMinor", "commissionMinor") VALUES ('sale', 'b', 'invoice', 'PRO_1', 'UZS', 8000000, 1600000);`)
    await db.exec(await readFile(new URL('../prisma/migrations/20261217120000_public_partner_program/migration.sql', import.meta.url), 'utf8'))
    assert.equal((await db.query('SELECT "buyerKey" = md5(\'affiliate:buyer\') AS matches FROM "AffiliateCommission"')).rows[0].matches, true)
    await db.exec(`UPDATE "AffiliatePartner" SET "sponsorId" = 'a', "sponsorLinkedAt" = CURRENT_TIMESTAMP WHERE "id" = 'b';
      INSERT INTO "AffiliateBonus" ("id", "partnerId", "sourcePartnerId", "commissionId", "plan", "currency", "paidAmountMinor", "directCommissionMinor", "bonusMinor", "buyerKey")
      VALUES ('bonus', 'a', 'b', 'sale', 'PRO_1', 'UZS', 8000000, 1600000, 160000, md5('affiliate:buyer'));`)
    await assert.rejects(db.exec(`UPDATE "AffiliatePartner" SET "sponsorId" = 'a' WHERE "id" = 'a'`), /check/i)
    await assert.rejects(db.exec(`UPDATE "AffiliateBonus" SET "bonusMinor" = 2000000`), /check/i)
    await db.exec(`DELETE FROM "AffiliatePartner" WHERE "id" = 'b'`)
    assert.deepEqual((await db.query('SELECT "partnerId", "sourcePartnerId", "commissionId", "bonusMinor" FROM "AffiliateBonus"')).rows,
      [{ partnerId: 'a', sourcePartnerId: null, commissionId: null, bonusMinor: 160000 }])
  } finally { await db.close() }
})
