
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

type ReviewDecision = "APPROVED" | "REJECTED";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // 1. Authentication
    const session = await auth();

    if (!session?.user) {
      return NextResponse.json(
        { success: false, message: "Please login first." },
        { status: 401 }
      );
    }

    const allowedRoles = [
      "HEAD_OF_ICT",
      "HCAM",
      "HEAD_OF_MAINTENANCE_SERVICE",
    ];

    if (!allowedRoles.includes(session.user.role)) {
      return NextResponse.json(
        {
          success: false,
          message: "Only Head Custodians can review movement requests.",
        },
        { status: 403 }
      );
    }

    // 2. Get movement ID
    const { id } = await context.params;

    if (!id || !id.trim()) {
      return NextResponse.json(
        { success: false, message: "Movement ID is required." },
        { status: 400 }
      );
    }

    // 3. Validate request body
    let body: unknown;

    try {
      body = await request.json();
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
        { success: false, message: "Invalid request data." },
        { status: 400 }
      );
    }

    const payload = body as Record<string, unknown>;

    const decision = payload.decision;

    if (
      decision !== "APPROVED" &&
      decision !== "REJECTED"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Decision must be APPROVED or REJECTED.",
        },
        { status: 400 }
      );
    }

    const reviewNotes =
      typeof payload.reviewNotes === "string"
        ? payload.reviewNotes.trim() || null
        : null;

    if (reviewNotes && reviewNotes.length > 2000) {
      return NextResponse.json(
        {
          success: false,
          message: "Review notes cannot exceed 2000 characters.",
        },
        { status: 400 }
      );
    }

    // 4. Review movement inside transaction
    const result = await prisma.$transaction(async (tx) => {
      const head = await tx.user.findUnique({
        where: { id: session.user.id },
        select: {
          id: true,
          role: true,
          isActive: true,
        },
      });

      if (
        !head ||
        !head.isActive ||
        head.role !== session.user.role
      ) {
        throw new Error("HEAD_NOT_AUTHORIZED");
      }

      const movement = await tx.assetMovement.findUnique({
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

      if (!movement) {
        throw new Error("MOVEMENT_NOT_FOUND");
      }

      // 5. Only pending requests can be reviewed
      if (movement.status !== "PENDING") {
        throw new Error("MOVEMENT_ALREADY_REVIEWED");
      }

      // 6. Prevent self-approval
      if (movement.requestedById === head.id) {
        throw new Error("SELF_REVIEW_NOT_ALLOWED");
      }

      // 7. Verify category
      const category = movement.asset.category;

      if (!category.isActive) {
        throw new Error("CATEGORY_INACTIVE");
      }

      const expectedHeadRole =
        categoryHeadRoles[category.code];

      if (
        !expectedHeadRole ||
        category.headCustodianId !== head.id ||
        expectedHeadRole !== head.role
      ) {
        throw new Error("CATEGORY_ACCESS_DENIED");
      }

      // 8. Verify asset has not changed since request submission
      if (
        movement.asset.departmentId !== movement.fromDepartmentId ||
        movement.asset.locationId !== movement.fromLocationId
      ) {
        throw new Error("ASSET_LOCATION_CHANGED");
      }

      if (
        movement.asset.status === "DISPOSED" ||
        movement.asset.status === "LOST"
      ) {
        throw new Error("ASSET_NOT_MOVABLE");
      }

      if (movement.asset.status === "UNDER_MAINTENANCE") {
        throw new Error("ASSET_UNDER_MAINTENANCE");
      }

      // 9. Apply destination only when approved
      if (decision === "APPROVED") {
        if (
          !movement.toDepartmentId &&
          !movement.toLocationId
        ) {
          throw new Error("DESTINATION_REQUIRED");
        }

        if (movement.toDepartmentId) {
          const department = await tx.department.findUnique({
            where: { id: movement.toDepartmentId },
            select: { id: true },
          });

          if (!department) {
            throw new Error("DESTINATION_DEPARTMENT_NOT_FOUND");
          }
        }

        if (movement.toLocationId) {
          const location = await tx.location.findUnique({
            where: { id: movement.toLocationId },
            select: {
              id: true,
              isActive: true,
            },
          });

          if (!location || !location.isActive) {
            throw new Error("DESTINATION_LOCATION_NOT_FOUND");
          }
        }

        await tx.asset.update({
          where: { id: movement.assetId },
          data: {
            departmentId: movement.toDepartmentId,
            locationId: movement.toLocationId,
          },
        });
      }

      // 10. Update movement review
      const reviewedMovement = await tx.assetMovement.update({
        where: { id: movement.id },
        data: {
          status: decision as ReviewDecision,
          reviewedById: head.id,
          reviewedAt: new Date(),
          reviewNotes,
        },
        select: {
          id: true,
          status: true,
          requestNotes: true,
          reviewNotes: true,
          requestedAt: true,
          reviewedAt: true,

          asset: {
            select: {
              id: true,
              assetCode: true,
              name: true,
              departmentId: true,
              locationId: true,
            },
          },

          fromDepartment: {
            select: { id: true, name: true },
          },
          toDepartment: {
            select: { id: true, name: true },
          },
          fromLocation: {
            select: { id: true, name: true },
          },
          toLocation: {
            select: { id: true, name: true },
          },
        },
      });

      // 11. Audit log
      await tx.auditLog.create({
        data: {
          action:
            decision === "APPROVED"
              ? "ASSET_MOVEMENT_APPROVED"
              : "ASSET_MOVEMENT_REJECTED",
          entity: "AssetMovement",
          entityId: movement.id,
          description:
            decision === "APPROVED"
              ? `Asset movement approved for ${movement.asset.assetCode}.`
              : `Asset movement rejected for ${movement.asset.assetCode}.`,
          performedByUserId: head.id,
          metadata: {
            movementId: movement.id,
            assetId: movement.assetId,
            assetCode: movement.asset.assetCode,
            requestedById: movement.requestedById,
            reviewedById: head.id,
            decision,
            fromDepartmentId: movement.fromDepartmentId,
            toDepartmentId: movement.toDepartmentId,
            fromLocationId: movement.fromLocationId,
            toLocationId: movement.toLocationId,
            reviewNotes,
          },
        },
      });

      return reviewedMovement;
    });

    return NextResponse.json({
      success: true,
      message:
        decision === "APPROVED"
          ? "Asset movement approved successfully. Asset location has been updated."
          : "Asset movement rejected successfully. Asset location remains unchanged.",
      movement: result,
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "UNKNOWN_ERROR";

    const errors: Record<
      string,
      { message: string; status: number }
    > = {
      HEAD_NOT_AUTHORIZED: {
        message: "Your account is inactive or unauthorized.",
        status: 403,
      },
      MOVEMENT_NOT_FOUND: {
        message: "Asset movement request was not found.",
        status: 404,
      },
      MOVEMENT_ALREADY_REVIEWED: {
        message: "This movement request has already been reviewed.",
        status: 409,
      },
      SELF_REVIEW_NOT_ALLOWED: {
        message: "You cannot review a movement request that you submitted.",
        status: 403,
      },
      CATEGORY_INACTIVE: {
        message: "The asset category is inactive.",
        status: 409,
      },
      CATEGORY_ACCESS_DENIED: {
        message: "You are not authorized to review this asset category.",
        status: 403,
      },
      ASSET_LOCATION_CHANGED: {
        message: "The asset location has changed since this request was submitted. Please verify the asset's current location.",
        status: 409,
      },
      ASSET_NOT_MOVABLE: {
        message: "Disposed or lost assets cannot be moved.",
        status: 409,
      },
      ASSET_UNDER_MAINTENANCE: {
        message: "An asset under maintenance cannot be moved.",
        status: 409,
      },
      DESTINATION_REQUIRED: {
        message: "A valid destination department or location is required.",
        status: 400,
      },
      DESTINATION_DEPARTMENT_NOT_FOUND: {
        message: "The destination department was not found.",
        status: 404,
      },
      DESTINATION_LOCATION_NOT_FOUND: {
        message: "The destination location was not found or is inactive.",
        status: 404,
      },
    };

    if (errors[errorMessage]) {
      const info = errors[errorMessage];

      return NextResponse.json(
        { success: false, message: info.message },
        { status: info.status }
      );
    }

    console.error("Asset movement review error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to review asset movement request.",
      },
      { status: 500 }
    );
  }
}
