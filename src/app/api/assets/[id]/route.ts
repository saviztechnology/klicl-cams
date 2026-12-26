
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const allowedHeadRoles = [
  "HEAD_OF_ICT",
  "HCAM",
  "HEAD_OF_MAINTENANCE_SERVICE",
];

const categoryHeadRoles: Record<string, string> = {
  ICT: "HEAD_OF_ICT",
  FUR: "HCAM",
  BLD: "HCAM",
  VEH: "HCAM",
  ELEC: "HEAD_OF_MAINTENANCE_SERVICE",
  MACH: "HEAD_OF_MAINTENANCE_SERVICE",
  PROD: "HEAD_OF_MAINTENANCE_SERVICE",
};

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, message: "Not authenticated." },
        { status: 401 }
      );
    }

    const { id } = await params;

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        role: true,
        isActive: true,
        employeeId: true,
      },
    });

    if (!user || !user.isActive || user.role !== session.user.role) {
      return NextResponse.json(
        { success: false, message: "Account is inactive or unavailable." },
        { status: 403 }
      );
    }

    const assetAccess = await prisma.asset.findUnique({
      where: { id },
      select: {
        id: true,
        category: {
          select: {
            id: true,
            code: true,
            headCustodianId: true,
            isActive: true,
          },
        },
        assignments: {
          where: { status: "ACTIVE" },
          select: { assignedToId: true },
        },
      },
    });

    if (!assetAccess) {
      return NextResponse.json(
        { success: false, message: "Asset not found." },
        { status: 404 }
      );
    }

    let hasAccess = false;

    if (
      user.role === "SYSTEM_ADMIN" ||
      user.role === "MANAGING_DIRECTOR"
    ) {
      hasAccess = true;
    } else if (allowedHeadRoles.includes(user.role)) {
      const expectedRole = categoryHeadRoles[assetAccess.category.code];

      hasAccess =
        assetAccess.category.isActive &&
        assetAccess.category.headCustodianId === user.id &&
        expectedRole === user.role;
    } else if (user.role === "SUBORDINATE" && user.employeeId) {
      hasAccess = assetAccess.assignments.some(
        (assignment) => assignment.assignedToId === user.employeeId
      );
    }

    if (!hasAccess) {
      return NextResponse.json(
        { success: false, message: "You are not allowed to view this asset." },
        { status: 403 }
      );
    }

    const asset = await prisma.asset.findUnique({
      where: { id },
      include: {
        category: true,
        department: true,
        location: true,

        assignments: {
          orderBy: { assignedAt: "desc" },
          include: {
            assignedTo: {
              select: {
                id: true,
                employeeNo: true,
                fullName: true,
                jobTitle: true,
                department: {
                  select: { name: true },
                },
              },
            },
          },
        },

        movements: {
          orderBy: { requestedAt: "desc" },
          include: {
            fromDepartment: {
              select: { id: true, name: true, code: true },
            },
            toDepartment: {
              select: { id: true, name: true, code: true },
            },
            fromLocation: {
              select: { id: true, name: true, code: true },
            },
            toLocation: {
              select: { id: true, name: true, code: true },
            },
            requestedBy: {
              select: { id: true, fullName: true, role: true },
            },
            reviewedBy: {
              select: { id: true, fullName: true, role: true },
            },
          },
        },
      },
    });

    if (!asset) {
      return NextResponse.json(
        { success: false, message: "Asset not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      asset,
    });
  } catch (error) {
    console.error("ASSET_DETAILS_GET_ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to load asset details." },
      { status: 500 }
    );
  }
}
