
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{
    assignmentId: string;
  }>;
};

export async function POST(
  _request: Request,
  context: RouteContext
) {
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

    const { assignmentId } = await context.params;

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
        readAt: true,
      },
    });

    if (!assignment) {
      return NextResponse.json(
        { error: "Assignment not found or access denied." },
        { status: 404 }
      );
    }

    if (assignment.readAt) {
      return NextResponse.json({
        success: true,
        alreadyRead: true,
        message: "Notification has already been read.",
      });
    }

    await prisma.stocktakingAssignment.update({
      where: {
        id: assignment.id,
      },
      data: {
        readAt: new Date(),
      },
    });

    return NextResponse.json({
      success: true,
      alreadyRead: false,
      message: "Notification marked as read.",
    });
  } catch (error) {
    console.error("[INSPECTOR STOCKTAKING READ ERROR]", error);

    return NextResponse.json(
      { error: "Failed to mark notification as read." },
      { status: 500 }
    );
  }
}
