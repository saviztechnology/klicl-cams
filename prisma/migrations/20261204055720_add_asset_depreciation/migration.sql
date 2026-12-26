-- CreateEnum
CREATE TYPE "DepreciationMethod" AS ENUM ('STRAIGHT_LINE');

-- CreateEnum
CREATE TYPE "DepreciationBatchSource" AS ENUM ('MANUAL_BULK', 'EXCEL_IMPORT');

-- CreateEnum
CREATE TYPE "DepreciationBatchStatus" AS ENUM ('COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED');

-- AlterTable
ALTER TABLE "Asset" ADD COLUMN     "availableForUseDate" TIMESTAMP(3),
ADD COLUMN     "depreciationMethod" "DepreciationMethod",
ADD COLUMN     "disposedAt" TIMESTAMP(3),
ADD COLUMN     "residualValue" DECIMAL(18,2),
ADD COLUMN     "usefulLifeMonths" INTEGER;

-- CreateTable
CREATE TABLE "DepreciationBatch" (
    "id" TEXT NOT NULL,
    "batchNumber" TEXT NOT NULL,
    "source" "DepreciationBatchSource" NOT NULL,
    "status" "DepreciationBatchStatus" NOT NULL DEFAULT 'COMPLETED',
    "totalAssets" INTEGER NOT NULL DEFAULT 0,
    "successfulAssets" INTEGER NOT NULL DEFAULT 0,
    "failedAssets" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DepreciationBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssetDepreciationRecord" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "period" DATE NOT NULL,
    "depreciationAmount" DECIMAL(18,2) NOT NULL,
    "accumulatedDepreciation" DECIMAL(18,2) NOT NULL,
    "bookValue" DECIMAL(18,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'TZS',
    "batchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssetDepreciationRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DepreciationBatch_batchNumber_key" ON "DepreciationBatch"("batchNumber");

-- CreateIndex
CREATE INDEX "DepreciationBatch_createdById_idx" ON "DepreciationBatch"("createdById");

-- CreateIndex
CREATE INDEX "DepreciationBatch_createdAt_idx" ON "DepreciationBatch"("createdAt");

-- CreateIndex
CREATE INDEX "DepreciationBatch_status_idx" ON "DepreciationBatch"("status");

-- CreateIndex
CREATE INDEX "AssetDepreciationRecord_assetId_idx" ON "AssetDepreciationRecord"("assetId");

-- CreateIndex
CREATE INDEX "AssetDepreciationRecord_period_idx" ON "AssetDepreciationRecord"("period");

-- CreateIndex
CREATE INDEX "AssetDepreciationRecord_batchId_idx" ON "AssetDepreciationRecord"("batchId");

-- CreateIndex
CREATE UNIQUE INDEX "AssetDepreciationRecord_assetId_period_key" ON "AssetDepreciationRecord"("assetId", "period");

-- CreateIndex
CREATE INDEX "Asset_availableForUseDate_idx" ON "Asset"("availableForUseDate");

-- AddForeignKey
ALTER TABLE "DepreciationBatch" ADD CONSTRAINT "DepreciationBatch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetDepreciationRecord" ADD CONSTRAINT "AssetDepreciationRecord_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetDepreciationRecord" ADD CONSTRAINT "AssetDepreciationRecord_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "DepreciationBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
