
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  hasPermission,
  type Permission,
} from "@/lib/permissions";
import type { UserRole } from "@/generated/prisma/client";

type Decision = "APPROVE" | "REJECT";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    const user = session?.user;

    if (!user?.id || !user.role) {
      return NextResponse.json(
        { message: "Unauthorized. Please login." },
        { status: 401 }
      );
    }

    const role = user.role as UserRole;
    const permission: Permission = "disposal:final_approval";

    if (!hasPermission(role, permission)) {
      return NextResponse.json(
        { message: "You are not allowed to make the final disposal decision." },
        { status: 403 }
      );
    }

    // Final approval is exclusively for Managing Director.
    if (role !== "MANAGING_DIRECTOR") {
      return NextResponse.json(
        { message: "Only the Managing Director can make the final decision." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const body = await request.json();

    const decision = body.decision as Decision;
    const notes =
      typeof body.notes === "string" ? body.notes.trim() : "";

    if (!["APPROVE", "REJECT"].includes(decision)) {
      return NextResponse.json(
        { message: "Invalid decision. Use APPROVE or REJECT." },
        { status: 400 }
      );
    }

    if (decision === "REJECT" && !notes) {
      return NextResponse.json(
        { message: "Please provide a reason for rejection." },
        { status: 400 }
      );
    }

    const disposalRequest =
      await prisma.assetDisposalRequest.findUnique({
        where: { id },
        include: {
          asset: true,
        },
      });

    if (!disposalRequest) {
      return NextResponse.json(
        { message: "Disposal request not found." },
        { status: 404 }
      );
    }

    // The Head Custodian must approve before MD can decide.
    if (disposalRequest.approvalStatus !== "HEAD_APPROVED") {
      return NextResponse.json(
        {
          message:
            "This request must first be approved by the responsible Head Custodian.",
        },
        { status: 409 }
      );
    }

    if (disposalRequest.mdReviewedAt) {
      return NextResponse.json(
        { message: "The Managing Director has already reviewed this request." },
        { status: 409 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const updatedRequest =
        await tx.assetDisposalRequest.update({
          where: { id },
          data: {
            approvalStatus:
  decision === "APPROVE" ? "MD_APPROVED" : "MD_REJECTED",
            mdReviewedById: user.id,
            mdReviewNotes: notes || null,
            mdReviewedAt: new Date(),
          },
        });

      // Only a final MD approval changes the official asset status.
      if (decision === "APPROVE") {
        await tx.asset.update({
          where: { id: disposalRequest.assetId },
          data: {
            status: "DISPOSED",
            disposedAt: new Date(),
          },
        });
      }

      await tx.auditLog.create({
        data: {
          action:
            decision === "APPROVE"
              ? "DISPOSAL_FINAL_APPROVED"
              : "DISPOSAL_FINAL_REJECTED",
          entity: "AssetDisposalRequest",
          entityId: disposalRequest.id,
          description:
            decision === "APPROVE"
              ? `Managing Director approved disposal of asset ${disposalRequest.asset.assetCode}.`
              : `Managing Director rejected disposal of asset ${disposalRequest.asset.assetCode}.`,
          performedByUserId: user.id,
          metadata: {
            decision,
            notes,
            assetId: disposalRequest.assetId,
            assetCode: disposalRequest.asset.assetCode,
            previousStatus: disposalRequest.approvalStatus,
            newStatus:
  decision === "APPROVE" ? "MD_APPROVED" : "MD_REJECTED",
          },
        },
      });

      return updatedRequest;
    });

    return NextResponse.json({
      success: true,
      message:
        decision === "APPROVE"
          ? "Disposal request approved successfully. Asset marked as disposed."
          : "Disposal request rejected successfully.",
      data: result,
    });
  } catch (error) {
    console.error("MANAGING DIRECTOR DISPOSAL APPROVAL ERROR:", error);

    return NextResponse.json(
      { message: "An error occurred while processing the disposal decision." },
      { status: 500 }
    );
  }
}
