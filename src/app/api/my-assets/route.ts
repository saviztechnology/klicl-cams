import { NextResponse, connection } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  await connection();

  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, message: "Not authenticated" },
        { status: 401 }
      );
    }

    if (session.user.role !== "SUBORDINATE") {
      return NextResponse.json(
        { success: false, message: "Access denied" },
        { status: 403 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        isActive: true,
        employeeId: true,
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { success: false, message: "Account is inactive or unavailable" },
        { status: 403 }
      );
    }

    if (!user.employeeId) {
      return NextResponse.json(
        {
          success: false,
          message: "Your account is not linked to an employee record.",
        },
        { status: 400 }
      );
    }

    const assignments = await prisma.assetAssignment.findMany({
      where: {
        assignedToId: user.employeeId,
        status: "ACTIVE",
      },
      include: {
        asset: {
          include: {
            category: true,
            department: true,
            location: true,
          },
        },
      },
      orderBy: {
        assignedAt: "desc",
      },
    });

    return NextResponse.json({
      success: true,
      assets: assignments.map((assignment) => ({
        assignmentId: assignment.id,
        assignedAt: assignment.assignedAt,
        notes: assignment.notes,
        asset: assignment.asset,
      })),
    });
  } catch (error) {
    console.error("MY_ASSETS_GET_ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to load assigned assets." },
      { status: 500 }
    );
  }
}
