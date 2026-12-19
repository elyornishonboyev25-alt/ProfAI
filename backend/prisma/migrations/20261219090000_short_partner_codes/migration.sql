-- Keep previously shared invitations valid when their owner receives a short code.
-- Codes are shortened under the shared promo registry lock on first use/display,
-- so allocation can also exclude server-configured promotions.
ALTER TABLE "AffiliatePartner" ADD COLUMN "legacyCode" TEXT;
CREATE UNIQUE INDEX "AffiliatePartner_legacyCode_key" ON "AffiliatePartner"("legacyCode");
