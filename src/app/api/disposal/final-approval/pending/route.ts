import { NextResponse, connection } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission, type Permission } from "@/lib/permissions";

export async function GET() {
  await connection();

  try {
    const session = await auth();
    const user = session?.user;

    if (!user?.id || user.role !== "MANAGING_DIRECTOR") {
      return NextResponse.json(
        { success: false, message: "Only the Managing Director can access this page." },
        { status: 403 }
      );
    }

    const permission: Permission = "disposal:final_approval";

    if (!hasPermission(user.role, permission)) {
      return NextResponse.json(
        { success: false, message: "You do not have permission to view final approvals." },
        { status: 403 }
      );
    }

    const activeUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, isActive: true, role: true },
    });

    if (!activeUser || !activeUser.isActive || activeUser.role !== "MANAGING_DIRECTOR") {
      return NextResponse.json(
        { success: false, message: "Your account is inactive or invalid." },
        { status: 403 }
      );
    }

    const disposalRequests = await prisma.assetDisposalRequest.findMany({
      where: {
        approvalStatus: "HEAD_APPROVED",
        mdReviewedAt: null,
      },
      select: {
        id: true,
        assetId: true,
        reason: true,
        approvalStatus: true,
        reviewNotes: true,
        submittedAt: true,
        reviewedAt: true,
        mdReviewedAt: true,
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
              select: { id: true, name: true, code: true },
            },
            department: {
              select: { id: true, name: true, code: true },
            },
            location: {
              select: { id: true, name: true, code: true },
            },
            assignments: {
              where: { status: "ACTIVE" },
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
          select: { id: true, username: true, fullName: true },
        },
        reviewedBy: {
          select: { id: true, username: true, fullName: true },
        },
      },
      orderBy: { reviewedAt: "asc" },
    });

    return NextResponse.json({
      success: true,
      count: disposalRequests.length,
      disposalRequests,
    });
  } catch (error) {
    console.error("MD PENDING DISPOSAL APPROVAL ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to load final disposal approvals." },
      { status: 500 }
    );
  }
}
