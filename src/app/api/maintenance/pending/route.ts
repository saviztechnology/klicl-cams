
import { NextResponse, connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";

const categoryHeadRoles: Record<string, string> = {
  ICT: "HEAD_OF_ICT",
  FUR: "HCAM",
  BLD: "HCAM",
  VEH: "HCAM",
  ELEC: "HEAD_OF_MAINTENANCE_SERVICE",
  MACH: "HEAD_OF_MAINTENANCE_SERVICE",
  PROD: "HEAD_OF_MAINTENANCE_SERVICE",
};

const headRoles = [
  "HEAD_OF_ICT",
  "HCAM",
  "HEAD_OF_MAINTENANCE_SERVICE",
];

export async function GET() {
  await connection();

  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, message: "Please login first." },
        { status: 401 }
      );
    }

    const reviewer = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        role: true,
        isActive: true,
        managedCategories: {
          where: { isActive: true },
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
      },
    });

    if (!reviewer || !reviewer.isActive) {
      return NextResponse.json(
        { success: false, message: "Your account is inactive or invalid." },
        { status: 403 }
      );
    }

    if (
      reviewer.role !== session.user.role ||
      !headRoles.includes(reviewer.role)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "You are not authorized to view pending maintenance requests.",
        },
        { status: 403 }
      );
    }

    const managedCategoryIds = reviewer.managedCategories
      .filter(
        (category) => categoryHeadRoles[category.code] === reviewer.role
      )
      .map((category) => category.id);

    if (managedCategoryIds.length === 0) {
      return NextResponse.json({
        success: true,
        count: 0,
        maintenanceRequests: [],
      });
    }

    const maintenanceRequests = await prisma.maintenance.findMany({
      where: {
        status: "REPORTED",
        asset: {
          categoryId: {
            in: managedCategoryIds,
          },
        },
      },
      include: {
        asset: {
          select: {
            id: true,
            assetCode: true,
            name: true,
            manufacturer: true,
            model: true,
            serialNumber: true,
            status: true,
            condition: true,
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
        },
        submittedBy: {
          select: {
            id: true,
            username: true,
            fullName: true,
          },
        },
      },
      orderBy: {
        reportedAt: "asc",
      },
    });

    return NextResponse.json({
      success: true,
      count: maintenanceRequests.length,
      maintenanceRequests,
    });
  } catch (error) {
    console.error("Pending maintenance requests error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to retrieve pending maintenance requests.",
      },
      { status: 500 }
    );
  }
}
