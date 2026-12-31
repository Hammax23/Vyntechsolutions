-- Portal gap fill: magic links, two-step sign-in, preferences, support threads.

ALTER TABLE "CustomerOrg" ADD COLUMN "requireTwoStep" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "CustomerUser" ADD COLUMN "magicTokenHash" TEXT;
ALTER TABLE "CustomerUser" ADD COLUMN "magicExpiresAt" TIMESTAMP(3);
ALTER TABLE "CustomerUser" ADD COLUMN "totpSecretCipher" TEXT;
ALTER TABLE "CustomerUser" ADD COLUMN "totpEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CustomerUser" ADD COLUMN "twoStepEmail" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CustomerUser" ADD COLUMN "totpBackupHashes" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "CustomerUser" ADD COLUMN "emailPrefs" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "CustomerUser" ADD COLUMN "appearance" TEXT NOT NULL DEFAULT 'light';
ALTER TABLE "CustomerUser" ADD COLUMN "passwordChangedAt" TIMESTAMP(3);

ALTER TABLE "CustomerSupportRequest" ADD COLUMN "priority" TEXT NOT NULL DEFAULT 'normal';

CREATE TABLE "CustomerSupportMessage" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "authorType" TEXT NOT NULL,
    "authorId" TEXT,
    "authorName" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerSupportMessage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CustomerSupportMessage_requestId_createdAt_idx" ON "CustomerSupportMessage"("requestId", "createdAt");

ALTER TABLE "CustomerSupportMessage" ADD CONSTRAINT "CustomerSupportMessage_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "CustomerSupportRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerSupportMessage" ADD CONSTRAINT "CustomerSupportMessage_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "CustomerUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "CustomerSupportMessage" ("id", "requestId", "authorType", "authorId", "authorName", "body", "createdAt")
SELECT
  'msg_' || req."id",
  req."id",
  'customer',
  req."userId",
  COALESCE(usr."name", 'Client'),
  req."message",
  req."createdAt"
FROM "CustomerSupportRequest" req
LEFT JOIN "CustomerUser" usr ON usr."id" = req."userId";
