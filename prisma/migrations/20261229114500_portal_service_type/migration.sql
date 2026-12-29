-- Add VynTech service type to customer portal properties.
ALTER TABLE "CustomerProperty" ADD COLUMN "serviceType" TEXT NOT NULL DEFAULT 'web-development';
