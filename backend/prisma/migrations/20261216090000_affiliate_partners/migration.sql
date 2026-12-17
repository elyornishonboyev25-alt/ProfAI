CREATE TABLE "AffiliatePartner" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "userId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AffiliatePartner_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AffiliatePartner_email_key" ON "AffiliatePartner"("email");
CREATE UNIQUE INDEX "AffiliatePartner_code_key" ON "AffiliatePartner"("code");
CREATE UNIQUE INDEX "AffiliatePartner_userId_key" ON "AffiliatePartner"("userId");
ALTER TABLE "AffiliatePartner" ADD CONSTRAINT "AffiliatePartner_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "AffiliateReferral" (
  "userId" TEXT NOT NULL,
  "partnerId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AffiliateReferral_pkey" PRIMARY KEY ("userId")
);
CREATE INDEX "AffiliateReferral_partnerId_createdAt_idx" ON "AffiliateReferral"("partnerId", "createdAt");
ALTER TABLE "AffiliateReferral" ADD CONSTRAINT "AffiliateReferral_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AffiliateReferral" ADD CONSTRAINT "AffiliateReferral_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "AffiliatePartner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PaymentRequest"
  ADD COLUMN "affiliatePartnerId" TEXT;
ALTER TABLE "PaymentRequest" ADD CONSTRAINT "PaymentRequest_affiliatePartnerId_fkey" FOREIGN KEY ("affiliatePartnerId") REFERENCES "AffiliatePartner"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "PaymentRequest_affiliatePartnerId_status_createdAt_idx" ON "PaymentRequest"("affiliatePartnerId", "status", "createdAt");

CREATE TABLE "AffiliateCommission" (
  "id" TEXT NOT NULL,
  "partnerId" TEXT NOT NULL,
  "paymentId" TEXT,
  "plan" TEXT NOT NULL,
  "currency" TEXT NOT NULL,
  "paidAmountMinor" INTEGER NOT NULL,
  "commissionMinor" INTEGER NOT NULL,
  "payoutStatus" TEXT NOT NULL DEFAULT 'WAITING_SETUP',
  "paidAt" TIMESTAMP(3),
  "payoutReference" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AffiliateCommission_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "affiliate_commission_nonnegative" CHECK ("commissionMinor" >= 0 AND "commissionMinor" <= "paidAmountMinor")
);
CREATE UNIQUE INDEX "AffiliateCommission_paymentId_key" ON "AffiliateCommission"("paymentId");
CREATE INDEX "AffiliateCommission_partnerId_createdAt_idx" ON "AffiliateCommission"("partnerId", "createdAt");
ALTER TABLE "AffiliateCommission" ADD CONSTRAINT "AffiliateCommission_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "AffiliatePartner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AffiliateCommission" ADD CONSTRAINT "AffiliateCommission_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "PaymentRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;
