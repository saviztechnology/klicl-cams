
import { NextResponse, connection } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  await connection();

  try {
    const session = await auth();

    if (!session?.user?.id || session.user.role !== "SUBORDINATE") {
      return NextResponse.json(
        { error: "Unauthorized. Inspector access required." },
        { status: 401 }
      );
    }

    const inspector = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        username: true,
        fullName: true,
        role: true,
        isActive: true,
      },
    });

    if (
      !inspector ||
      !inspector.isActive ||
      inspector.role !== "SUBORDINATE"
    ) {
      return NextResponse.json(
        { error: "Inspector account is inactive or unavailable." },
        { status: 403 }
      );
    }

    // Only active stocktaking exercises are visible to Inspectors.
    const assignments = await prisma.stocktakingAssignment.findMany({
      where: {
        inspectorId: inspector.id,
        exercise: {
          status: "ACTIVE",
        },
      },
      orderBy: {
        assignedAt: "desc",
      },
      select: {
        id: true,
        exerciseId: true,
        categoryId: true,
        departmentId: true,
        locationId: true,
        notes: true,
        assignedAt: true,
        completedAt: true,
        readAt: true,

        exercise: {
          select: {
            id: true,
            exerciseNo: true,
            title: true,
            description: true,
            status: true,
            startDate: true,
            endDate: true,
          },
        },

        verifications: {
          select: {
            id: true,
            status: true,
            assetId: true,
          },
        },
      },
    });

    const categoryIds = [
      ...new Set(
        assignments
          .map((item) => item.categoryId)
          .filter((id): id is string => id !== null)
      ),
    ];

    const departmentIds = [
      ...new Set(
        assignments
          .map((item) => item.departmentId)
          .filter((id): id is string => id !== null)
      ),
    ];

    const locationIds = [
      ...new Set(
        assignments
          .map((item) => item.locationId)
          .filter((id): id is string => id !== null)
      ),
    ];

    const [categories, departments, locations] = await Promise.all([
      prisma.assetCategory.findMany({
        where: { id: { in: categoryIds } },
        select: {
          id: true,
          name: true,
          code: true,
        },
      }),

      prisma.department.findMany({
        where: { id: { in: departmentIds } },
        select: {
          id: true,
          name: true,
          code: true,
        },
      }),

      prisma.location.findMany({
        where: { id: { in: locationIds } },
        select: {
          id: true,
          name: true,
          code: true,
          type: true,
        },
      }),
    ]);

    const categoryMap = new Map(
      categories.map((item) => [item.id, item])
    );

    const departmentMap = new Map(
      departments.map((item) => [item.id, item])
    );

    const locationMap = new Map(
      locations.map((item) => [item.id, item])
    );

    const formattedAssignments = assignments.map((assignment) => {
      const verifiedAssets = assignment.verifications.filter(
        (verification) => verification.assetId !== null
      ).length;

      return {
        id: assignment.id,
        exercise: assignment.exercise,

        scope: {
          category: assignment.categoryId
            ? categoryMap.get(assignment.categoryId) ?? null
            : null,

          department: assignment.departmentId
            ? departmentMap.get(assignment.departmentId) ?? null
            : null,

          location: assignment.locationId
            ? locationMap.get(assignment.locationId) ?? null
            : null,
        },

        notes: assignment.notes,
        assignedAt: assignment.assignedAt,
        completedAt: assignment.completedAt,
        readAt: assignment.readAt,

        verificationSummary: {
          totalVerificationRecords: assignment.verifications.length,
          verifiedAssets,
        },
      };
    });

    const unreadNotifications = formattedAssignments.filter(
      (assignment) => assignment.readAt === null
    ).length;

    return NextResponse.json({
      inspector: {
        id: inspector.id,
        username: inspector.username,
        fullName: inspector.fullName,
      },

      summary: {
        totalAssignments: formattedAssignments.length,
        unreadNotifications,
      },

      assignments: formattedAssignments,
    });
  } catch (error) {
    console.error("[INSPECTOR STOCKTAKING GET ERROR]", error);

    return NextResponse.json(
      { error: "Failed to load Inspector stocktaking assignments." },
      { status: 500 }
    );
  }
}
