-- Retain every previously shared code when the primary owner renames a code.
CREATE TABLE "AffiliateCodeAlias" (
  "code" TEXT NOT NULL,
  "partnerId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AffiliateCodeAlias_pkey" PRIMARY KEY ("code")
);
CREATE INDEX "AffiliateCodeAlias_partnerId_idx" ON "AffiliateCodeAlias"("partnerId");
ALTER TABLE "AffiliateCodeAlias" ADD CONSTRAINT "AffiliateCodeAlias_partnerId_fkey"
  FOREIGN KEY ("partnerId") REFERENCES "AffiliatePartner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
