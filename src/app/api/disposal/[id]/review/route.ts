
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const headCategoryRoles: Record<string, string[]> = {
  HEAD_OF_ICT: ["ICT"],
  HCAM: ["FUR", "BLD", "VEH"],
  HEAD_OF_MAINTENANCE_SERVICE: ["ELEC", "MACH", "PROD"],
};

type ReviewDecision = "APPROVE" | "REJECT";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();

    if (!session?.user?.id || !session.user.role) {
      return NextResponse.json(
        { success: false, message: "Hujaidhinishwa kuendelea. Tafadhali login." },
        { status: 401 }
      );
    }

    const headId = session.user.id;
    const role = session.user.role;

    if (!headCategoryRoles[role]) {
      return NextResponse.json(
        { success: false, message: "Huna ruhusa ya kufanya review ya disposal." },
        { status: 403 }
      );
    }

    const { id } = await context.params;

    if (!id) {
      return NextResponse.json(
        { success: false, message: "Disposal request ID haijapatikana." },
        { status: 400 }
      );
    }

    const body = await request.json();

    const decision = body.decision as ReviewDecision;
    const reviewNotes =
      typeof body.reviewNotes === "string"
        ? body.reviewNotes.trim()
        : "";

    if (!["APPROVE", "REJECT"].includes(decision)) {
      return NextResponse.json(
        { success: false, message: "Decision lazima iwe APPROVE au REJECT." },
        { status: 400 }
      );
    }

    if (decision === "REJECT" && !reviewNotes) {
      return NextResponse.json(
        {
          success: false,
          message: "Tafadhali eleza sababu ya kukataa disposal request.",
        },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      // Verify Head Custodian account
      const head = await tx.user.findUnique({
        where: { id: headId },
        select: {
          id: true,
          username: true,
          fullName: true,
          role: true,
          isActive: true,
        },
      });

      if (!head || !head.isActive || head.role !== role) {
        throw new Error("UNAUTHORIZED_HEAD");
      }

      // Load disposal request and related asset
      const disposalRequest = await tx.assetDisposalRequest.findUnique({
        where: { id },
        include: {
          asset: {
            include: {
              category: true,
              assignments: {
                where: { status: "ACTIVE" },
                select: {
                  id: true,
                  assignedToId: true,
                },
              },
            },
          },
        },
      });

      if (!disposalRequest) {
        throw new Error("REQUEST_NOT_FOUND");
      }

      if (disposalRequest.approvalStatus !== "PENDING") {
        throw new Error("REQUEST_ALREADY_REVIEWED");
      }

      // Prevent the submitter from reviewing their own request
      if (disposalRequest.submittedById === head.id) {
        throw new Error("SELF_REVIEW_NOT_ALLOWED");
      }

      const asset = disposalRequest.asset;
      const category = asset.category;

      // Verify category ownership
      if (
        !category.isActive ||
        category.headCustodianId !== head.id ||
        !headCategoryRoles[role].includes(category.code)
      ) {
        throw new Error("CATEGORY_ACCESS_DENIED");
      }

      // Validate asset before Head approval
      if (decision === "APPROVE") {
        if (asset.status === "DISPOSED" || asset.status === "LOST") {
          throw new Error("ASSET_NOT_ELIGIBLE");
        }

        if (asset.assignments.length > 0) {
          throw new Error("ASSET_STILL_ASSIGNED");
        }
      }

      const reviewedAt = new Date();

      // Head approval is NOT the final disposal approval
      const newApprovalStatus =
        decision === "APPROVE"
          ? "HEAD_APPROVED"
          : "HEAD_REJECTED";

      const updatedRequest = await tx.assetDisposalRequest.updateMany({
        where: {
          id: disposalRequest.id,
          approvalStatus: "PENDING",
        },
        data: {
          approvalStatus: newApprovalStatus,
          reviewedById: head.id,
          reviewedAt,
          reviewNotes: reviewNotes || null,
        },
      });

      if (updatedRequest.count !== 1) {
        throw new Error("REQUEST_ALREADY_REVIEWED");
      }

      // IMPORTANT:
      // Do not change Asset.status here.
      // Only the Managing Director can give final approval.

      await tx.auditLog.create({
        data: {
          action:
            decision === "APPROVE"
              ? "ASSET_DISPOSAL_HEAD_APPROVED"
              : "ASSET_DISPOSAL_HEAD_REJECTED",
          entity: "AssetDisposalRequest",
          entityId: disposalRequest.id,
          description:
            decision === "APPROVE"
              ? `Head Custodian approved disposal request for asset ${asset.assetCode}. Awaiting Managing Director approval.`
              : `Head Custodian rejected disposal request for asset ${asset.assetCode}.`,
          performedByUserId: head.id,
          metadata: {
            decision,
            approvalStage: "HEAD_CUSTODIAN",
            assetId: asset.id,
            assetCode: asset.assetCode,
            categoryCode: category.code,
            previousAssetStatus: asset.status,
            newAssetStatus: asset.status,
            reviewNotes: reviewNotes || null,
            submittedById: disposalRequest.submittedById,
            reviewedById: head.id,
            reviewedAt: reviewedAt.toISOString(),
          },
        },
      });

      return {
        requestId: disposalRequest.id,
        assetCode: asset.assetCode,
        decision,
        approvalStatus: newApprovalStatus,
        assetStatus: asset.status,
        awaitingManagingDirector: decision === "APPROVE",
      };
    });

    return NextResponse.json({
      success: true,
      message:
        decision === "APPROVE"
          ? "Head Custodian ameidhinisha ombi. Sasa linasubiri idhini ya Managing Director. Asset status haijabadilishwa."
          : "Head Custodian amekataa disposal request.",
      data: result,
    });
  } catch (error) {
    console.error("DISPOSAL REVIEW ERROR:", error);

    const message =
      error instanceof Error ? error.message : "UNKNOWN_ERROR";

    const errors: Record<
      string,
      { message: string; status: number }
    > = {
      UNAUTHORIZED_HEAD: {
        message: "Akaunti yako haijaidhinishwa au haipo active.",
        status: 403,
      },
      REQUEST_NOT_FOUND: {
        message: "Disposal request haijapatikana.",
        status: 404,
      },
      REQUEST_ALREADY_REVIEWED: {
        message: "Ombi hili tayari limefanyiwa review.",
        status: 409,
      },
      SELF_REVIEW_NOT_ALLOWED: {
        message: "Huwezi kufanya review ya disposal request uliyoituma mwenyewe.",
        status: 403,
      },
      CATEGORY_ACCESS_DENIED: {
        message: "Huna ruhusa ya kusimamia category ya asset hii.",
        status: 403,
      },
      ASSET_NOT_ELIGIBLE: {
        message: "Asset hii tayari DISPOSED au LOST; haiwezi kuidhinishwa tena.",
        status: 409,
      },
      ASSET_STILL_ASSIGNED: {
        message: "Asset bado imekabidhiwa kwa mfanyakazi. Irudishwe kwanza kabla ya kuidhinisha disposal.",
        status: 409,
      },
    };

    const knownError = errors[message];

    if (knownError) {
      return NextResponse.json(
        { success: false, message: knownError.message },
        { status: knownError.status }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Imeshindikana kufanya review ya disposal request.",
      },
      { status: 500 }
    );
  }
}
