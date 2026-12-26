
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

const validTypes = ["PREVENTIVE", "CORRECTIVE", "EMERGENCY"];

export async function POST(request: Request) {
  try {
    const session = await auth();

    if (!session?.user) {
      return NextResponse.json(
        { success: false, message: "Please login first." },
        { status: 401 }
      );
    }

    if (session.user.role !== "SUBORDINATE") {
      return NextResponse.json(
        {
          success: false,
          message: "Only subordinate users can submit maintenance requests.",
        },
        { status: 403 }
      );
    }

    const body = await request.json();

    const assetId =
      typeof body.assetId === "string" ? body.assetId.trim() : "";

    const title =
      typeof body.title === "string" ? body.title.trim() : "";

    const description =
      typeof body.description === "string"
        ? body.description.trim() || null
        : null;

    const type =
      typeof body.type === "string" ? body.type : "";

    if (!assetId || !title || !type) {
      return NextResponse.json(
        {
          success: false,
          message: "Asset, maintenance title and type are required.",
        },
        { status: 400 }
      );
    }

    if (!validTypes.includes(type)) {
      return NextResponse.json(
        { success: false, message: "Invalid maintenance type." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const submitter = await tx.user.findUnique({
        where: { id: session.user.id },
        select: {
          id: true,
          role: true,
          isActive: true,
          managerId: true,
        },
      });

      if (
        !submitter ||
        !submitter.isActive ||
        submitter.role !== "SUBORDINATE"
      ) {
        throw new Error("SUBMITTER_NOT_AUTHORIZED");
      }

      if (!submitter.managerId) {
        throw new Error("SUBMITTER_HAS_NO_HEAD");
      }

      const asset = await tx.asset.findUnique({
        where: { id: assetId },
        include: {
          category: {
            select: {
              id: true,
              name: true,
              code: true,
              isActive: true,
              headCustodianId: true,
            },
          },
        },
      });

      if (!asset) {
        throw new Error("ASSET_NOT_FOUND");
      }

      if (!asset.category.isActive) {
        throw new Error("CATEGORY_INACTIVE");
      }

      const expectedHeadRole =
        categoryHeadRoles[asset.category.code];

      if (
        !expectedHeadRole ||
        !asset.category.headCustodianId
      ) {
        throw new Error("CATEGORY_HEAD_NOT_CONFIGURED");
      }

      if (asset.category.headCustodianId !== submitter.managerId) {
        throw new Error("ASSET_NOT_ASSIGNED_TO_YOUR_HEAD");
      }

      const head = await tx.user.findUnique({
        where: { id: asset.category.headCustodianId },
        select: {
          id: true,
          role: true,
          isActive: true,
        },
      });

      if (
        !head ||
        !head.isActive ||
        head.role !== expectedHeadRole
      ) {
        throw new Error("CATEGORY_HEAD_INVALID");
      }

      if (asset.status === "DISPOSED" || asset.status === "LOST") {
        throw new Error("ASSET_NOT_AVAILABLE_FOR_MAINTENANCE");
      }

      if (asset.status === "UNDER_MAINTENANCE") {
        throw new Error("ASSET_ALREADY_UNDER_MAINTENANCE");
      }

      const existingRequest = await tx.maintenance.findFirst({
        where: {
          assetId: asset.id,
          status: {
            in: ["REPORTED", "IN_PROGRESS", "COMPLETION_SUBMITTED"],
          },
        },
        select: { id: true },
      });

      if (existingRequest) {
        throw new Error("ACTIVE_MAINTENANCE_EXISTS");
      }

      const maintenance = await tx.maintenance.create({
        data: {
          assetId: asset.id,
          title,
          description,
          type: type as "PREVENTIVE" | "CORRECTIVE" | "EMERGENCY",
          submittedById: submitter.id,
          status: "REPORTED",
        },
        select: {
          id: true,
          title: true,
          type: true,
          status: true,
          reportedAt: true,
          asset: {
            select: {
              id: true,
              assetCode: true,
              name: true,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          action: "MAINTENANCE_REQUEST_SUBMITTED",
          entity: "Maintenance",
          entityId: maintenance.id,
          description: `Maintenance request submitted for asset ${asset.assetCode}.`,
          performedByUserId: submitter.id,
          metadata: {
            assetId: asset.id,
            assetCode: asset.assetCode,
            maintenanceType: type,
            initialStatus: "REPORTED",
          },
        },
      });

      return maintenance;
    });

    return NextResponse.json(
      {
        success: true,
        message:
          "Maintenance request submitted successfully for Head Custodian approval.",
        maintenance: result,
      },
      { status: 201 }
    );
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "UNKNOWN_ERROR";

    const errors: Record<string, { message: string; status: number }> = {
      SUBMITTER_NOT_AUTHORIZED: {
        message: "Your account is not authorized to submit requests.",
        status: 403,
      },
      SUBMITTER_HAS_NO_HEAD: {
        message: "Your account has not been assigned to a Head Custodian.",
        status: 403,
      },
      ASSET_NOT_FOUND: {
        message: "The selected asset was not found.",
        status: 404,
      },
      CATEGORY_INACTIVE: {
        message: "The asset category is inactive.",
        status: 400,
      },
      CATEGORY_HEAD_NOT_CONFIGURED: {
        message: "This asset category has no assigned Head Custodian.",
        status: 409,
      },
      ASSET_NOT_ASSIGNED_TO_YOUR_HEAD: {
        message: "You cannot request maintenance for an asset managed by another Head Custodian.",
        status: 403,
      },
            CATEGORY_HEAD_INVALID: {
        message: "The assigned Head Custodian account is invalid or inactive.",
        status: 409,
      },
      ASSET_NOT_AVAILABLE_FOR_MAINTENANCE: {
        message: "Disposed or lost assets cannot be sent for maintenance.",
        status: 400,
      },
      ASSET_ALREADY_UNDER_MAINTENANCE: {
        message: "This asset is already under maintenance.",
        status: 409,
      },
      ACTIVE_MAINTENANCE_EXISTS: {
        message: "This asset already has an active maintenance request.",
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

    console.error("Maintenance request submission error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to submit maintenance request.",
      },
      { status: 500 }
    );
  }
}
