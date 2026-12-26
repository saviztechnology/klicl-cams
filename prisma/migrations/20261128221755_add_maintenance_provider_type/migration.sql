-- CreateEnum
CREATE TYPE "MaintenanceProviderType" AS ENUM ('INTERNAL', 'EXTERNAL');

-- AlterTable
ALTER TABLE "Maintenance" ADD COLUMN     "providerType" "MaintenanceProviderType",
ADD COLUMN     "serviceCompany" TEXT,
ADD COLUMN     "technicianName" TEXT;
