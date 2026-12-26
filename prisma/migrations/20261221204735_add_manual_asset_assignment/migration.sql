-- AlterTable
ALTER TABLE "AssetAssignment" ADD COLUMN     "assignedToEmployeeNo" TEXT,
ADD COLUMN     "assignedToName" TEXT,
ALTER COLUMN "assignedToId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "AssetRegistrationRequest" ADD COLUMN     "assignedToEmployeeNo" TEXT,
ADD COLUMN     "assignedToName" TEXT;
