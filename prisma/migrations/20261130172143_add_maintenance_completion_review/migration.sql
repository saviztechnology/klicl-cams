-- AlterTable
ALTER TABLE "Maintenance" ADD COLUMN     "completionReviewNotes" TEXT,
ADD COLUMN     "completionReviewedAt" TIMESTAMP(3),
ADD COLUMN     "completionReviewedById" TEXT;

-- CreateIndex
CREATE INDEX "Maintenance_completionReviewedById_idx" ON "Maintenance"("completionReviewedById");

-- AddForeignKey
ALTER TABLE "Maintenance" ADD CONSTRAINT "Maintenance_completionReviewedById_fkey" FOREIGN KEY ("completionReviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
