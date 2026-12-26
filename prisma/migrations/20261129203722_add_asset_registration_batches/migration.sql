-- AlterTable
ALTER TABLE "AssetRegistrationRequest" ADD COLUMN     "batchId" TEXT;

-- CreateTable
CREATE TABLE "AssetRegistrationBatch" (
    "id" TEXT NOT NULL,
    "submittedById" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssetRegistrationBatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AssetRegistrationBatch_submittedById_idx" ON "AssetRegistrationBatch"("submittedById");

-- CreateIndex
CREATE INDEX "AssetRegistrationBatch_submittedAt_idx" ON "AssetRegistrationBatch"("submittedAt");

-- CreateIndex
CREATE INDEX "AssetRegistrationRequest_batchId_idx" ON "AssetRegistrationRequest"("batchId");

-- AddForeignKey
ALTER TABLE "AssetRegistrationBatch" ADD CONSTRAINT "AssetRegistrationBatch_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetRegistrationRequest" ADD CONSTRAINT "AssetRegistrationRequest_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "AssetRegistrationBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
