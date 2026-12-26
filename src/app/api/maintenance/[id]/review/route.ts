
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";

const categoryHeadRoles: Record<string, string> = {
  ICT: "HEAD_OF_ICT",
  FUR: "HCAM",
  BLD: "HCAM",
  VEH: "HCAM",
  ELEC: "HEAD_OF_MAINTENANCE_SERVICE",
  MACH: "HEAD_OF_MAINTENANCE_SERVICE",
  PROD: "HEAD_OF_MAINTENANCE_SERVICE",
};

const headRoles = [
  "HEAD_OF_ICT",
  "HCAM",
  "HEAD_OF_MAINTENANCE_SERVICE",
];

type ReviewAction = "APPROVE" | "REJECT";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();

    if (!session?.user) {
      return NextResponse.json(
        { success: false, message: "Please login first." },
        { status: 401 }
      );
    }

    if (!headRoles.includes(session.user.role)) {
      return NextResponse.json(
        { success: false, message: "You are not authorized to review maintenance requests." },
        { status: 403 }
      );
    }

    const { id } = await context.params;

    if (!id) {
      return NextResponse.json(
        { success: false, message: "Maintenance request ID is required." },
        { status: 400 }
      );
    }

    const body = await request.json();

    const action = body.action as ReviewAction;

    const reviewNotes =
      typeof body.reviewNotes === "string"
        ? body.reviewNotes.trim()
        : "";

    if (action !== "APPROVE" && action !== "REJECT") {
      return NextResponse.json(
        { success: false, message: "Invalid review action." },
        { status: 400 }
      );
    }

    if (action === "REJECT" && !reviewNotes) {
      return NextResponse.json(
        { success: false, message: "Please provide a reason for rejection." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const reviewer = await tx.user.findUnique({
        where: { id: session.user.id },
        select: {
          id: true,
          role: true,
          isActive: true,
        },
      });

      if (
        !reviewer ||
        !reviewer.isActive ||
        reviewer.role !== session.user.role
      ) {
        throw new Error("REVIEWER_NOT_AUTHORIZED");
      }

      const maintenance = await tx.maintenance.findUnique({
        where: { id },
        include: {
          asset: {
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
          },
        },
      });

      if (!maintenance) {
        throw new Error("MAINTENANCE_NOT_FOUND");
      }

      if (maintenance.status !== "REPORTED") {
        throw new Error("REQUEST_ALREADY_REVIEWED");
      }

      if (maintenance.submittedById === reviewer.id) {
        throw new Error("SELF_APPROVAL_NOT_ALLOWED");
      }

      const category = maintenance.asset.category;

      if (
        category.headCustodianId !== reviewer.id ||
        categoryHeadRoles[category.code] !== reviewer.role
      ) {
        throw new Error("NOT_RESPONSIBLE_HEAD");
      }

      if (action === "APPROVE") {
        if (
          maintenance.asset.status !== "AVAILABLE" &&
          maintenance.asset.status !== "ASSIGNED"
        ) {
          throw new Error("ASSET_STATUS_INVALID");
        }

        const assetUpdate = await tx.asset.updateMany({
          where: {
            id: maintenance.assetId,
            status: {
              in: ["AVAILABLE", "ASSIGNED"],
            },
          },
          data: {
            status: "UNDER_MAINTENANCE",
          },
        });

        if (assetUpdate.count !== 1) {
          throw new Error("ASSET_STATUS_CHANGED");
        }

        const updated = await tx.maintenance.updateMany({
          where: {
            id,
            status: "REPORTED",
          },
          data: {
            status: "IN_PROGRESS",
            reviewedById: reviewer.id,
            reviewedAt: new Date(),
            reviewNotes: reviewNotes || null,
            startedAt: new Date(),
          },
        });

        if (updated.count !== 1) {
          throw new Error("REQUEST_ALREADY_REVIEWED");
        }

        await tx.auditLog.create({
          data: {
            action: "MAINTENANCE_REQUEST_APPROVED",
            entity: "Maintenance",
            entityId: maintenance.id,
            description: `Maintenance request approved for asset ${maintenance.asset.assetCode}.`,
            performedByUserId: reviewer.id,
            metadata: {
              assetId: maintenance.assetId,
              assetCode: maintenance.asset.assetCode,
              previousAssetStatus: maintenance.asset.status,
              newAssetStatus: "UNDER_MAINTENANCE",
              previousMaintenanceStatus: "REPORTED",
              newMaintenanceStatus: "IN_PROGRESS",
              reviewNotes: reviewNotes || null,
            },
          },
        });

        return {
          action,
          maintenanceId: maintenance.id,
          assetCode: maintenance.asset.assetCode,
          maintenanceStatus: "IN_PROGRESS",
          assetStatus: "UNDER_MAINTENANCE",
        };
      }

      const updated = await tx.maintenance.updateMany({
        where: {
          id,
          status: "REPORTED",
        },
        data: {
          status: "REJECTED",
          reviewedById: reviewer.id,
          reviewedAt: new Date(),
          reviewNotes,
        },
      });

      if (updated.count !== 1) {
        throw new Error("REQUEST_ALREADY_REVIEWED");
      }

      await tx.auditLog.create({
        data: {
          action: "MAINTENANCE_REQUEST_REJECTED",
          entity: "Maintenance",
          entityId: maintenance.id,
          description: `Maintenance request rejected for asset ${maintenance.asset.assetCode}.`,
          performedByUserId: reviewer.id,
          metadata: {
            assetId: maintenance.assetId,
            assetCode: maintenance.asset.assetCode,
            previousMaintenanceStatus: "REPORTED",
            newMaintenanceStatus: "REJECTED",
            reviewNotes,
          },
        },
      });

      return {
        action,
        maintenanceId: maintenance.id,
        assetCode: maintenance.asset.assetCode,
        maintenanceStatus: "REJECTED",
        assetStatus: maintenance.asset.status,
      };
    });

    return NextResponse.json({
      success: true,
      message:
        action === "APPROVE"
          ? "Maintenance request approved. Asset is now under maintenance."
          : "Maintenance request rejected successfully.",
      result,
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "UNKNOWN_ERROR";

    const errors: Record<string, { message: string; status: number }> = {
      REVIEWER_NOT_AUTHORIZED: {
        message: "Your account is inactive or unauthorized.",
        status: 403,
      },
      MAINTENANCE_NOT_FOUND: {
        message: "Maintenance request not found.",
        status: 404,
      },
      REQUEST_ALREADY_REVIEWED: {
        message: "This maintenance request has already been reviewed.",
        status: 409,
      },
      SELF_APPROVAL_NOT_ALLOWED: {
        message: "You cannot approve or reject your own maintenance request.",
        status: 403,
      },
      NOT_RESPONSIBLE_HEAD: {
        message: "You are not the responsible Head Custodian for this asset category.",
        status: 403,
      },
      ASSET_STATUS_INVALID: {
        message: "This asset is not in a valid status for maintenance approval.",
        status: 409,
      },
      ASSET_STATUS_CHANGED: {
        message: "The asset status changed. Refresh and review the request again.",
        status: 409,
      },
    };

    if (errors[errorMessage]) {
      const info = errors[errorMessage];

      return NextResponse.json(
        { success: false, message: info.message },
        { status: info.status }
      );
    }

    console.error("Maintenance review error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to review maintenance request.",
      },
      { status: 500 }
    );
  }
}
