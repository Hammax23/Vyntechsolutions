-- Client Portal SEO delivery: Team Lead role support, engagements, reports, and approval.

CREATE TABLE "SeoEngagement" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "teamLeadId" TEXT NOT NULL,
    "workflowProjectId" TEXT NOT NULL,
    "retainerStatus" TEXT NOT NULL DEFAULT 'onboarding',
    "packageName" TEXT,
    "startMonth" TEXT NOT NULL,
    "targetSiteUrl" TEXT,
    "targetMarket" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoEngagement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SeoEngagement_propertyId_key" ON "SeoEngagement"("propertyId");
CREATE UNIQUE INDEX "SeoEngagement_workflowProjectId_key" ON "SeoEngagement"("workflowProjectId");
CREATE INDEX "SeoEngagement_orgId_retainerStatus_idx" ON "SeoEngagement"("orgId", "retainerStatus");
CREATE INDEX "SeoEngagement_teamLeadId_idx" ON "SeoEngagement"("teamLeadId");

ALTER TABLE "SeoEngagement" ADD CONSTRAINT "SeoEngagement_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "CustomerProperty"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SeoEngagement" ADD CONSTRAINT "SeoEngagement_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "CustomerOrg"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SeoEngagement" ADD CONSTRAINT "SeoEngagement_teamLeadId_fkey" FOREIGN KEY ("teamLeadId") REFERENCES "StaffUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SeoEngagement" ADD CONSTRAINT "SeoEngagement_workflowProjectId_fkey" FOREIGN KEY ("workflowProjectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "SeoTeamMember" (
    "id" TEXT NOT NULL,
    "engagementId" TEXT NOT NULL,
    "staffUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeoTeamMember_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SeoTeamMember_engagementId_staffUserId_key" ON "SeoTeamMember"("engagementId", "staffUserId");
CREATE INDEX "SeoTeamMember_staffUserId_idx" ON "SeoTeamMember"("staffUserId");

ALTER TABLE "SeoTeamMember" ADD CONSTRAINT "SeoTeamMember_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "SeoEngagement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SeoTeamMember" ADD CONSTRAINT "SeoTeamMember_staffUserId_fkey" FOREIGN KEY ("staffUserId") REFERENCES "StaffUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SeoReport" (
    "id" TEXT NOT NULL,
    "engagementId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "summary" TEXT NOT NULL,
    "workCompleted" TEXT NOT NULL,
    "nextMonthPlan" TEXT,
    "kpiSnapshot" JSONB,
    "pdfFileName" TEXT,
    "pdfStoragePath" TEXT,
    "pdfMimeType" TEXT,
    "pdfByteSize" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "returnReason" TEXT,
    "submittedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "unpublishedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoReport_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SeoReport_engagementId_month_version_key" ON "SeoReport"("engagementId", "month", "version");
CREATE INDEX "SeoReport_engagementId_status_idx" ON "SeoReport"("engagementId", "status");
CREATE INDEX "SeoReport_status_submittedAt_idx" ON "SeoReport"("status", "submittedAt");

ALTER TABLE "SeoReport" ADD CONSTRAINT "SeoReport_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "SeoEngagement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SeoProgressNote" (
    "id" TEXT NOT NULL,
    "engagementId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "returnReason" TEXT,
    "submittedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "unpublishedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoProgressNote_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SeoProgressNote_engagementId_month_status_idx" ON "SeoProgressNote"("engagementId", "month", "status");
CREATE INDEX "SeoProgressNote_status_submittedAt_idx" ON "SeoProgressNote"("status", "submittedAt");

ALTER TABLE "SeoProgressNote" ADD CONSTRAINT "SeoProgressNote_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "SeoEngagement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SeoKeyword" (
    "id" TEXT NOT NULL,
    "engagementId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "keyword" TEXT NOT NULL,
    "targetUrl" TEXT,
    "market" TEXT,
    "position" INTEGER,
    "asOfDate" TIMESTAMP(3) NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoKeyword_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SeoKeyword_engagementId_month_status_idx" ON "SeoKeyword"("engagementId", "month", "status");

ALTER TABLE "SeoKeyword" ADD CONSTRAINT "SeoKeyword_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "SeoEngagement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SeoReviewRequest" (
    "id" TEXT NOT NULL,
    "engagementId" TEXT NOT NULL,
    "month" TEXT,
    "pageUrl" TEXT NOT NULL,
    "proposedChange" TEXT NOT NULL,
    "fileName" TEXT,
    "storagePath" TEXT,
    "mimeType" TEXT,
    "byteSize" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "returnReason" TEXT,
    "decision" TEXT,
    "customerComment" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoReviewRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SeoReviewRequest_engagementId_status_idx" ON "SeoReviewRequest"("engagementId", "status");
CREATE INDEX "SeoReviewRequest_status_submittedAt_idx" ON "SeoReviewRequest"("status", "submittedAt");

ALTER TABLE "SeoReviewRequest" ADD CONSTRAINT "SeoReviewRequest_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "SeoEngagement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SeoDeliverable" (
    "id" TEXT NOT NULL,
    "engagementId" TEXT NOT NULL,
    "month" TEXT,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'other',
    "fileName" TEXT NOT NULL,
    "storagePath" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "returnReason" TEXT,
    "submittedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "unpublishedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoDeliverable_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SeoDeliverable_engagementId_status_idx" ON "SeoDeliverable"("engagementId", "status");
CREATE INDEX "SeoDeliverable_status_submittedAt_idx" ON "SeoDeliverable"("status", "submittedAt");

ALTER TABLE "SeoDeliverable" ADD CONSTRAINT "SeoDeliverable_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "SeoEngagement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SeoReportEvent" (
    "id" TEXT NOT NULL,
    "engagementId" TEXT NOT NULL,
    "itemType" TEXT NOT NULL,
    "itemId" TEXT,
    "action" TEXT NOT NULL,
    "actorType" TEXT NOT NULL,
    "actorId" TEXT,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeoReportEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SeoReportEvent_engagementId_createdAt_idx" ON "SeoReportEvent"("engagementId", "createdAt");
CREATE INDEX "SeoReportEvent_itemType_itemId_idx" ON "SeoReportEvent"("itemType", "itemId");

ALTER TABLE "SeoReportEvent" ADD CONSTRAINT "SeoReportEvent_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "SeoEngagement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SeoNotice" (
    "id" TEXT NOT NULL,
    "engagementId" TEXT,
    "audience" TEXT NOT NULL,
    "staffUserId" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeoNotice_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SeoNotice_audience_createdAt_idx" ON "SeoNotice"("audience", "createdAt");
CREATE INDEX "SeoNotice_staffUserId_readAt_idx" ON "SeoNotice"("staffUserId", "readAt");

ALTER TABLE "SeoNotice" ADD CONSTRAINT "SeoNotice_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "SeoEngagement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SeoNotice" ADD CONSTRAINT "SeoNotice_staffUserId_fkey" FOREIGN KEY ("staffUserId") REFERENCES "StaffUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;
