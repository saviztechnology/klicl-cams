
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ assignmentId: string }> }
) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Unauthorized. Please log in." },
        { status: 401 }
      );
    }

    if (session.user.role !== "SUBORDINATE") {
      return NextResponse.json(
        { error: "Only assigned Inspectors can submit stocktaking assignments." },
        { status: 403 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, isActive: true },
    });

    if (!user?.isActive) {
      return NextResponse.json(
        { error: "Your account is inactive." },
        { status: 403 }
      );
    }

    const { assignmentId } = await params;

    const result = await prisma.$transaction(async (tx) => {
      const assignment = await tx.stocktakingAssignment.findFirst({
        where: {
          id: assignmentId,
          inspectorId: user.id,
        },
        include: {
          exercise: true,
        },
      });

      if (!assignment) {
        throw new Error("ASSIGNMENT_NOT_FOUND");
      }

      if (assignment.exercise.status !== "ACTIVE") {
        throw new Error("EXERCISE_NOT_ACTIVE");
      }

      // If not previously submitted, validate all assigned assets.
      if (!assignment.completedAt) {
        const assetWhere = {
          status: { not: "DISPOSED" as const },
          ...(assignment.categoryId
            ? { categoryId: assignment.categoryId }
            : {}),
          ...(assignment.departmentId
            ? { departmentId: assignment.departmentId }
            : {}),
          ...(assignment.locationId
            ? { locationId: assignment.locationId }
            : {}),
        };

        const assignedAssets = await tx.asset.findMany({
          where: assetWhere,
          select: { id: true },
        });

        if (assignedAssets.length === 0) {
          throw new Error("NO_ASSETS_IN_SCOPE");
        }

        const assetIds = assignedAssets.map((asset) => asset.id);

        const verifiedCount = await tx.stocktakingVerification.count({
          where: {
            assignmentId: assignment.id,
            exerciseId: assignment.exerciseId,
            assetId: { in: assetIds },
          },
        });

        const pendingCount = assignedAssets.length - verifiedCount;

        if (pendingCount > 0) {
          throw new Error(`PENDING_ASSETS:${pendingCount}`);
        }

        await tx.stocktakingAssignment.update({
          where: { id: assignment.id },
          data: { completedAt: new Date() },
        });
      }

      // Recheck ALL assignments belonging to this exercise.
      const assignments = await tx.stocktakingAssignment.findMany({
        where: {
          exerciseId: assignment.exerciseId,
        },
        select: {
          id: true,
          completedAt: true,
        },
      });

      const totalAssignments = assignments.length;

      const remainingAssignments = assignments.filter(
        (item) => !item.completedAt
      ).length;

      let exerciseMovedToReview = false;

      if (totalAssignments > 0 && remainingAssignments === 0) {
        await tx.stocktakingExercise.update({
          where: { id: assignment.exerciseId },
          data: {
            status: "UNDER_REVIEW",
          },
        });

        exerciseMovedToReview = true;
      }

      return {
        assignmentId: assignment.id,
        exerciseId: assignment.exerciseId,
        exerciseNo: assignment.exercise.exerciseNo,
        totalAssignments,
        remainingAssignments,
        exerciseMovedToReview,
        assignmentAlreadySubmitted: Boolean(assignment.completedAt),
      };
    });

    return NextResponse.json({
      success: true,
      message: result.exerciseMovedToReview
        ? "All assignments are complete. The exercise is now awaiting Head Custodian review."
        : result.remainingAssignments > 0
          ? "Assignment submitted. Other assignments are still pending."
          : "Assignment submission processed successfully.",
      data: result,
    });
  } catch (error) {
    console.error("[INSPECTOR STOCKTAKING SUBMISSION]", error);

    if (error instanceof Error) {
      if (error.message === "ASSIGNMENT_NOT_FOUND") {
        return NextResponse.json(
          { error: "Assignment not found or not assigned to your account." },
          { status: 404 }
        );
      }

      if (error.message === "EXERCISE_NOT_ACTIVE") {
        return NextResponse.json(
          { error: "This stocktaking exercise is not active." },
          { status: 400 }
        );
      }

      if (error.message === "NO_ASSETS_IN_SCOPE") {
        return NextResponse.json(
          {
            error:
              "There are no registered assets in this assignment scope. Please contact the administrator.",
          },
          { status: 400 }
        );
      }

      if (error.message.startsWith("PENDING_ASSETS:")) {
        const pendingCount = Number(error.message.split(":")[1]);

        return NextResponse.json(
          {
            error: `You still have ${pendingCount} registered asset(s) pending verification.`,
            pendingCount,
          },
          { status: 400 }
        );
      }
    }

    return NextResponse.json(
      {
        error:
          "An unexpected error occurred while submitting the assignment.",
      },
      { status: 500 }
    );
  }
}
