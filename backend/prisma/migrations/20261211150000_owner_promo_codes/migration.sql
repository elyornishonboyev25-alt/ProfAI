CREATE TABLE "OwnerPromoCode" (
  "key" TEXT NOT NULL PRIMARY KEY,
  "code" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "percent" INTEGER,
  "duration" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OwnerPromoCode_reward_check" CHECK (
    ("kind" = 'DISCOUNT' AND "percent" IS NOT NULL AND "percent" IN (10,20,30) AND "duration" IS NULL) OR
    ("kind" = 'PREMIUM' AND "percent" IS NULL AND "duration" IS NOT NULL AND "duration" IN ('WEEK','MONTH','QUARTER','UNLIMITED'))
  )
);
CREATE UNIQUE INDEX "OwnerPromoCode_code_key" ON "OwnerPromoCode"("code");
CREATE TABLE "OwnerPromoRedemption" (
  "userId" TEXT NOT NULL,
  "promoKey" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OwnerPromoRedemption_pkey" PRIMARY KEY ("userId","promoKey"),
  CONSTRAINT "OwnerPromoRedemption_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "OwnerPromoRedemption_promoKey_fkey" FOREIGN KEY ("promoKey") REFERENCES "OwnerPromoCode"("key") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "OwnerPromoRedemption_promoKey_idx" ON "OwnerPromoRedemption"("promoKey");
