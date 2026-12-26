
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
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { success: false, message: "Account is inactive or unavailable" },
        { status: 403 }
      );
    }

    const requests = await prisma.maintenance.findMany({
      where: {
        submittedById: user.id,
      },
      include: {
        asset: {
          include: {
            category: true,
            department: true,
            location: true,
          },
        },

        reviewedBy: {
          select: {
            fullName: true,
          },
        },

        completionReviewedBy: {
          select: {
            fullName: true,
          },
        },

        completionSubmittedBy: {
          select: {
            fullName: true,
          },
        },
      },
      orderBy: {
        reportedAt: "desc",
      },
    });

    return NextResponse.json({
      success: true,
      count: requests.length,
      requests,
    });
  } catch (error) {
    console.error("MY_MAINTENANCE_REQUESTS_ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load maintenance requests.",
      },
      { status: 500 }
    );
  }
}
