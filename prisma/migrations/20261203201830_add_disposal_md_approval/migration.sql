-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DisposalApprovalStatus" ADD VALUE 'HEAD_APPROVED';
ALTER TYPE "DisposalApprovalStatus" ADD VALUE 'HEAD_REJECTED';
ALTER TYPE "DisposalApprovalStatus" ADD VALUE 'MD_REJECTED';

-- AlterTable
ALTER TABLE "AssetDisposalRequest" ADD COLUMN     "mdReviewNotes" TEXT,
ADD COLUMN     "mdReviewedAt" TIMESTAMP(3),
ADD COLUMN     "mdReviewedById" TEXT;

-- CreateIndex
CREATE INDEX "AssetDisposalRequest_reviewedById_idx" ON "AssetDisposalRequest"("reviewedById");

-- CreateIndex
CREATE INDEX "AssetDisposalRequest_mdReviewedById_idx" ON "AssetDisposalRequest"("mdReviewedById");

-- AddForeignKey
ALTER TABLE "AssetDisposalRequest" ADD CONSTRAINT "AssetDisposalRequest_mdReviewedById_fkey" FOREIGN KEY ("mdReviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
