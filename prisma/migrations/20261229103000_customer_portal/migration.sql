-- Customer portal: organizations, users, properties, handover, support, transfer, audit

CREATE TABLE "CustomerOrg" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "billingEmail" TEXT NOT NULL,
    "billingPhone" TEXT,
    "status" TEXT NOT NULL DEFAULT 'invited',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CustomerOrg_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CustomerUser" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "role" TEXT NOT NULL DEFAULT 'owner',
    "status" TEXT NOT NULL DEFAULT 'invited',
    "inviteTokenHash" TEXT,
    "inviteExpiresAt" TIMESTAMP(3),
    "resetTokenHash" TEXT,
    "resetExpiresAt" TIMESTAMP(3),
    "mfaCodeHash" TEXT,
    "mfaExpiresAt" TIMESTAMP(3),
    "failedLogins" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CustomerUser_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CustomerProperty" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "projectId" TEXT,
    "name" TEXT NOT NULL,
    "platformType" TEXT NOT NULL DEFAULT 'custom',
    "productionUrl" TEXT,
    "stagingUrl" TEXT,
    "status" TEXT NOT NULL DEFAULT 'onboarding',
    "ownershipStatus" TEXT NOT NULL DEFAULT 'locked',
    "ownershipUnlockedAt" TIMESTAMP(3),
    "ownershipUnlockedBy" TEXT,
    "paidInvoiceRefs" TEXT,
    "fullPaymentConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "handoverReady" BOOLEAN NOT NULL DEFAULT false,
    "inventoryComplete" BOOLEAN NOT NULL DEFAULT false,
    "transferFrozen" BOOLEAN NOT NULL DEFAULT false,
    "domainName" TEXT,
    "registrar" TEXT,
    "domainExpiry" TIMESTAMP(3),
    "nameservers" TEXT,
    "registrant" TEXT,
    "dnsHost" TEXT,
    "domainLockUntil" TIMESTAMP(3),
    "domainManagedBy" TEXT NOT NULL DEFAULT 'vyntech',
    "domainAuthCipher" TEXT,
    "hostingProvider" TEXT,
    "hostingPlan" TEXT,
    "hostingRenewalAt" TIMESTAMP(3),
    "sslStatus" TEXT,
    "sslExpiry" TIMESTAMP(3),
    "environmentNotes" TEXT,
    "emailProvider" TEXT,
    "mailboxes" TEXT,
    "emailDnsStatus" TEXT,
    "emailRenewalAt" TIMESTAMP(3),
    "emailIncluded" BOOLEAN NOT NULL DEFAULT true,
    "sourceLocation" TEXT,
    "databaseType" TEXT,
    "fileStorageLocation" TEXT,
    "backupSchedule" TEXT,
    "backupRetention" TEXT,
    "lastBackupAt" TIMESTAMP(3),
    "lastBackupStatus" TEXT,
    "lastRestoreTestAt" TIMESTAMP(3),
    "backupLocation" TEXT,
    "licenses" TEXT,
    "handoverNotes" TEXT,
    "capSourceExport" BOOLEAN NOT NULL DEFAULT true,
    "capDatabaseExport" BOOLEAN NOT NULL DEFAULT true,
    "capMailboxExport" BOOLEAN NOT NULL DEFAULT true,
    "capDomainTransfer" BOOLEAN NOT NULL DEFAULT true,
    "capPlatformOwnerTransfer" BOOLEAN NOT NULL DEFAULT false,
    "managedHosting" BOOLEAN NOT NULL DEFAULT true,
    "managedEmail" BOOLEAN NOT NULL DEFAULT true,
    "managedRenewals" BOOLEAN NOT NULL DEFAULT true,
    "managedMaintenance" BOOLEAN NOT NULL DEFAULT false,
    "serviceSuspended" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CustomerProperty_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CustomerHandoverAsset" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "storagePath" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "checksum" TEXT,
    "availableBeforeOwnership" BOOLEAN NOT NULL DEFAULT false,
    "uploadedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CustomerHandoverAsset_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CustomerSupportRequest" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "propertyId" TEXT,
    "userId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CustomerSupportRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CustomerTransferRequest" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "moveHosting" BOOLEAN NOT NULL DEFAULT false,
    "moveDomain" BOOLEAN NOT NULL DEFAULT false,
    "moveEmail" BOOLEAN NOT NULL DEFAULT false,
    "moveMaintenance" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'submitted',
    "customerNote" TEXT,
    "staffNote" TEXT,
    "domainAuthReleasedAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CustomerTransferRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CustomerAuditEvent" (
    "id" TEXT NOT NULL,
    "orgId" TEXT,
    "propertyId" TEXT,
    "actorType" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CustomerAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CustomerUser_email_key" ON "CustomerUser"("email");
CREATE INDEX "CustomerOrg_billingEmail_idx" ON "CustomerOrg"("billingEmail");
CREATE INDEX "CustomerOrg_status_idx" ON "CustomerOrg"("status");
CREATE INDEX "CustomerUser_orgId_status_idx" ON "CustomerUser"("orgId", "status");
CREATE INDEX "CustomerProperty_orgId_status_idx" ON "CustomerProperty"("orgId", "status");
CREATE INDEX "CustomerProperty_projectId_idx" ON "CustomerProperty"("projectId");
CREATE INDEX "CustomerProperty_ownershipStatus_idx" ON "CustomerProperty"("ownershipStatus");
CREATE INDEX "CustomerHandoverAsset_propertyId_kind_idx" ON "CustomerHandoverAsset"("propertyId", "kind");
CREATE INDEX "CustomerSupportRequest_orgId_status_idx" ON "CustomerSupportRequest"("orgId", "status");
CREATE INDEX "CustomerTransferRequest_orgId_status_idx" ON "CustomerTransferRequest"("orgId", "status");
CREATE INDEX "CustomerTransferRequest_propertyId_status_idx" ON "CustomerTransferRequest"("propertyId", "status");
CREATE INDEX "CustomerAuditEvent_orgId_createdAt_idx" ON "CustomerAuditEvent"("orgId", "createdAt");
CREATE INDEX "CustomerAuditEvent_action_createdAt_idx" ON "CustomerAuditEvent"("action", "createdAt");

ALTER TABLE "CustomerUser" ADD CONSTRAINT "CustomerUser_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "CustomerOrg"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerProperty" ADD CONSTRAINT "CustomerProperty_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "CustomerOrg"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerProperty" ADD CONSTRAINT "CustomerProperty_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CustomerHandoverAsset" ADD CONSTRAINT "CustomerHandoverAsset_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "CustomerProperty"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerSupportRequest" ADD CONSTRAINT "CustomerSupportRequest_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "CustomerOrg"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerSupportRequest" ADD CONSTRAINT "CustomerSupportRequest_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "CustomerProperty"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CustomerSupportRequest" ADD CONSTRAINT "CustomerSupportRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "CustomerUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerTransferRequest" ADD CONSTRAINT "CustomerTransferRequest_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "CustomerOrg"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerTransferRequest" ADD CONSTRAINT "CustomerTransferRequest_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "CustomerProperty"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerTransferRequest" ADD CONSTRAINT "CustomerTransferRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "CustomerUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerAuditEvent" ADD CONSTRAINT "CustomerAuditEvent_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "CustomerOrg"("id") ON DELETE SET NULL ON UPDATE CASCADE;
