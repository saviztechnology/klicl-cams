
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const headRoles = [
  "HEAD_OF_ICT",
  "HCAM",
  "HEAD_OF_MAINTENANCE_SERVICE",
];

type ReviewBody = {
  action: "APPROVE" | "REJECT";
  reviewNotes?: string;
};

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();

    if (!session?.user?.id || !session.user.role) {
      return NextResponse.json(
        { success: false, message: "Not authenticated." },
        { status: 401 }
      );
    }

    if (!headRoles.includes(session.user.role)) {
      return NextResponse.json(
        { success: false, message: "Access denied." },
        { status: 403 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        fullName: true,
        role: true,
        isActive: true,
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { success: false, message: "Account is inactive." },
        { status: 403 }
      );
    }

    const { id } = await params;
    const body = (await request.json()) as ReviewBody;

    if (!["APPROVE", "REJECT"].includes(body.action)) {
      return NextResponse.json(
        { success: false, message: "Invalid review action." },
        { status: 400 }
      );
    }

    const reviewNotes = body.reviewNotes?.trim() || null;

    if (body.action === "REJECT" && !reviewNotes) {
      return NextResponse.json(
        {
          success: false,
          message: "Review notes are required when rejecting a request.",
        },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const registration =
        await tx.assetRegistrationRequest.findUnique({
          where: { id },
          include: {
            category: {
              select: {
                id: true,
                name: true,
                code: true,
                headCustodianId: true,
              },
            },
          },
        });

      if (!registration) {
        throw new Error("REGISTRATION_NOT_FOUND");
      }

      if (registration.category.headCustodianId !== user.id) {
        throw new Error("NOT_RESPONSIBLE_CUSTODIAN");
      }

      if (registration.approvalStatus !== "PENDING") {
        throw new Error("REQUEST_ALREADY_REVIEWED");
      }

      if (body.action === "REJECT") {
        const updated = await tx.assetRegistrationRequest.updateMany({
          where: {
            id,
            approvalStatus: "PENDING",
          },
          data: {
            approvalStatus: "REJECTED",
            reviewNotes,
            reviewedById: user.id,
            reviewedAt: new Date(),
          },
        });

        if (updated.count !== 1) {
          throw new Error("REQUEST_ALREADY_REVIEWED");
        }

        await tx.auditLog.create({
          data: {
            action: "ASSET_REGISTRATION_REJECTED",
            entity: "AssetRegistrationRequest",
            entityId: registration.id,
            description: `Asset registration request for "${registration.name}" was rejected by ${user.fullName}.`,
            performedByUserId: user.id,
            metadata: {
              categoryCode: registration.category.code,
              reviewNotes,
            },
          },
        });

        return {
          action: "REJECTED",
          asset: null,
        };
      }

      const assetCode = registration.proposedAssetCode?.trim();

      if (!assetCode) {
        throw new Error("ASSET_CODE_REQUIRED");
      }

      const updated = await tx.assetRegistrationRequest.updateMany({
        where: {
          id,
          approvalStatus: "PENDING",
        },
        data: {
          approvalStatus: "APPROVED",
          reviewNotes,
          reviewedById: user.id,
          reviewedAt: new Date(),
        },
      });

      if (updated.count !== 1) {
        throw new Error("REQUEST_ALREADY_REVIEWED");
      }

      const asset = await tx.asset.create({
        data: {
          assetCode,
          name: registration.name,
          description: registration.description,
          manufacturer: registration.manufacturer,
          model: registration.model,
          serialNumber: registration.serialNumber,
          purchaseDate: registration.purchaseDate,
          purchasePrice: registration.purchasePrice,
          currency: registration.currency,
          warrantyUntil: registration.warrantyUntil,
          condition: registration.condition,
          status: "AVAILABLE",
          categoryId: registration.categoryId,
          departmentId: registration.departmentId,
          locationId: registration.locationId,
        },
      });

      await tx.assetRegistrationRequest.update({
        where: { id },
        data: {
          approvedAssetId: asset.id,
        },
      });

      await tx.auditLog.create({
        data: {
          action: "ASSET_REGISTRATION_APPROVED",
          entity: "Asset",
          entityId: asset.id,
          description: `Asset "${asset.name}" (${asset.assetCode}) was registered and approved by ${user.fullName}.`,
          performedByUserId: user.id,
          metadata: {
            registrationRequestId: registration.id,
            categoryCode: registration.category.code,
            assetCode: asset.assetCode,
          },
        },
      });

      return {
        action: "APPROVED",
        asset: {
          id: asset.id,
          assetCode: asset.assetCode,
          name: asset.name,
        },
      };
    });

    return NextResponse.json({
      success: true,
      message:
        result.action === "APPROVED"
          ? "Asset registration approved successfully."
          : "Asset registration rejected successfully.",
      result,
    });
  } catch (error) {
    const knownErrors: Record<string, { message: string; status: number }> = {
      REGISTRATION_NOT_FOUND: {
        message: "Registration request not found.",
        status: 404,
      },
      NOT_RESPONSIBLE_CUSTODIAN: {
        message: "You are not responsible for this asset category.",
        status: 403,
      },
      REQUEST_ALREADY_REVIEWED: {
        message: "This request has already been reviewed.",
        status: 409,
      },
      ASSET_CODE_REQUIRED: {
        message:
          "This request has no proposed asset code. A valid asset code is required before approval.",
        status: 400,
      },
    };

    if (error instanceof Error && knownErrors[error.message]) {
      const known = knownErrors[error.message];

      return NextResponse.json(
        { success: false, message: known.message },
        { status: known.status }
      );
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "The asset code or serial number already exists. Check the registration details.",
        },
        { status: 409 }
      );
    }

    console.error("ASSET_REGISTRATION_REVIEW_ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to review asset registration.",
      },
      { status: 500 }
    );
  }
}
