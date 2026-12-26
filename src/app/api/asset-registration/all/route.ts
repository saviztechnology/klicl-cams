
import { NextResponse, connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";

const categoryHeadRoles: Record<string, string> = {
  ICT: "HEAD_OF_ICT",
  FUR: "HCAM",
  BLD: "HCAM",
  VEH: "HCAM",
  ELEC: "HEAD_OF_MAINTENANCE_SERVICE",
  MACH: "HEAD_OF_MAINTENANCE_SERVICE",
  PROD: "HEAD_OF_MAINTENANCE_SERVICE",
};

export async function GET() {
  await connection();

  try {
    const session = await auth();

    if (!session?.user?.id || !session.user.role) {
      return NextResponse.json(
        { success: false, message: "Please login first." },
        { status: 401 }
      );
    }

    const role = session.user.role;

    const canViewAll =
      role === "SYSTEM_ADMIN" ||
      role === "MANAGING_DIRECTOR" ||
      role === "HEAD_OF_FINANCE";

    const canViewAssigned =
      role === "HEAD_OF_ICT" ||
      role === "HCAM" ||
      role === "HEAD_OF_MAINTENANCE_SERVICE";

    if (!canViewAll && !canViewAssigned) {
      return NextResponse.json(
        {
          success: false,
          message: "You are not authorized to view these registration requests.",
        },
        { status: 403 }
      );
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        role: true,
        isActive: true,
      },
    });

    if (
      !currentUser ||
      !currentUser.isActive ||
      currentUser.role !== role
    ) {
      return NextResponse.json(
        { success: false, message: "Your account is inactive or invalid." },
        { status: 403 }
      );
    }

    const requests = await prisma.assetRegistrationRequest.findMany({
      where: {
        ...(canViewAssigned
          ? {
              category: {
                isActive: true,
                headCustodianId: currentUser.id,
              },
            }
          : {}),
      },
      orderBy: {
        submittedAt: "desc",
      },
      include: {
        batch: {
          select: {
            id: true,
            submittedAt: true,
          },
        },
        category: {
          select: {
            id: true,
            name: true,
            code: true,
            isActive: true,
            headCustodianId: true,
          },
        },
        department: {
          select: {
            id: true,
            name: true,
          },
        },
        location: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
        submittedBy: {
          select: {
            id: true,
            username: true,
            fullName: true,
            employee: {
              select: {
                employeeNo: true,
                jobTitle: true,
              },
            },
          },
        },
        reviewedBy: {
          select: {
            id: true,
            username: true,
            fullName: true,
          },
        },
        approvedAsset: {
          select: {
            id: true,
            assetCode: true,
            name: true,
          },
        },
      },
    });

    const filteredRequests = canViewAssigned
      ? requests.filter(
          (request) =>
            categoryHeadRoles[request.category.code] === role
        )
      : requests;

    return NextResponse.json({
      success: true,
      total: filteredRequests.length,
      requests: filteredRequests,
    });
  } catch (error) {
    console.error("All asset registration requests error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load asset registration requests.",
      },
      { status: 500 }
    );
  }
}
