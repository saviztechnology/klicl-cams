-- CreateEnum
CREATE TYPE "StocktakingReconciliationStatus" AS ENUM ('APPLIED', 'REJECTED', 'NOT_REGISTERED_PENDING');

-- CreateTable
CREATE TABLE "StocktakingReconciliation" (
    "id" TEXT NOT NULL,
    "verificationId" TEXT NOT NULL,
    "assetId" TEXT,
    "status" "StocktakingReconciliationStatus" NOT NULL,
    "beforeSnapshot" JSONB,
    "afterSnapshot" JSONB,
    "notes" TEXT,
    "approvedById" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "appliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StocktakingReconciliation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StocktakingReconciliation_verificationId_key" ON "StocktakingReconciliation"("verificationId");

-- CreateIndex
CREATE INDEX "StocktakingReconciliation_assetId_idx" ON "StocktakingReconciliation"("assetId");

-- CreateIndex
CREATE INDEX "StocktakingReconciliation_status_idx" ON "StocktakingReconciliation"("status");

-- CreateIndex
CREATE INDEX "StocktakingReconciliation_approvedById_idx" ON "StocktakingReconciliation"("approvedById");

-- CreateIndex
CREATE INDEX "StocktakingReconciliation_approvedAt_idx" ON "StocktakingReconciliation"("approvedAt");

-- AddForeignKey
ALTER TABLE "StocktakingReconciliation" ADD CONSTRAINT "StocktakingReconciliation_verificationId_fkey" FOREIGN KEY ("verificationId") REFERENCES "StocktakingVerification"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StocktakingReconciliation" ADD CONSTRAINT "StocktakingReconciliation_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StocktakingReconciliation" ADD CONSTRAINT "StocktakingReconciliation_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
