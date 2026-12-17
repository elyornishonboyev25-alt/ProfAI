ALTER TABLE "AffiliatePartner" ADD COLUMN "joinedAt" TIMESTAMP(3), ADD COLUMN "termsVersion" TEXT,
  ADD COLUMN "sponsorId" TEXT, ADD COLUMN "sponsorLinkedAt" TIMESTAMP(3);
ALTER TABLE "AffiliatePartner" ADD CONSTRAINT "AffiliatePartner_sponsorId_fkey" FOREIGN KEY ("sponsorId") REFERENCES "AffiliatePartner"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AffiliatePartner" ADD CONSTRAINT "affiliate_no_self_sponsor" CHECK ("sponsorId" IS NULL OR "sponsorId" <> "id");
CREATE INDEX "AffiliatePartner_sponsorId_createdAt_idx" ON "AffiliatePartner"("sponsorId", "createdAt");
ALTER TABLE "AffiliateCommission" ADD COLUMN "buyerKey" TEXT, ADD COLUMN "reversedAt" TIMESTAMP(3), ADD COLUMN "reversalReference" TEXT;
UPDATE "AffiliateCommission" c SET "buyerKey" = md5('affiliate:' || p."userId") FROM "PaymentRequest" p WHERE c."paymentId" = p."id";
CREATE TABLE "AffiliateBonus" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "partnerId" TEXT NOT NULL,
  "sourcePartnerId" TEXT,
  "commissionId" TEXT,
  "plan" TEXT NOT NULL,
  "currency" TEXT NOT NULL,
  "paidAmountMinor" INTEGER NOT NULL,
  "directCommissionMinor" INTEGER NOT NULL,
  "bonusMinor" INTEGER NOT NULL,
  "buyerKey" TEXT NOT NULL,
  "payoutStatus" TEXT NOT NULL DEFAULT 'WAITING_SETUP',
  "paidAt" TIMESTAMP(3), "reversedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "affiliate_bonus_bounds" CHECK ("bonusMinor" >= 0 AND "bonusMinor" <= "directCommissionMinor" AND "directCommissionMinor" <= "paidAmountMinor")
);
CREATE UNIQUE INDEX "AffiliateBonus_commissionId_key" ON "AffiliateBonus"("commissionId");
CREATE INDEX "AffiliateBonus_partnerId_createdAt_idx" ON "AffiliateBonus"("partnerId", "createdAt");
CREATE INDEX "AffiliateBonus_sourcePartnerId_idx" ON "AffiliateBonus"("sourcePartnerId");
ALTER TABLE "AffiliateBonus" ADD CONSTRAINT "AffiliateBonus_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "AffiliatePartner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AffiliateBonus" ADD CONSTRAINT "AffiliateBonus_sourcePartnerId_fkey" FOREIGN KEY ("sourcePartnerId") REFERENCES "AffiliatePartner"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AffiliateBonus" ADD CONSTRAINT "AffiliateBonus_commissionId_fkey" FOREIGN KEY ("commissionId") REFERENCES "AffiliateCommission"("id") ON DELETE SET NULL ON UPDATE CASCADE;
