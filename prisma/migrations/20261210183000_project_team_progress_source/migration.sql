-- AlterTable
ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'project_manager';
