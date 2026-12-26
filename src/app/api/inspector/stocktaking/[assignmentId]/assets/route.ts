
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: NextRequest,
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

    // 2. Confirm this assignment belongs to the logged-in inspector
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
        notes: true,
        exercise: {
          select: {
            id: true,
            exerciseNo: true,
            title: true,
            status: true,
            startDate: true,
            endDate: true,
          },
        },
      },
    });

    if (!assignment) {
      return NextResponse.json(
        {
          error:
            "Assignment not found, not assigned to you, or its exercise is not active.",
        },
        { status: 404 }
      );
    }

    // 3. Build asset scope from the assignment.
    // When multiple scope fields are supplied, all must match.
    const assets = await prisma.asset.findMany({
      where: {
        ...(assignment.categoryId
          ? { categoryId: assignment.categoryId }
          : {}),
        ...(assignment.departmentId
          ? { departmentId: assignment.departmentId }
          : {}),
        ...(assignment.locationId
          ? { locationId: assignment.locationId }
          : {}),
        status: {
          not: "DISPOSED",
        },
      },
      orderBy: {
        assetCode: "asc",
      },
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

    // 4. Retrieve previous verification records for these assets
    const assetIds = assets.map((asset) => asset.id);

    const verifications =
      assetIds.length > 0
        ? await prisma.stocktakingVerification.findMany({
            where: {
              exerciseId: assignment.exerciseId,
              assetId: {
                in: assetIds,
              },
            },
            select: {
              id: true,
              assetId: true,
              status: true,
              observedCondition: true,
              observedAssetCode: true,
              observedName: true,
              observedLocation: true,
              notes: true,
              createdAt: true,
            },
          })
        : [];

    const verificationMap = new Map(
      verifications.map((verification) => [
        verification.assetId,
        verification,
      ])
    );

    // 5. Attach verification status to each asset
    const result = assets.map((asset) => ({
      ...asset,
      verification: verificationMap.get(asset.id) ?? null,
      verificationProgress: verificationMap.has(asset.id)
        ? "VERIFIED"
        : "PENDING",
    }));

    return NextResponse.json({
      assignment: {
        id: assignment.id,
        notes: assignment.notes,
        scope: {
          categoryId: assignment.categoryId,
          departmentId: assignment.departmentId,
          locationId: assignment.locationId,
        },
      },
      exercise: assignment.exercise,
      summary: {
        totalAssets: assets.length,
        verifiedAssets: verifications.length,
        pendingAssets: assets.length - verifications.length,
      },
      assets: result,
    });
  } catch (error) {
    console.error("Inspector stocktaking assets error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred while loading assigned assets." },
      { status: 500 }
    );
  }
}
