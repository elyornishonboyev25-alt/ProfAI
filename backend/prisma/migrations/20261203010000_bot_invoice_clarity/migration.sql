CREATE TABLE "BotTeacher" (
    "telegramId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "verifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BotTeacher_pkey" PRIMARY KEY ("telegramId")
);

CREATE INDEX "BotTeacher_email_idx" ON "BotTeacher"("email");

-- Earlier bot versions set ownerEmail only after the same Gmail code verification.
INSERT INTO "BotTeacher" ("telegramId", "email", "verifiedAt")
SELECT DISTINCT ON ("ownerTelegramId") "ownerTelegramId", "ownerEmail", "updatedAt"
FROM "BotClass"
WHERE "ownerEmail" IS NOT NULL
ORDER BY "ownerTelegramId", "updatedAt" DESC;

ALTER TABLE "BotOrder" ADD COLUMN "quote" JSONB;
ALTER TABLE "BotOrderItem" ADD COLUMN "isTeacher" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "baseAmountUzs" INTEGER,
    ADD COLUMN "amountUzs" INTEGER;

UPDATE "BotOrderItem" AS item SET "isTeacher" = enrollment."isTeacher"
FROM "BotEnrollment" AS enrollment WHERE item."enrollmentId" = enrollment."id";
