CREATE TABLE "WelcomeExperience" (
    "userId" TEXT NOT NULL,
    "bonusClaimedAt" TIMESTAMP(3),
    "freeResource" TEXT,
    "freeCompletedAt" TIMESTAMP(3),
    "feedbackShownAt" TIMESTAMP(3),
    "feedbackTest" TEXT,
    "rating" INTEGER,
    "comment" TEXT,
    "ratedAt" TIMESTAMP(3),
    CONSTRAINT "WelcomeExperience_pkey" PRIMARY KEY ("userId"),
    CONSTRAINT "WelcomeExperience_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WelcomeExperience_rating_check" CHECK ("rating" IS NULL OR "rating" BETWEEN 1 AND 5)
);
ALTER TABLE "PurchaseGroupMember" ADD COLUMN "accountUserId" TEXT;
