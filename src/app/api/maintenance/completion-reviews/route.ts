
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

const allowedRoles = [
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
        { success: false, message: "Unauthorized. Please login first." },
        { status: 401 }
      );
    }

    const head = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        fullName: true,
        role: true,
        isActive: true,
        managedCategories: {
          where: { isActive: true },
          select: {
            id: true,
            code: true,
          },
        },
      },
    });

    if (
      !head ||
      !head.isActive ||
      head.role !== session.user.role ||
      !allowedRoles.includes(head.role)
    ) {
      return NextResponse.json(
        { success: false, message: "Your account is not authorized." },
        { status: 403 }
      );
    }

    const managedCategoryIds = head.managedCategories
      .filter(
        (category) => categoryHeadRoles[category.code] === head.role
      )
      .map((category) => category.id);

    if (managedCategoryIds.length === 0) {
      return NextResponse.json({
        success: true,
        headCustodian: {
          id: head.id,
          fullName: head.fullName,
          role: head.role,
        },
        count: 0,
        completionReviews: [],
      });
    }

    const completionReviews = await prisma.maintenance.findMany({
      where: {
        status: "COMPLETION_SUBMITTED",
        asset: {
          categoryId: {
            in: managedCategoryIds,
          },
          category: {
            headCustodianId: head.id,
            isActive: true,
          },
        },
      },
      orderBy: {
        completionSubmittedAt: "asc",
      },
      select: {
        id: true,
        title: true,
        description: true,
        type: true,
        status: true,
        reportedAt: true,
        startedAt: true,
        completionDescription: true,
        completionSubmittedAt: true,
        providerType: true,
        technicianName: true,
        serviceCompany: true,
        serviceProvider: true,
        cost: true,
        currency: true,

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
                name: true,
                code: true,
              },
            },
            location: {
              select: {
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

        completionSubmittedBy: {
          select: {
            id: true,
            username: true,
            fullName: true,
          },
        },

        reviewedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      headCustodian: {
        id: head.id,
        fullName: head.fullName,
        role: head.role,
      },
      count: completionReviews.length,
      completionReviews,
    });
  } catch (error) {
    console.error("MAINTENANCE_COMPLETION_REVIEWS_ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load maintenance completion reviews.",
      },
      { status: 500 }
    );
  }
}
