-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('SYSTEM_ADMIN', 'MANAGING_DIRECTOR', 'HEAD_OF_ICT', 'HCAM', 'HEAD_OF_MAINTENANCE_SERVICE', 'SUBORDINATE');

-- CreateEnum
CREATE TYPE "RegistrationApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'RETURNED');

-- CreateEnum
CREATE TYPE "DisposalApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "AssetCategory" ADD COLUMN     "headCustodianId" TEXT;

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "performedByUserId" TEXT;

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "employeeId" TEXT,
    "managerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssetRegistrationRequest" (
    "id" TEXT NOT NULL,
    "proposedAssetCode" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "manufacturer" TEXT,
    "model" TEXT,
    "serialNumber" TEXT,
    "purchaseDate" TIMESTAMP(3),
    "purchasePrice" DECIMAL(18,2),
    "currency" TEXT NOT NULL DEFAULT 'TZS',
    "warrantyUntil" TIMESTAMP(3),
    "condition" "AssetCondition" NOT NULL DEFAULT 'GOOD',
    "categoryId" TEXT NOT NULL,
    "departmentId" TEXT,
    "locationId" TEXT,
    "submittedById" TEXT NOT NULL,
    "reviewedById" TEXT,
    "approvalStatus" "RegistrationApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "reviewNotes" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "approvedAssetId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssetRegistrationRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssetDisposalRequest" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "submittedById" TEXT NOT NULL,
    "reviewedById" TEXT,
    "approvalStatus" "DisposalApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "reviewNotes" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssetDisposalRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE UNIQUE INDEX "User_employeeId_key" ON "User"("employeeId");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "User_managerId_idx" ON "User"("managerId");

-- CreateIndex
CREATE INDEX "User_isActive_idx" ON "User"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "AssetRegistrationRequest_approvedAssetId_key" ON "AssetRegistrationRequest"("approvedAssetId");

-- CreateIndex
CREATE INDEX "AssetRegistrationRequest_approvalStatus_idx" ON "AssetRegistrationRequest"("approvalStatus");

-- CreateIndex
CREATE INDEX "AssetRegistrationRequest_categoryId_idx" ON "AssetRegistrationRequest"("categoryId");

-- CreateIndex
CREATE INDEX "AssetRegistrationRequest_submittedById_idx" ON "AssetRegistrationRequest"("submittedById");

-- CreateIndex
CREATE INDEX "AssetRegistrationRequest_reviewedById_idx" ON "AssetRegistrationRequest"("reviewedById");

-- CreateIndex
CREATE INDEX "AssetDisposalRequest_assetId_idx" ON "AssetDisposalRequest"("assetId");

-- CreateIndex
CREATE INDEX "AssetDisposalRequest_approvalStatus_idx" ON "AssetDisposalRequest"("approvalStatus");

-- CreateIndex
CREATE INDEX "AssetDisposalRequest_submittedById_idx" ON "AssetDisposalRequest"("submittedById");

-- CreateIndex
CREATE INDEX "AssetCategory_headCustodianId_idx" ON "AssetCategory"("headCustodianId");

-- CreateIndex
CREATE INDEX "AuditLog_performedByUserId_idx" ON "AuditLog"("performedByUserId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetCategory" ADD CONSTRAINT "AssetCategory_headCustodianId_fkey" FOREIGN KEY ("headCustodianId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetRegistrationRequest" ADD CONSTRAINT "AssetRegistrationRequest_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "AssetCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetRegistrationRequest" ADD CONSTRAINT "AssetRegistrationRequest_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetRegistrationRequest" ADD CONSTRAINT "AssetRegistrationRequest_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetRegistrationRequest" ADD CONSTRAINT "AssetRegistrationRequest_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetRegistrationRequest" ADD CONSTRAINT "AssetRegistrationRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetRegistrationRequest" ADD CONSTRAINT "AssetRegistrationRequest_approvedAssetId_fkey" FOREIGN KEY ("approvedAssetId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetDisposalRequest" ADD CONSTRAINT "AssetDisposalRequest_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetDisposalRequest" ADD CONSTRAINT "AssetDisposalRequest_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetDisposalRequest" ADD CONSTRAINT "AssetDisposalRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_performedByUserId_fkey" FOREIGN KEY ("performedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
