/*
  Warnings:

  - Added the required column `submittedById` to the `Maintenance` table without a default value. This is not possible if the table is not empty.

*/
-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MaintenanceStatus" ADD VALUE 'REJECTED';
ALTER TYPE "MaintenanceStatus" ADD VALUE 'COMPLETION_SUBMITTED';

-- AlterTable
ALTER TABLE "Maintenance" ADD COLUMN     "completionDescription" TEXT,
ADD COLUMN     "completionSubmittedAt" TIMESTAMP(3),
ADD COLUMN     "completionSubmittedById" TEXT,
ADD COLUMN     "returnReviewedById" TEXT,
ADD COLUMN     "returnToServiceNotes" TEXT,
ADD COLUMN     "returnedToServiceAt" TIMESTAMP(3),
ADD COLUMN     "reviewNotes" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedById" TEXT,
ADD COLUMN     "submittedById" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "Maintenance_submittedById_idx" ON "Maintenance"("submittedById");

-- CreateIndex
CREATE INDEX "Maintenance_reviewedById_idx" ON "Maintenance"("reviewedById");

-- CreateIndex
CREATE INDEX "Maintenance_completionSubmittedById_idx" ON "Maintenance"("completionSubmittedById");

-- CreateIndex
CREATE INDEX "Maintenance_returnReviewedById_idx" ON "Maintenance"("returnReviewedById");

-- AddForeignKey
ALTER TABLE "Maintenance" ADD CONSTRAINT "Maintenance_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Maintenance" ADD CONSTRAINT "Maintenance_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Maintenance" ADD CONSTRAINT "Maintenance_completionSubmittedById_fkey" FOREIGN KEY ("completionSubmittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Maintenance" ADD CONSTRAINT "Maintenance_returnReviewedById_fkey" FOREIGN KEY ("returnReviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
