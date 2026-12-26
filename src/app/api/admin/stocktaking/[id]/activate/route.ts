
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
    admin.role !== "SYSTEM_ADMIN" ||
    !admin.isActive
  ) {
    return null;
  }

  return admin;
}

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getAdmin();

    if (!admin) {
      return NextResponse.json(
        { error: "Unauthorized. SYSTEM_ADMIN access required." },
        { status: 403 }
      );
    }

    const { id } = await params;

    if (!id) {
      return NextResponse.json(
        { error: "Stocktaking exercise ID is required." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const exercise = await tx.stocktakingExercise.findUnique({
        where: { id },
        select: {
          id: true,
          exerciseNo: true,
          title: true,
          status: true,
          startDate: true,
          endDate: true,
          _count: {
            select: {
              assignments: true,
            },
          },
        },
      });

      if (!exercise) {
        throw new Error("EXERCISE_NOT_FOUND");
      }

      if (exercise.status !== "DRAFT") {
        throw new Error("EXERCISE_NOT_DRAFT");
      }

      if (exercise._count.assignments < 1) {
        throw new Error("NO_ASSIGNMENTS");
      }

      if (exercise.endDate < exercise.startDate) {
        throw new Error("INVALID_DATE_RANGE");
      }

      // Update only if the exercise is still in DRAFT.
      // This prevents two concurrent activation requests.
      const updated = await tx.stocktakingExercise.updateMany({
        where: {
          id,
          status: "DRAFT",
        },
        data: {
          status: "ACTIVE",
        },
      });

      if (updated.count !== 1) {
        throw new Error("ACTIVATION_CONFLICT");
      }

      await tx.auditLog.create({
        data: {
          action: "ACTIVATE",
          entity: "STOCKTAKING_EXERCISE",
          entityId: exercise.id,
          description: `Stocktaking exercise ${exercise.exerciseNo} activated.`,
          performedByUserId: admin.id,
          metadata: {
            exerciseNo: exercise.exerciseNo,
            title: exercise.title,
            previousStatus: "DRAFT",
            newStatus: "ACTIVE",
            assignmentCount: exercise._count.assignments,
          },
        },
      });

      return {
        id: exercise.id,
        exerciseNo: exercise.exerciseNo,
        title: exercise.title,
        status: "ACTIVE",
        assignmentCount: exercise._count.assignments,
      };
    });

    return NextResponse.json(
      {
        message: "Stocktaking exercise activated successfully.",
        exercise: result,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof Error) {
      const messages: Record<string, { message: string; status: number }> = {
        EXERCISE_NOT_FOUND: {
          message: "Stocktaking exercise not found.",
          status: 404,
        },
        EXERCISE_NOT_DRAFT: {
          message: "Only DRAFT exercises can be activated.",
          status: 409,
        },
        NO_ASSIGNMENTS: {
          message: "Assign at least one inspector before activation.",
          status: 400,
        },
        INVALID_DATE_RANGE: {
          message: "The exercise end date cannot be before its start date.",
          status: 400,
        },
        ACTIVATION_CONFLICT: {
          message: "The exercise status changed. Refresh and try again.",
          status: 409,
        },
      };

      const knownError = messages[error.message];

      if (knownError) {
        return NextResponse.json(
          { error: knownError.message },
          { status: knownError.status }
        );
      }
    }

    console.error("Stocktaking activation error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred while activating the exercise." },
      { status: 500 }
    );
  }
}
