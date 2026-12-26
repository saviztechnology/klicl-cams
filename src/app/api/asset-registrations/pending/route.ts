
import { NextResponse, connection } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const headRoles = [
  "HEAD_OF_ICT",
  "HCAM",
  "HEAD_OF_MAINTENANCE_SERVICE",
];

export async function GET() {
  await connection();

  try {
    const session = await auth();

    if (!session?.user?.id || !session.user.role) {
      return NextResponse.json(
        { success: false, message: "Not authenticated" },
        { status: 401 }
      );
    }

    const role = session.user.role;

    if (!headRoles.includes(role)) {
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
        { success: false, message: "Account is inactive" },
        { status: 403 }
      );
    }

    const requests = await prisma.assetRegistrationRequest.findMany({
      where: {
        approvalStatus: "PENDING",
        category: {
          headCustodianId: user.id,
        },
      },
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
        submittedBy: {
  select: {
    id: true,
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
      orderBy: {
        submittedAt: "asc",
      },
    });

    return NextResponse.json({
      success: true,
      requests,
    });
  } catch (error) {
    console.error("PENDING_REGISTRATIONS_ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load registration requests.",
      },
      { status: 500 }
    );
  }
}
