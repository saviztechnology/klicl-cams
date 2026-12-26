
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const headCategoryCodes: Record<string, string[]> = {
  HEAD_OF_ICT: ["ICT"],
  HCAM: ["FUR", "BLD", "VEH"],
  HEAD_OF_MAINTENANCE_SERVICE: ["ELEC", "MACH", "PROD"],
};

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(
  request: Request,
  context: RouteContext
) {
  try {
    // 1. Authenticate user
    const session = await auth();
    const sessionUser = session?.user;

    if (!sessionUser?.id || !sessionUser?.role) {
      return NextResponse.json(
        { success: false, message: "Unauthorized. Please log in." },
        { status: 401 }
      );
    }

    // 2. Confirm Head Custodian role
    const allowedCodes = headCategoryCodes[sessionUser.role];

    if (!allowedCodes) {
      return NextResponse.json(
        {
          success: false,
          message: "Only Head Custodians can approve return to service.",
        },
        { status: 403 }
      );
    }

    // 3. Verify active Head Custodian account
    const head = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: {
        id: true,
        fullName: true,
        role: true,
        isActive: true,
      },
    });

    if (
      !head ||
      !head.isActive ||
      head.role !== sessionUser.role
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Your account is inactive or invalid.",
        },
        { status: 403 }
      );
    }

    // 4. Get maintenance request ID
    const { id } = await context.params;

    if (!id) {
      return NextResponse.json(
        { success: false, message: "Maintenance request ID is required." },
        { status: 400 }
      );
    }

    // 5. Read optional notes
let notes: string | null = null;

const rawBody = await request.text();

if (rawBody.trim()) {
  let body: unknown;

  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid request body." },
      { status: 400 }
    );
  }

  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body)
  ) {
    return NextResponse.json(
      { success: false, message: "Invalid request body." },
      { status: 400 }
    );
  }

  const bodyNotes = (body as { notes?: unknown }).notes;

  if (bodyNotes !== undefined && bodyNotes !== null) {
    if (typeof bodyNotes !== "string") {
      return NextResponse.json(
        { success: false, message: "Notes must be text." },
        { status: 400 }
      );
    }

    notes = bodyNotes.trim() || null;

    if (notes && notes.length > 2000) {
      return NextResponse.json(
        {
          success: false,
          message: "Notes cannot exceed 2000 characters.",
        },
        { status: 400 }
      );
    }
  }
}

    // 6. Perform all state changes in one transaction
    const result = await prisma.$transaction(async (tx) => {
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
                  isActive: true,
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

      const category = maintenance.asset.category;

      // 7. Confirm this category belongs to this Head Custodian
      if (
        !category.isActive ||
        category.headCustodianId !== head.id ||
        !allowedCodes.includes(category.code)
      ) {
        throw new Error("CATEGORY_ACCESS_DENIED");
      }

      // 8. Confirm completion was approved and not already returned
      if (
        maintenance.status !== "COMPLETED" ||
        maintenance.returnedToServiceAt !== null
      ) {
        throw new Error("RETURN_NOT_PENDING");
      }

      if (maintenance.asset.status !== "UNDER_MAINTENANCE") {
        throw new Error("ASSET_STATUS_INVALID");
      }

      // 9. Determine whether the asset has an active assignment
      const activeAssignment = await tx.assetAssignment.findFirst({
        where: {
          assetId: maintenance.assetId,
          status: "ACTIVE",
        },
        select: {
          id: true,
        },
      });

      const restoredAssetStatus = activeAssignment
        ? "ASSIGNED"
        : "AVAILABLE";

      const now = new Date();

      // 10. Update maintenance record conditionally
      const maintenanceUpdate = await tx.maintenance.updateMany({
        where: {
          id,
          status: "COMPLETED",
          returnedToServiceAt: null,
        },
        data: {
          returnReviewedById: head.id,
          returnedToServiceAt: now,
          returnToServiceNotes: notes,
          completedAt: now,
        },
      });

      if (maintenanceUpdate.count !== 1) {
        throw new Error("RETURN_ALREADY_PROCESSED");
      }

      // 11. Restore the asset's operational status
      const assetUpdate = await tx.asset.updateMany({
        where: {
          id: maintenance.assetId,
          status: "UNDER_MAINTENANCE",
        },
        data: {
          status: restoredAssetStatus,
        },
      });

      if (assetUpdate.count !== 1) {
        throw new Error("ASSET_UPDATE_FAILED");
      }

      // 12. Record the action in Audit Log
      await tx.auditLog.create({
        data: {
          action: "MAINTENANCE_RETURNED_TO_SERVICE",
          entity: "Maintenance",
          entityId: maintenance.id,
          description: `Asset ${maintenance.asset.assetCode} returned to service by ${head.fullName}.`,
          performedByUserId: head.id,
          metadata: {
            maintenanceId: maintenance.id,
            assetId: maintenance.assetId,
            assetCode: maintenance.asset.assetCode,
            categoryCode: category.code,
            previousAssetStatus: "UNDER_MAINTENANCE",
            newAssetStatus: restoredAssetStatus,
            activeAssignmentId: activeAssignment?.id ?? null,
            returnToServiceNotes: notes,
            returnedToServiceAt: now.toISOString(),
          },
        },
      });

      return {
        assetCode: maintenance.asset.assetCode,
        assetName: maintenance.asset.name,
        previousStatus: "UNDER_MAINTENANCE",
        newStatus: restoredAssetStatus,
        returnedToServiceAt: now,
      };
    });

    return NextResponse.json({
      success: true,
      message: "Asset successfully returned to service.",
      data: result,
    });
  } catch (error) {
    console.error("RETURN TO SERVICE ERROR:", error);

    const errorMessages: Record<string, { message: string; status: number }> = {
      MAINTENANCE_NOT_FOUND: {
        message: "Maintenance request was not found.",
        status: 404,
      },
      CATEGORY_ACCESS_DENIED: {
        message: "You are not authorized to manage this asset category.",
        status: 403,
      },
      RETURN_NOT_PENDING: {
        message: "This maintenance request is not awaiting return to service.",
        status: 409,
      },
      ASSET_STATUS_INVALID: {
        message: "The asset is not currently under maintenance.",
        status: 409,
      },
      RETURN_ALREADY_PROCESSED: {
        message: "This return request has already been processed.",
        status: 409,
      },
      ASSET_UPDATE_FAILED: {
        message: "Asset status could not be updated. No changes were saved.",
        status: 409,
      },
    };

    if (error instanceof Error && errorMessages[error.message]) {
      const result = errorMessages[error.message];

      return NextResponse.json(
        { success: false, message: result.message },
        { status: result.status }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Failed to return asset to service.",
      },
      { status: 500 }
    );
  }
}
