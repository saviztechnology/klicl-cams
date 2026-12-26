
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";

const allowedRoles = [
  "HEAD_OF_ICT",
  "HCAM",
  "HEAD_OF_MAINTENANCE_SERVICE",
] as const;

type ReviewDecision = "APPROVE" | "REJECT";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // 1. Check login session
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, message: "Unauthorized. Please login first." },
        { status: 401 }
      );
    }

    if (
      !allowedRoles.includes(
        session.user.role as (typeof allowedRoles)[number]
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Only Head Custodians can review maintenance completion.",
        },
        { status: 403 }
      );
    }

    // 2. Get request ID
    const { id } = await context.params;

    if (!id) {
      return NextResponse.json(
        { success: false, message: "Maintenance request ID is required." },
        { status: 400 }
      );
    }

    // 3. Read submitted decision
    const body = await request.json();

    const decision = body.decision as ReviewDecision;
    const reviewNotes =
      typeof body.reviewNotes === "string"
        ? body.reviewNotes.trim()
        : "";

    if (!["APPROVE", "REJECT"].includes(decision)) {
      return NextResponse.json(
        {
          success: false,
          message: "Decision must be APPROVE or REJECT.",
        },
        { status: 400 }
      );
    }

    if (decision === "REJECT" && !reviewNotes) {
      return NextResponse.json(
        {
          success: false,
          message: "Please provide a reason for rejecting the completion report.",
        },
        { status: 400 }
      );
    }

    // 4. Verify Head Custodian account
    const head = await prisma.user.findUnique({
      where: { id: session.user.id },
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
      head.role !== session.user.role
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Your account is not authorized or is inactive.",
        },
        { status: 403 }
      );
    }

    // 5. Get maintenance request and category ownership
    const maintenance = await prisma.maintenance.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        status: true,
        submittedById: true,
        completionSubmittedById: true,
        completionDescription: true,
        asset: {
          select: {
            id: true,
            assetCode: true,
            name: true,
            status: true,
            category: {
              select: {
                id: true,
                name: true,
                code: true,
                headCustodianId: true,
                isActive: true,
              },
            },
          },
        },
      },
    });

    if (!maintenance) {
      return NextResponse.json(
        { success: false, message: "Maintenance request not found." },
        { status: 404 }
      );
    }

    // 6. Ensure request is awaiting completion review
    if (maintenance.status !== "COMPLETION_SUBMITTED") {
      return NextResponse.json(
        {
          success: false,
          message: "This maintenance request is not awaiting completion review.",
        },
        { status: 409 }
      );
    }

    if (!maintenance.completionDescription?.trim()) {
      return NextResponse.json(
        {
          success: false,
          message: "Completion report is missing.",
        },
        { status: 400 }
      );
    }

   // 7. Prevent self-approval
if (
  maintenance.submittedById === head.id ||
  maintenance.completionSubmittedById === head.id
) {
  return NextResponse.json(
    {
      success: false,
      message:
        "You cannot review a maintenance request or completion report that you submitted.",
    },
    { status: 403 }
  );
}
    // 8. Verify category ownership
    const category = maintenance.asset.category;

    if (
      !category.isActive ||
      category.headCustodianId !== head.id
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "You are not responsible for this asset category.",
        },
        { status: 403 }
      );
    }

    // 9. Verify role matches category
    const roleCategoryMap: Record<string, string[]> = {
      HEAD_OF_ICT: ["ICT"],
      HCAM: ["FUR", "BLD", "VEH"],
      HEAD_OF_MAINTENANCE_SERVICE: ["ELEC", "MACH", "PROD"],
    };

    const allowedCategoryCodes = roleCategoryMap[head.role] ?? [];

    if (!allowedCategoryCodes.includes(category.code)) {
      return NextResponse.json(
        {
          success: false,
          message: "Your role is not authorized to review this category.",
        },
        { status: 403 }
      );
    }

    // 10. Asset must still be under maintenance
    if (maintenance.asset.status !== "UNDER_MAINTENANCE") {
      return NextResponse.json(
        {
          success: false,
          message: "The asset is not currently under maintenance.",
        },
        { status: 409 }
      );
    }

    // 11. Apply decision and create Audit Log atomically
    const result = await prisma.$transaction(async (tx) => {
      const newStatus =
        decision === "APPROVE" ? "COMPLETED" : "IN_PROGRESS";

      // Conditional update prevents two reviewers from processing
      // the same completion report simultaneously.
      const updated = await tx.maintenance.updateMany({
        where: {
          id: maintenance.id,
          status: "COMPLETION_SUBMITTED",
        },
        data: {
          status: newStatus,
          completionReviewedById: head.id,
          completionReviewedAt: new Date(),
          completionReviewNotes: reviewNotes || null,
        },
      });

      if (updated.count !== 1) {
        throw new Error("REVIEW_ALREADY_PROCESSED");
      }

      await tx.auditLog.create({
        data: {
          action:
            decision === "APPROVE"
              ? "MAINTENANCE_COMPLETION_APPROVED"
              : "MAINTENANCE_COMPLETION_REJECTED",
          entity: "Maintenance",
          entityId: maintenance.id,
          description:
            decision === "APPROVE"
              ? `Head Custodian ${head.fullName} approved the maintenance completion report for asset ${maintenance.asset.assetCode}.`
              : `Head Custodian ${head.fullName} rejected the maintenance completion report for asset ${maintenance.asset.assetCode}. The subordinate must correct and resubmit it.`,
          performedByUserId: head.id,
          metadata: {
            decision,
            previousStatus: "COMPLETION_SUBMITTED",
            newStatus,
            reviewNotes: reviewNotes || null,
            assetId: maintenance.asset.id,
            assetCode: maintenance.asset.assetCode,
            assetName: maintenance.asset.name,
            categoryId: category.id,
            categoryCode: category.code,
          },
        },
      });

      return { newStatus };
    });

    return NextResponse.json({
      success: true,
      message:
        decision === "APPROVE"
          ? "Completion report approved. The asset is awaiting final return-to-service approval."
          : "Completion report rejected. The subordinate can correct and resubmit it.",
      decision,
      status: result.newStatus,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "REVIEW_ALREADY_PROCESSED"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "This completion report has already been reviewed.",
        },
        { status: 409 }
      );
    }

    console.error("MAINTENANCE_COMPLETION_REVIEW_ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to review maintenance completion.",
      },
      { status: 500 }
    );
  }
}
