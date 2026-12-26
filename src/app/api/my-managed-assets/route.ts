
import { NextResponse, connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";

const headCustodianRoles = [
  "HEAD_OF_ICT",
  "HCAM",
  "HEAD_OF_MAINTENANCE_SERVICE",
];

const companyWideRoles = [
  "SYSTEM_ADMIN",
  "HEAD_OF_FINANCE",
  "FINANCE_OFFICER",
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

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        fullName: true,
        role: true,
        isActive: true,
        managerId: true,
        manager: {
          select: {
            id: true,
            role: true,
            isActive: true,
          },
        },
      },
    });

    if (
      !user ||
      !user.isActive ||
      user.role !== session.user.role
    ) {
      return NextResponse.json(
        { success: false, message: "Your account is not authorized." },
        { status: 403 }
      );
    }

    const isCompanyWide = companyWideRoles.includes(user.role);
    const isHeadCustodian = headCustodianRoles.includes(user.role);
    const isSubordinate = user.role === "SUBORDINATE";

    if (!isCompanyWide && !isHeadCustodian && !isSubordinate) {
      return NextResponse.json(
        {
          success: false,
          message: "You do not have permission to view the asset register.",
        },
        { status: 403 }
      );
    }

    // A subordinate must have an active Head Custodian as their manager.
    const validManager =
      isSubordinate &&
      user.managerId &&
      user.manager &&
      user.manager.id === user.managerId &&
      user.manager.isActive &&
      headCustodianRoles.includes(user.manager.role);

    // Define the categories the current user is allowed to view.
    const categoryWhere = {
      isActive: true,
      ...(isCompanyWide
        ? {}
        : isHeadCustodian
          ? { headCustodianId: user.id }
          : validManager
            ? { headCustodianId: user.managerId! }
            : { id: { in: [] as string[] } }),
    };

    const categories = await prisma.assetCategory.findMany({
      where: categoryWhere,
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        code: true,
      },
    });

    // Assets are restricted to the categories visible to this user.
    const assets = await prisma.asset.findMany({
      where: {
        category: categoryWhere,
      },
      orderBy: { createdAt: "desc" },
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
        warrantyUntil: true,
        status: true,
        condition: true,
        createdAt: true,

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
            type: true,
          },
        },

        assignments: {
          where: { status: "ACTIVE" },
          orderBy: { assignedAt: "desc" },
          take: 1,
          select: {
            id: true,
            assignedAt: true,
            notes: true,
            assignedTo: {
              select: {
                id: true,
                employeeNo: true,
                fullName: true,
                jobTitle: true,
                department: {
                  select: {
                    name: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    let scope = "MY_CATEGORIES";

    if (isCompanyWide) {
      scope = "COMPANY";
    } else if (isSubordinate && !validManager) {
      scope = "NO_ASSIGNED_CUSTODIAN";
    }

    return NextResponse.json({
      success: true,

      // Retained for compatibility with the existing frontend.
      headCustodian: {
        id: user.id,
        fullName: user.fullName,
        role: user.role,
      },

      viewer: {
        id: user.id,
        fullName: user.fullName,
        role: user.role,
        scope,
      },

      categories,
      assets,
      count: assets.length,
    });
  } catch (error) {
    console.error("MY_MANAGED_ASSETS_ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load managed assets.",
      },
      { status: 500 }
    );
  }
}
