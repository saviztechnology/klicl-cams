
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
    // 1. Authenticate user
    const session = await auth();
    const sessionUser = session?.user;

    if (!sessionUser?.id || !sessionUser?.role) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized. Please log in.",
        },
        { status: 401 }
      );
    }

    // 2. Confirm Head Custodian role
    const allowedCodes = headCategoryCodes[sessionUser.role];

    if (!allowedCodes) {
      return NextResponse.json(
        {
          success: false,
          message: "Only Head Custodians can view disposal requests.",
        },
        { status: 403 }
      );
    }

    // 3. Verify active account
    const head = await prisma.user.findUnique({
      where: {
        id: sessionUser.id,
      },
      select: {
        id: true,
        fullName: true,
        role: true,
        isActive: true,
      },
    });

    if (
      !head ||
      !head.isActive ||
      head.role !== sessionUser.role
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Your account is inactive or invalid.",
        },
        { status: 403 }
      );
    }

    // 4. Get pending disposal requests under this Head Custodian
    const disposalRequests = await prisma.assetDisposalRequest.findMany({
      where: {
        approvalStatus: "PENDING",
        asset: {
          category: {
            isActive: true,
            headCustodianId: head.id,
            code: {
              in: allowedCodes,
            },
          },
        },
      },
      select: {
        id: true,
        assetId: true,
        reason: true,
        approvalStatus: true,
        reviewNotes: true,
        submittedAt: true,
        reviewedAt: true,

        asset: {
          select: {
            id: true,
            assetCode: true,
            name: true,
            description: true,
            manufacturer: true,
            model: true,
            serialNumber: true,
            purchaseDate: true,
            purchasePrice: true,
            currency: true,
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
                    jobTitle: true,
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
      },

      orderBy: {
        submittedAt: "asc",
      },
    });

    return NextResponse.json({
      success: true,
      count: disposalRequests.length,
      disposalRequests,
    });
  } catch (error) {
    console.error("PENDING DISPOSAL REQUESTS ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load pending disposal requests.",
      },
      { status: 500 }
    );
  }
}
