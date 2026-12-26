-- CreateEnum
CREATE TYPE "AssetTrackingMethod" AS ENUM ('INDIVIDUAL', 'QUANTITY');

-- AlterTable
ALTER TABLE "Asset" ADD COLUMN     "quantity" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "trackingMethod" "AssetTrackingMethod" NOT NULL DEFAULT 'INDIVIDUAL';

-- AlterTable
ALTER TABLE "AssetRegistrationRequest" ADD COLUMN     "assignedToEmployeeId" TEXT,
ADD COLUMN     "quantity" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "trackingMethod" "AssetTrackingMethod" NOT NULL DEFAULT 'INDIVIDUAL';

-- CreateIndex
CREATE INDEX "AssetRegistrationRequest_assignedToEmployeeId_idx" ON "AssetRegistrationRequest"("assignedToEmployeeId");

-- AddForeignKey
ALTER TABLE "AssetRegistrationRequest" ADD CONSTRAINT "AssetRegistrationRequest_assignedToEmployeeId_fkey" FOREIGN KEY ("assignedToEmployeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
