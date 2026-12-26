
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
    select: {
      id: true,
      role: true,
      isActive: true,
    },
  });

  if (
    !admin ||
    !admin.isActive ||
    admin.role !== "SYSTEM_ADMIN"
  ) {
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

function generateExerciseNo() {
  const date = new Date();

  const datePart = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("");

  const randomPart = Math.random()
    .toString(36)
    .substring(2, 7)
    .toUpperCase();

  return `STK-${datePart}-${randomPart}`;
}

// GET: Retrieve all stocktaking exercises.
export async function GET() {
  try {
    const admin = await getAdmin();

    if (!admin) {
      return errorResponse("Unauthorized access.", 403);
    }

    const exercises = await prisma.stocktakingExercise.findMany({
      orderBy: {
        createdAt: "desc",
      },
      include: {
        _count: {
          select: {
            assignments: true,
            verifications: true,
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      data: exercises,
    });
  } catch (error) {
    console.error("STOCKTAKING GET ERROR:", error);

    return errorResponse(
      "Failed to retrieve stocktaking exercises.",
      500
    );
  }
}

// POST: Create a new stocktaking exercise.
export async function POST(request: NextRequest) {
  try {
    const admin = await getAdmin();

    if (!admin) {
      return errorResponse("Unauthorized access.", 403);
    }

    let body: Record<string, unknown>;

    try {
      const parsedBody: unknown = await request.json();

      if (
        typeof parsedBody !== "object" ||
        parsedBody === null ||
        Array.isArray(parsedBody)
      ) {
        return errorResponse("Invalid request body.");
      }

      body = parsedBody as Record<string, unknown>;
    } catch {
      return errorResponse("Invalid JSON request body.");
    }

    const title =
      typeof body.title === "string"
        ? body.title.trim()
        : "";

    const description =
      typeof body.description === "string"
        ? body.description.trim()
        : null;

    if (!title) {
      return errorResponse("Exercise title is required.");
    }

    if (title.length > 150) {
      return errorResponse(
        "Exercise title cannot exceed 150 characters."
      );
    }

    if (
      description !== null &&
      description.length > 2000
    ) {
      return errorResponse(
        "Description cannot exceed 2000 characters."
      );
    }

    // Both dates are required by the Prisma schema.
    if (
      typeof body.startDate !== "string" ||
      !body.startDate.trim()
    ) {
      return errorResponse("Start date is required.");
    }

    if (
      typeof body.endDate !== "string" ||
      !body.endDate.trim()
    ) {
      return errorResponse("End date is required.");
    }

    const startDate = new Date(body.startDate);
    const endDate = new Date(body.endDate);

    if (Number.isNaN(startDate.getTime())) {
      return errorResponse("Invalid start date.");
    }

    if (Number.isNaN(endDate.getTime())) {
      return errorResponse("Invalid end date.");
    }

    if (endDate < startDate) {
      return errorResponse(
        "End date cannot be earlier than start date."
      );
    }

    const exerciseNo = generateExerciseNo();

    const result = await prisma.$transaction(async (tx) => {
      const exercise = await tx.stocktakingExercise.create({
        data: {
          exerciseNo,
          title,
          description,
          status: "DRAFT",
          startDate,
          endDate,
          createdById: admin.id,
        },
      });

      await tx.auditLog.create({
        data: {
          action: "CREATE",
          entity: "STOCKTAKING_EXERCISE",
          entityId: exercise.id,
          description: `Created stocktaking exercise ${exercise.exerciseNo}: ${exercise.title}`,
          performedByUserId: admin.id,
          metadata: {
            exerciseNo: exercise.exerciseNo,
            title: exercise.title,
            status: exercise.status,
            startDate: startDate.toISOString(),
            endDate: endDate.toISOString(),
          },
        },
      });

      return exercise;
    });

    return NextResponse.json(
      {
        success: true,
        message: "Stocktaking exercise created successfully.",
        data: result,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("STOCKTAKING POST ERROR:", error);

    return errorResponse(
      "Failed to create stocktaking exercise.",
      500
    );
  }
}
