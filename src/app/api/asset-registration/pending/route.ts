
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

    if (!hasPermission(role, "assets:review_registration")) {
      return NextResponse.json(
        {
          success: false,
          message: "You are not authorized to view pending requests.",
        },
        { status: 403 }
      );
    }

    const reviewer = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        role: true,
        isActive: true,
      },
    });

    if (!reviewer || !reviewer.isActive || reviewer.role !== role) {
      return NextResponse.json(
        { success: false, message: "Your account is inactive or invalid." },
        { status: 403 }
      );
    }

    const requests = await prisma.assetRegistrationRequest.findMany({
      where: {
        approvalStatus: "PENDING",
        category: {
          isActive: true,
          headCustodianId: reviewer.id,
        },
      },
      orderBy: {
        submittedAt: "asc",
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
      },
    });

    const filteredRequests = requests.filter(
      (request) => categoryHeadRoles[request.category.code] === role
    );

    return NextResponse.json({
      success: true,
      total: filteredRequests.length,
      requests: filteredRequests,
    });
  } catch (error) {
    console.error("Pending asset requests error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load pending asset registration requests.",
      },
      { status: 500 }
    );
  }
}
