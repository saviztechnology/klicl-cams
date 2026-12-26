
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const allowedStatuses = [
  "VERIFIED",
  "MISSING",
  "CONDITION_MISMATCH",
  "LOCATION_MISMATCH",
  "DETAILS_MISMATCH",
  "NOT_IN_REGISTER",
  "EXCLUDED",
] as const;

const allowedConditions = [
  "NEW",
  "GOOD",
  "FAIR",
  "POOR",
  "DAMAGED",
] as const;

function cleanOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim();
  return cleaned.length > 0 ? cleaned : null;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ assignmentId: string }> }
) {
  try {
    // 1. Authenticate inspector
    const session = await auth();

    if (!session?.user?.id || session.user.role !== "SUBORDINATE") {
      return NextResponse.json(
        { error: "Unauthorized. Inspector access required." },
        { status: 403 }
      );
    }

    const inspector = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        role: true,
        isActive: true,
      },
    });

    if (
      !inspector ||
      inspector.role !== "SUBORDINATE" ||
      !inspector.isActive
    ) {
      return NextResponse.json(
        { error: "Your inspector account is inactive or unauthorized." },
        { status: 403 }
      );
    }

    const { assignmentId } = await params;

    if (!assignmentId) {
      return NextResponse.json(
        { error: "Assignment ID is required." },
        { status: 400 }
      );
    }

    // 2. Parse and validate request body
    let body: Record<string, unknown>;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const assetId = cleanOptionalString(body.assetId);
    const status = cleanOptionalString(body.status);
    const observedCondition = cleanOptionalString(body.observedCondition);
    const observedAssetCode = cleanOptionalString(body.observedAssetCode);
    const observedName = cleanOptionalString(body.observedName);
    const observedLocation = cleanOptionalString(body.observedLocation);
    const notes = cleanOptionalString(body.notes);

    if (!status || !allowedStatuses.includes(status as typeof allowedStatuses[number])) {
      return NextResponse.json(
        { error: "A valid verification status is required." },
        { status: 400 }
      );
    }

    if (
      observedCondition &&
      !allowedConditions.includes(
        observedCondition as typeof allowedConditions[number]
      )
    ) {
      return NextResponse.json(
        { error: "Invalid observed asset condition." },
        { status: 400 }
      );
    }

    if (notes && notes.length > 2000) {
      return NextResponse.json(
        { error: "Notes cannot exceed 2000 characters." },
        { status: 400 }
      );
    }

    if (
      observedAssetCode && observedAssetCode.length > 100 ||
      observedName && observedName.length > 200 ||
      observedLocation && observedLocation.length > 200
    ) {
      return NextResponse.json(
        { error: "One or more observed fields exceed the allowed length." },
        { status: 400 }
      );
    }

    if (status === "NOT_IN_REGISTER" && assetId) {
      return NextResponse.json(
        {
          error:
            "For NOT_IN_REGISTER, do not provide an official assetId.",
        },
        { status: 400 }
      );
    }

    if (status !== "NOT_IN_REGISTER" && !assetId) {
      return NextResponse.json(
        {
          error:
            "An official assetId is required for this verification status.",
        },
        { status: 400 }
      );
    }

    if (
      status === "NOT_IN_REGISTER" &&
      (!observedAssetCode || !observedName)
    ) {
      return NextResponse.json(
        {
          error:
            "Provide the observed asset code and name for an unregistered asset.",
        },
        { status: 400 }
      );
    }

    // 3. Confirm assignment belongs to this inspector and exercise is active
    const assignment = await prisma.stocktakingAssignment.findFirst({
      where: {
        id: assignmentId,
        inspectorId: inspector.id,
        exercise: {
          status: "ACTIVE",
        },
      },
      select: {
        id: true,
        exerciseId: true,
        categoryId: true,
        departmentId: true,
        locationId: true,
        exercise: {
          select: {
            exerciseNo: true,
            title: true,
          },
        },
      },
    });

    if (!assignment) {
      return NextResponse.json(
        {
          error:
            "Assignment not found, not assigned to you, or exercise is not active.",
        },
        { status: 404 }
      );
    }

    // 4. Load official asset, if this is a registered asset
    let asset = null;

    if (assetId) {
      asset = await prisma.asset.findUnique({
        where: { id: assetId },
        select: {
          id: true,
          assetCode: true,
          name: true,
          description: true,
          manufacturer: true,
          model: true,
          serialNumber: true,
          status: true,
          condition: true,
          categoryId: true,
          departmentId: true,
          locationId: true,
          category: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
          department: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
          location: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
        },
      });

      if (!asset) {
        return NextResponse.json(
          { error: "Asset not found in the official Asset Register." },
          { status: 404 }
        );
      }

      // 5. Enforce every scope field assigned to this inspector
      if (
        assignment.categoryId &&
        asset.categoryId !== assignment.categoryId
      ) {
        return NextResponse.json(
          { error: "This asset is outside your assigned category." },
          { status: 403 }
        );
      }

      if (
        assignment.departmentId &&
        asset.departmentId !== assignment.departmentId
      ) {
        return NextResponse.json(
          { error: "This asset is outside your assigned department." },
          { status: 403 }
        );
      }

      if (
        assignment.locationId &&
        asset.locationId !== assignment.locationId
      ) {
        return NextResponse.json(
          { error: "This asset is outside your assigned location." },
          { status: 403 }
        );
      }

      if (asset.status === "DISPOSED") {
        return NextResponse.json(
          { error: "Disposed assets cannot be verified in this exercise." },
          { status: 400 }
        );
      }
    }

    // 6. Save verification and audit record atomically
    const verification = await prisma.$transaction(async (tx) => {
      const created = await tx.stocktakingVerification.create({
        data: {
          exerciseId: assignment.exerciseId,
          assignmentId: assignment.id,
          assetId: asset?.id ?? null,
          status: status as typeof allowedStatuses[number],
          observedCondition: observedCondition
            ? observedCondition as typeof allowedConditions[number]
            : null,
          observedAssetCode,
          observedName,
          observedLocation,
          notes,
          expectedSnapshot: asset
            ? {
                assetCode: asset.assetCode,
                name: asset.name,
                description: asset.description,
                manufacturer: asset.manufacturer,
                model: asset.model,
                serialNumber: asset.serialNumber,
                status: asset.status,
                condition: asset.condition,
                categoryId: asset.categoryId,
                categoryName: asset.category.name,
                departmentId: asset.departmentId,
                departmentName: asset.department?.name ?? null,
                locationId: asset.locationId,
                locationName: asset.location?.name ?? null,
              }
            : undefined,
          observedSnapshot: {
            assetCode: observedAssetCode,
            name: observedName,
            condition: observedCondition,
            location: observedLocation,
            notes,
          },
        },
      });

      await tx.auditLog.create({
        data: {
          action: "CREATE",
          entity: "STOCKTAKING_VERIFICATION",
          entityId: created.id,
          description:
            `Inspector recorded ${status} for ${
              asset?.assetCode ?? observedAssetCode
            } in exercise ${assignment.exercise.exerciseNo}.`,
          performedByUserId: inspector.id,
          metadata: {
            exerciseId: assignment.exerciseId,
            exerciseNo: assignment.exercise.exerciseNo,
            assignmentId: assignment.id,
            assetId: asset?.id ?? null,
            assetCode: asset?.assetCode ?? observedAssetCode,
            verificationStatus: status,
          },
        },
      });

      return created;
    });

    return NextResponse.json(
      {
        message: "Asset verification recorded successfully.",
        verification,
      },
      { status: 201 }
    );
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          error:
            "This asset has already been verified in this stocktaking exercise.",
        },
        { status: 409 }
      );
    }

    console.error("Stocktaking verification error:", error);

    return NextResponse.json(
      {
        error:
          "An unexpected error occurred while recording the verification.",
      },
      { status: 500 }
    );
  }
}
