import { NextResponse, connection } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

async function getAdmin() {
  const session = await auth();

  if (!session?.user?.id || session.user.role !== "SYSTEM_ADMIN") {
    return null;
  }

  const admin = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      role: true,
      isActive: true,
    },
  });

  if (!admin || !admin.isActive || admin.role !== "SYSTEM_ADMIN") {
    return null;
  }

  return admin;
}

export async function GET() {
  await connection();

  try {
    const admin = await getAdmin();

    if (!admin) {
      return NextResponse.json(
        {
          success: false,
          message: "Huna ruhusa ya kuona Custodian Assignment History.",
        },
        { status: 403 }
      );
    }

    const history = await prisma.auditLog.findMany({
      where: {
        entity: "User",
        action: {
          in: [
            "ASSIGN_SUBORDINATE",
            "TRANSFER_SUBORDINATE",
            "UNASSIGN_SUBORDINATE",
          ],
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 100,
      select: {
        id: true,
        action: true,
        entityId: true,
        description: true,
        metadata: true,
        createdAt: true,
        performedByUser: {
          select: {
            id: true,
            fullName: true,
            username: true,
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      total: history.length,
      history,
    });
  } catch (error) {
    console.error("CUSTODIAN ASSIGNMENT HISTORY ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Imeshindikana kupata historia ya Custodian assignments.",
      },
      { status: 500 }
    );
  }
}
