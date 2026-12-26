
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

function optionalId(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  return value.trim() || null;
}


export async function GET() {
  try {
    // 1. Authentication
    const session = await auth();

    if (!session?.user) {
      return NextResponse.json(
        { success: false, message: "Please login first." },
        { status: 401 }
      );
    }

    const allowedHeadRoles = [
      "HEAD_OF_ICT",
      "HCAM",
      "HEAD_OF_MAINTENANCE_SERVICE",
    ];

    if (!allowedHeadRoles.includes(session.user.role)) {
      return NextResponse.json(
        {
          success: false,
          message: "Only Head Custodians can view pending movement requests.",
        },
        { status: 403 }
      );
    }

    // 2. Verify current Head Custodian account
    const head = await prisma.user.findUnique({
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
      return NextResponse.json(
        {
          success: false,
          message: "Your account is inactive or unauthorized.",
        },
        { status: 403 }
      );
    }

    // 3. Find categories assigned to this Head Custodian
    const categories = await prisma.assetCategory.findMany({
      where: {
        headCustodianId: head.id,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        code: true,
      },
    });

    const allowedCategoryCodes = categories
      .filter(
        (category) =>
          categoryHeadRoles[category.code] === head.role
      )
      .map((category) => category.id);

    if (allowedCategoryCodes.length === 0) {
      return NextResponse.json({
        success: true,
        message: "No asset categories are assigned to you.",
        total: 0,
        movements: [],
      });
    }

    // 4. Get pending movements belonging to assigned categories
    const movements = await prisma.assetMovement.findMany({
      where: {
        status: "PENDING",
        asset: {
          categoryId: {
            in: allowedCategoryCodes,
          },
        },
      },
      orderBy: {
        requestedAt: "asc",
      },
      select: {
        id: true,
        status: true,
        requestNotes: true,
        requestedAt: true,

        asset: {
          select: {
            id: true,
            assetCode: true,
            name: true,
            status: true,
            category: {
              select: {
                id: true,
                name: true,
                code: true,
              },
            },
          },
        },

        requestedBy: {
          select: {
            id: true,
            fullName: true,
            username: true,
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

    return NextResponse.json({
      success: true,
      total: movements.length,
      movements,
    });
  } catch (error) {
    console.error("Pending asset movements error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to retrieve pending asset movements.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    // 1. Authentication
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
          message: "Only subordinate users can submit asset movement requests.",
        },
        { status: 403 }
      );
    }

    // 2. Validate request body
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

    const assetId =
      typeof payload.assetId === "string"
        ? payload.assetId.trim()
        : "";

    const toDepartmentId = optionalId(payload.toDepartmentId);
    const toLocationId = optionalId(payload.toLocationId);

    const requestNotes =
      typeof payload.requestNotes === "string"
        ? payload.requestNotes.trim() || null
        : null;

    if (!assetId) {
      return NextResponse.json(
        { success: false, message: "Asset is required." },
        { status: 400 }
      );
    }

    if (
      toDepartmentId === undefined ||
      toLocationId === undefined
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Destination department and location IDs must be valid.",
        },
        { status: 400 }
      );
    }

    if (!toDepartmentId && !toLocationId) {
      return NextResponse.json(
        {
          success: false,
          message: "A destination department or location is required.",
        },
        { status: 400 }
      );
    }

    if (requestNotes && requestNotes.length > 2000) {
      return NextResponse.json(
        {
          success: false,
          message: "Request notes cannot exceed 2000 characters.",
        },
        { status: 400 }
      );
    }

    // 3. Validate requester and asset inside one transaction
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

      // 4. Verify the category's assigned Head Custodian
      const expectedHeadRole =
        categoryHeadRoles[asset.category.code];

      if (
        !expectedHeadRole ||
        !asset.category.headCustodianId
      ) {
        throw new Error("CATEGORY_HEAD_NOT_CONFIGURED");
      }

      if (
        asset.category.headCustodianId !== submitter.managerId
      ) {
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

      // 5. Check asset status
      if (
        asset.status === "DISPOSED" ||
        asset.status === "LOST"
      ) {
        throw new Error("ASSET_NOT_MOVABLE");
      }

      if (asset.status === "UNDER_MAINTENANCE") {
        throw new Error("ASSET_UNDER_MAINTENANCE");
      }

      // 6. Resolve destination values.
      // If a destination field is omitted, retain its current value.
      const finalDepartmentId =
        toDepartmentId === undefined
          ? asset.departmentId
          : toDepartmentId;

      const finalLocationId =
        toLocationId === undefined
          ? asset.locationId
          : toLocationId;

      if (!finalDepartmentId && !finalLocationId) {
        throw new Error("DESTINATION_REQUIRED");
      }

      if (
        finalDepartmentId === asset.departmentId &&
        finalLocationId === asset.locationId
      ) {
        throw new Error("NO_MOVEMENT_CHANGE");
      }

      // 7. Validate destination department
      if (finalDepartmentId) {
        const department = await tx.department.findUnique({
          where: { id: finalDepartmentId },
          select: { id: true },
        });

        if (!department) {
          throw new Error("DESTINATION_DEPARTMENT_NOT_FOUND");
        }
      }

      // 8. Validate destination location
      if (finalLocationId) {
        const location = await tx.location.findUnique({
          where: { id: finalLocationId },
          select: {
            id: true,
            isActive: true,
          },
        });

        if (!location || !location.isActive) {
          throw new Error("DESTINATION_LOCATION_NOT_FOUND");
        }
      }

      // 9. Prevent multiple pending requests for the same asset
      const existingRequest = await tx.assetMovement.findFirst({
        where: {
          assetId: asset.id,
          status: "PENDING",
        },
        select: { id: true },
      });

      if (existingRequest) {
        throw new Error("PENDING_MOVEMENT_EXISTS");
      }

      // 10. Create movement request.
      // Asset department/location will NOT change here.
      const movement = await tx.assetMovement.create({
        data: {
          assetId: asset.id,
          fromDepartmentId: asset.departmentId,
          toDepartmentId: finalDepartmentId,
          fromLocationId: asset.locationId,
          toLocationId: finalLocationId,
          requestedById: submitter.id,
          status: "PENDING",
          requestNotes,
        },
        select: {
          id: true,
          status: true,
          requestNotes: true,
          requestedAt: true,
          asset: {
            select: {
              id: true,
              assetCode: true,
              name: true,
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
          action: "ASSET_MOVEMENT_REQUEST_SUBMITTED",
          entity: "AssetMovement",
          entityId: movement.id,
          description: `Asset movement request submitted for ${asset.assetCode}.`,
          performedByUserId: submitter.id,
          metadata: {
            assetId: asset.id,
            assetCode: asset.assetCode,
            fromDepartmentId: asset.departmentId,
            toDepartmentId: finalDepartmentId,
            fromLocationId: asset.locationId,
            toLocationId: finalLocationId,
            approvalHeadId: head.id,
            initialStatus: "PENDING",
          },
        },
      });

      return movement;
    });

    return NextResponse.json(
      {
        success: true,
        message:
          "Asset movement request submitted successfully for Head Custodian approval.",
        movement: result,
      },
      { status: 201 }
    );
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "UNKNOWN_ERROR";

    const errors: Record<
      string,
      { message: string; status: number }
    > = {
      SUBMITTER_NOT_AUTHORIZED: {
        message: "Your account is not authorized to submit movement requests.",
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
        message:
          "You cannot move an asset managed by another Head Custodian.",
        status: 403,
      },
      CATEGORY_HEAD_INVALID: {
        message:
          "The assigned Head Custodian account is invalid or inactive.",
        status: 409,
      },
      ASSET_NOT_MOVABLE: {
        message: "Disposed or lost assets cannot be moved.",
        status: 400,
      },
      ASSET_UNDER_MAINTENANCE: {
        message: "An asset under maintenance cannot be moved.",
        status: 409,
      },
      DESTINATION_REQUIRED: {
        message: "A valid destination department or location is required.",
        status: 400,
      },
      NO_MOVEMENT_CHANGE: {
        message: "The destination is the same as the current asset location.",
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
      PENDING_MOVEMENT_EXISTS: {
        message: "This asset already has a pending movement request.",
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

    console.error("Asset movement submission error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to submit asset movement request.",
      },
      { status: 500 }
    );
  }
}
