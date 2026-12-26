
-- CreateEnum
CREATE TYPE "StocktakingStatus" AS ENUM (
    'DRAFT',
    'ACTIVE',
    'UNDER_REVIEW',
    'RECONCILIATION',
    'COMPLETED',
    'CANCELLED'
);

-- CreateEnum
CREATE TYPE "StocktakingVerificationStatus" AS ENUM (
    'VERIFIED',
    'MISSING',
    'CONDITION_MISMATCH',
    'LOCATION_MISMATCH',
    'DETAILS_MISMATCH',
    'NOT_IN_REGISTER',
    'EXCLUDED'
);

-- CreateEnum
CREATE TYPE "StocktakingReviewDecision" AS ENUM (
    'CONFIRMED',
    'RETURNED',
    'DISPUTED'
);

-- CreateTable
CREATE TABLE "StocktakingExercise" (
    "id" TEXT NOT NULL,
    "exerciseNo" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "StocktakingStatus" NOT NULL DEFAULT 'DRAFT',
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "StocktakingExercise_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StocktakingAssignment" (
    "id" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "inspectorId" TEXT NOT NULL,
    "categoryId" TEXT,
    "departmentId" TEXT,
    "locationId" TEXT,
    "notes" TEXT,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StocktakingAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StocktakingVerification" (
    "id" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "assetId" TEXT,
    "status" "StocktakingVerificationStatus" NOT NULL,
    "observedCondition" "AssetCondition",
    "observedAssetCode" TEXT,
    "observedName" TEXT,
    "observedLocation" TEXT,
    "notes" TEXT,
    "expectedSnapshot" JSONB,
    "observedSnapshot" JSONB,
    "verifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StocktakingVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StocktakingReview" (
    "id" TEXT NOT NULL,
    "verificationId" TEXT NOT NULL,
    "reviewedById" TEXT NOT NULL,
    "decision" "StocktakingReviewDecision" NOT NULL,
    "notes" TEXT,
    "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StocktakingReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StocktakingExercise_exerciseNo_key"
ON "StocktakingExercise"("exerciseNo");

-- CreateIndex
CREATE INDEX "StocktakingExercise_status_idx"
ON "StocktakingExercise"("status");

-- CreateIndex
CREATE INDEX "StocktakingExercise_startDate_endDate_idx"
ON "StocktakingExercise"("startDate", "endDate");

-- CreateIndex
CREATE INDEX "StocktakingExercise_createdById_idx"
ON "StocktakingExercise"("createdById");

-- CreateIndex
CREATE INDEX "StocktakingAssignment_exerciseId_idx"
ON "StocktakingAssignment"("exerciseId");

-- CreateIndex
CREATE INDEX "StocktakingAssignment_inspectorId_idx"
ON "StocktakingAssignment"("inspectorId");

-- CreateIndex
CREATE INDEX "StocktakingAssignment_categoryId_idx"
ON "StocktakingAssignment"("categoryId");

-- CreateIndex
CREATE INDEX "StocktakingAssignment_departmentId_idx"
ON "StocktakingAssignment"("departmentId");

-- CreateIndex
CREATE INDEX "StocktakingAssignment_locationId_idx"
ON "StocktakingAssignment"("locationId");

-- CreateIndex
CREATE INDEX "StocktakingVerification_exerciseId_idx"
ON "StocktakingVerification"("exerciseId");

-- CreateIndex
CREATE INDEX "StocktakingVerification_assignmentId_idx"
ON "StocktakingVerification"("assignmentId");

-- CreateIndex
CREATE INDEX "StocktakingVerification_assetId_idx"
ON "StocktakingVerification"("assetId");

-- CreateIndex
CREATE INDEX "StocktakingVerification_status_idx"
ON "StocktakingVerification"("status");

-- CreateIndex
CREATE UNIQUE INDEX "StocktakingVerification_exerciseId_assetId_key"
ON "StocktakingVerification"("exerciseId", "assetId");

-- CreateIndex
CREATE INDEX "StocktakingReview_verificationId_idx"
ON "StocktakingReview"("verificationId");

-- CreateIndex
CREATE INDEX "StocktakingReview_reviewedById_idx"
ON "StocktakingReview"("reviewedById");

-- CreateIndex
CREATE INDEX "StocktakingReview_decision_idx"
ON "StocktakingReview"("decision");

-- AddForeignKey
ALTER TABLE "StocktakingExercise"
ADD CONSTRAINT "StocktakingExercise_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StocktakingAssignment"
ADD CONSTRAINT "StocktakingAssignment_exerciseId_fkey"
FOREIGN KEY ("exerciseId") REFERENCES "StocktakingExercise"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StocktakingAssignment"
ADD CONSTRAINT "StocktakingAssignment_inspectorId_fkey"
FOREIGN KEY ("inspectorId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StocktakingVerification"
ADD CONSTRAINT "StocktakingVerification_exerciseId_fkey"
FOREIGN KEY ("exerciseId") REFERENCES "StocktakingExercise"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StocktakingVerification"
ADD CONSTRAINT "StocktakingVerification_assignmentId_fkey"
FOREIGN KEY ("assignmentId") REFERENCES "StocktakingAssignment"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StocktakingVerification"
ADD CONSTRAINT "StocktakingVerification_assetId_fkey"
FOREIGN KEY ("assetId") REFERENCES "Asset"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StocktakingReview"
ADD CONSTRAINT "StocktakingReview_verificationId_fkey"
FOREIGN KEY ("verificationId") REFERENCES "StocktakingVerification"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StocktakingReview"
ADD CONSTRAINT "StocktakingReview_reviewedById_fkey"
FOREIGN KEY ("reviewedById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
