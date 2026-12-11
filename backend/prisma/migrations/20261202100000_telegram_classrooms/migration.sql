-- AlterTable
ALTER TABLE "TelegramLink" ALTER COLUMN "dailyWord" SET DEFAULT false,
ALTER COLUMN "streakAlert" SET DEFAULT false;

-- CreateTable
CREATE TABLE "BotClass" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ownerTelegramId" TEXT NOT NULL,
    "ownerEmail" TEXT,
    "plan" TEXT NOT NULL DEFAULT 'PRO',
    "inviteCode" TEXT NOT NULL,
    "siteCenterId" TEXT,
    "siteGroupId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BotClass_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BotEnrollment" (
    "id" TEXT NOT NULL,
    "classId" TEXT,
    "email" TEXT NOT NULL,
    "userId" TEXT,
    "telegramId" TEXT NOT NULL,
    "isTeacher" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "plan" TEXT NOT NULL DEFAULT 'PRO',
    "startsAt" TIMESTAMP(3),
    "paidUntil" TIMESTAMP(3),
    "replacedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BotEnrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BotSession" (
    "chatId" TEXT NOT NULL,
    "step" TEXT NOT NULL,
    "reference" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BotSession_pkey" PRIMARY KEY ("chatId")
);

-- CreateTable
CREATE TABLE "BotEmailVerification" (
    "chatId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "step" TEXT NOT NULL,
    "reference" TEXT,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BotEmailVerification_pkey" PRIMARY KEY ("chatId")
);

-- CreateTable
CREATE TABLE "BotOrder" (
    "id" TEXT NOT NULL,
    "classId" TEXT,
    "payerTelegramId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "amountUsd" INTEGER NOT NULL,
    "amountUzs" INTEGER NOT NULL,
    "discountPercent" INTEGER NOT NULL DEFAULT 0,
    "wheelSpinId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "providerId" TEXT,
    "preparedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "payerNotifiedAt" TIMESTAMP(3),
    "notifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BotOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BotOrderItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "amountUsd" INTEGER NOT NULL,
    "notifiedAt" TIMESTAMP(3),

    CONSTRAINT "BotOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BotCheckoutIntent" (
    "id" TEXT NOT NULL,
    "classId" TEXT,
    "payerTelegramId" TEXT NOT NULL,
    "notifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BotCheckoutIntent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BotClass_inviteCode_key" ON "BotClass"("inviteCode");

-- CreateIndex
CREATE UNIQUE INDEX "BotClass_siteCenterId_key" ON "BotClass"("siteCenterId");

-- CreateIndex
CREATE INDEX "BotClass_ownerTelegramId_createdAt_idx" ON "BotClass"("ownerTelegramId", "createdAt");

-- CreateIndex
CREATE INDEX "BotClass_ownerEmail_idx" ON "BotClass"("ownerEmail");

-- CreateIndex
CREATE INDEX "BotEnrollment_email_status_paidUntil_idx" ON "BotEnrollment"("email", "status", "paidUntil");

-- CreateIndex
CREATE INDEX "BotEnrollment_telegramId_idx" ON "BotEnrollment"("telegramId");

-- CreateIndex
CREATE INDEX "BotEnrollment_userId_idx" ON "BotEnrollment"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "BotEnrollment_classId_email_key" ON "BotEnrollment"("classId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "BotEnrollment_classId_telegramId_key" ON "BotEnrollment"("classId", "telegramId");

-- CreateIndex
CREATE INDEX "BotEmailVerification_email_createdAt_idx" ON "BotEmailVerification"("email", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "BotOrder_providerId_key" ON "BotOrder"("providerId");

-- CreateIndex
CREATE INDEX "BotOrder_payerTelegramId_status_idx" ON "BotOrder"("payerTelegramId", "status");

-- CreateIndex
CREATE INDEX "BotOrder_wheelSpinId_status_idx" ON "BotOrder"("wheelSpinId", "status");

-- CreateIndex
CREATE INDEX "BotOrderItem_enrollmentId_idx" ON "BotOrderItem"("enrollmentId");

-- CreateIndex
CREATE UNIQUE INDEX "BotOrderItem_orderId_enrollmentId_key" ON "BotOrderItem"("orderId", "enrollmentId");

-- AddForeignKey
ALTER TABLE "BotEnrollment" ADD CONSTRAINT "BotEnrollment_classId_fkey" FOREIGN KEY ("classId") REFERENCES "BotClass"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BotEnrollment" ADD CONSTRAINT "BotEnrollment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BotOrder" ADD CONSTRAINT "BotOrder_classId_fkey" FOREIGN KEY ("classId") REFERENCES "BotClass"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BotOrderItem" ADD CONSTRAINT "BotOrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "BotOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BotOrderItem" ADD CONSTRAINT "BotOrderItem_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "BotEnrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Retire all legacy broadcast preferences.
UPDATE "TelegramLink" SET "dailyWord" = false, "streakAlert" = false;
