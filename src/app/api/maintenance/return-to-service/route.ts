
import { NextResponse, connection } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const headCategoryCodes: Record<string, string[]> = {
  HEAD_OF_ICT: ["ICT"],
  HCAM: ["FUR", "BLD", "VEH"],
  HEAD_OF_MAINTENANCE_SERVICE: ["ELEC", "MACH", "PROD"],
};

export async function GET() {
  await connection();

  try {
    const session = await auth();
    const sessionUser = session?.user;

    if (!sessionUser?.id || !sessionUser?.role) {
      return NextResponse.json(
        { success: false, message: "Unauthorized. Please log in." },
        { status: 401 }
      );
    }

    const allowedCodes = headCategoryCodes[sessionUser.role];

    if (!allowedCodes) {
      return NextResponse.json(
        {
          success: false,
          message: "You are not authorized to view return-to-service requests.",
        },
        { status: 403 }
      );
    }

    const head = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: {
        id: true,
        fullName: true,
        username: true,
        role: true,
        isActive: true,
      },
    });

    if (!head || !head.isActive || head.role !== sessionUser.role) {
      return NextResponse.json(
        { success: false, message: "Your account is inactive or invalid." },
        { status: 403 }
      );
    }

    const returnRequests = await prisma.maintenance.findMany({
      where: {
        status: "COMPLETED",
        returnedToServiceAt: null,
        asset: {
          status: "UNDER_MAINTENANCE",
          category: {
            isActive: true,
            headCustodianId: head.id,
            code: {
              in: allowedCodes,
            },
          },
        },
      },
      include: {
        asset: {
          include: {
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
            assignments: {
              where: {
                status: "ACTIVE",
              },
              select: {
                id: true,
                assignedAt: true,
               assignedTo: {
  select: {
    id: true,
    employeeNo: true,
    fullName: true,
  },
},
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
        completionReviewedBy: {
          select: {
            id: true,
            username: true,
            fullName: true,
          },
        },
      },
      orderBy: {
        completionReviewedAt: "asc",
      },
    });

    return NextResponse.json({
      success: true,
      count: returnRequests.length,
      returnRequests,
    });
  } catch (error) {
    console.error("GET RETURN-TO-SERVICE REQUESTS ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load return-to-service requests.",
      },
      { status: 500 }
    );
  }
}
