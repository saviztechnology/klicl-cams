/*
  Warnings:

  - You are about to drop the column `verifiedAt` on the `StocktakingVerification` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[stocktakingVerificationId]` on the table `AssetRegistrationRequest` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "AssetRegistrationRequest" ADD COLUMN     "stocktakingVerificationId" TEXT;

-- AlterTable
ALTER TABLE "StocktakingVerification" DROP COLUMN "verifiedAt";

-- CreateIndex
CREATE UNIQUE INDEX "AssetRegistrationRequest_stocktakingVerificationId_key" ON "AssetRegistrationRequest"("stocktakingVerificationId");

-- AddForeignKey
ALTER TABLE "AssetRegistrationRequest" ADD CONSTRAINT "AssetRegistrationRequest_stocktakingVerificationId_fkey" FOREIGN KEY ("stocktakingVerificationId") REFERENCES "StocktakingVerification"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
