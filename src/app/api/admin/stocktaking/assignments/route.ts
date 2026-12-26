
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

async function getAdmin() {
  const session = await auth();

  if (!session?.user?.id || session.user.role !== "SYSTEM_ADMIN") {
    return null;
  }

  const admin = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true, isActive: true },
  });

  if (!admin || !admin.isActive || admin.role !== "SYSTEM_ADMIN") {
    return null;
  }

  return admin;
}

function errorResponse(message: string, status = 400) {
  return NextResponse.json(
    { success: false, message },
    { status }
  );
}

function optionalId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim();
  return cleaned.length > 0 ? cleaned : null;
}

// GET: Assignments and all dropdown data.
export async function GET(request: NextRequest) {
  try {
    const admin = await getAdmin();

    if (!admin) {
      return errorResponse("Unauthorized access.", 403);
    }

    const exerciseId = request.nextUrl.searchParams.get("exerciseId");

    if (!exerciseId) {
      return errorResponse("Exercise ID is required.");
    }

    const exercise = await prisma.stocktakingExercise.findUnique({
      where: { id: exerciseId },
      select: {
        id: true,
        exerciseNo: true,
        title: true,
        status: true,
      },
    });

    if (!exercise) {
      return errorResponse("Stocktaking exercise not found.", 404);
    }

    const [
      assignments,
      inspectors,
      categories,
      departments,
      locations,
    ] = await Promise.all([
      prisma.stocktakingAssignment.findMany({
        where: { exerciseId },
        orderBy: { assignedAt: "desc" },
        include: {
          inspector: {
            select: {
              id: true,
              username: true,
              fullName: true,
              role: true,
              isActive: true,
            },
          },
          verifications: {
            select: {
              id: true,
              status: true,
            },
          },
        },
      }),

      prisma.user.findMany({
        where: {
          role: "SUBORDINATE",
          isActive: true,
        },
        select: {
          id: true,
          username: true,
          fullName: true,
          managerId: true,
        },
        orderBy: { fullName: "asc" },
      }),

      prisma.assetCategory.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
        },
        orderBy: { name: "asc" },
      }),

      prisma.department.findMany({
        select: {
          id: true,
          name: true,
        },
        orderBy: { name: "asc" },
      }),

      prisma.location.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
        },
        orderBy: { name: "asc" },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        exercise,
        assignments,
        inspectors,
        categories,
        departments,
        locations,
      },
    });
  } catch (error) {
    console.error("STOCKTAKING ASSIGNMENT GET ERROR:", error);

    return errorResponse(
      "Failed to retrieve stocktaking assignments.",
      500
    );
  }
}

// POST: Assign an inspector to a stocktaking exercise.
export async function POST(request: NextRequest) {
  try {
    const admin = await getAdmin();

    if (!admin) {
      return errorResponse("Unauthorized access.", 403);
    }

    let body: Record<string, unknown>;

    try {
      const parsed: unknown = await request.json();

      if (
        typeof parsed !== "object" ||
        parsed === null ||
        Array.isArray(parsed)
      ) {
        return errorResponse("Invalid request body.");
      }

      body = parsed as Record<string, unknown>;
    } catch {
      return errorResponse("Invalid JSON request body.");
    }

    const exerciseId = optionalId(body.exerciseId);
    const inspectorId = optionalId(body.inspectorId);
    const categoryId = optionalId(body.categoryId);
    const departmentId = optionalId(body.departmentId);
    const locationId = optionalId(body.locationId);
    const notes =
      typeof body.notes === "string" ? body.notes.trim() : null;

    if (!exerciseId) {
      return errorResponse("Exercise ID is required.");
    }

    if (!inspectorId) {
      return errorResponse("Inspector ID is required.");
    }

    if (!categoryId && !departmentId && !locationId) {
      return errorResponse(
        "Select at least one assignment scope: category, department or location."
      );
    }

    if (notes && notes.length > 2000) {
      return errorResponse(
        "Assignment notes cannot exceed 2000 characters."
      );
    }

    const exercise = await prisma.stocktakingExercise.findUnique({
      where: { id: exerciseId },
      select: {
        id: true,
        exerciseNo: true,
        title: true,
        status: true,
      },
    });

    if (!exercise) {
      return errorResponse("Stocktaking exercise not found.", 404);
    }

    if (exercise.status !== "DRAFT") {
      return errorResponse(
        "Assignments can only be added while the exercise is in DRAFT status."
      );
    }

    const inspector = await prisma.user.findUnique({
      where: { id: inspectorId },
      select: {
        id: true,
        fullName: true,
        username: true,
        role: true,
        isActive: true,
      },
    });

    if (
      !inspector ||
      inspector.role !== "SUBORDINATE" ||
      !inspector.isActive
    ) {
      return errorResponse(
        "Selected inspector must be an active SUBORDINATE user."
      );
    }

    if (categoryId) {
      const category = await prisma.assetCategory.findUnique({
        where: { id: categoryId },
        select: { id: true, name: true, isActive: true },
      });

      if (!category || !category.isActive) {
        return errorResponse(
          "Selected asset category does not exist or is inactive."
        );
      }
    }

    if (departmentId) {
      const department = await prisma.department.findUnique({
        where: { id: departmentId },
        select: { id: true, name: true },
      });

      if (!department) {
        return errorResponse("Selected department was not found.");
      }
    }

    if (locationId) {
      const location = await prisma.location.findUnique({
        where: { id: locationId },
        select: { id: true, name: true, isActive: true },
      });

      if (!location || !location.isActive) {
        return errorResponse(
          "Selected location does not exist or is inactive."
        );
      }
    }

    const existingAssignment =
      await prisma.stocktakingAssignment.findFirst({
        where: {
          exerciseId,
          inspectorId,
          categoryId,
          departmentId,
          locationId,
        },
        select: { id: true },
      });

    if (existingAssignment) {
      return errorResponse(
        "This inspector already has the same assignment scope in this exercise.",
        409
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const assignment = await tx.stocktakingAssignment.create({
        data: {
          exerciseId,
          inspectorId,
          categoryId,
          departmentId,
          locationId,
          notes,
        },
        include: {
          inspector: {
            select: {
              id: true,
              fullName: true,
              username: true,
              role: true,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          action: "CREATE",
          entity: "STOCKTAKING_ASSIGNMENT",
          entityId: assignment.id,
          description:
            `Assigned ${inspector.fullName} to stocktaking exercise ${exercise.exerciseNo}.`,
          performedByUserId: admin.id,
          metadata: {
            exerciseId,
            exerciseNo: exercise.exerciseNo,
            inspectorId,
            inspectorName: inspector.fullName,
            categoryId,
            departmentId,
            locationId,
            notes,
          },
        },
      });

      return assignment;
    });

    return NextResponse.json(
      {
        success: true,
        message: "Inspector assigned successfully.",
        data: result,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("STOCKTAKING ASSIGNMENT POST ERROR:", error);

    return errorResponse("Failed to assign inspector.", 500);
  }
}
