
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const ALLOWED_CONDITIONS = [
  "NEW",
  "GOOD",
  "FAIR",
  "POOR",
  "DAMAGED",
] as const;

const ALLOWED_STATUSES = [
  "ACTIVE",
  "UNDER_REVIEW",
  "RECONCILIATION",
] as const;

type ApprovedChanges = {
  name?: string;
  description?: string | null;
  manufacturer?: string | null;
  model?: string | null;
  serialNumber?: string | null;
  condition?: (typeof ALLOWED_CONDITIONS)[number];
  departmentId?: string | null;
  locationId?: string | null;
};

function cleanOptionalText(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") return undefined;

  const cleaned = value.trim();
  return cleaned.length ? cleaned : null;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ verificationId: string }> }
) {
  try {
    const session = await auth();

    if (!session?.user?.id || session.user.role !== "SYSTEM_ADMIN") {
      return NextResponse.json(
        { message: "Unauthorized. SYSTEM_ADMIN access required." },
        { status: 403 }
      );
    }

    const { verificationId } = await context.params;

    if (!verificationId) {
      return NextResponse.json(
        { message: "Verification ID is required." },
        { status: 400 }
      );
    }

    const body = await request.json();

    const action = body?.action;
    const notes =
      typeof body?.notes === "string" ? body.notes.trim() : null;

    if (action !== "APPLY" && action !== "REJECT") {
      return NextResponse.json(
        { message: "Action must be APPLY or REJECT." },
        { status: 400 }
      );
    }

    if (action === "REJECT" && !notes) {
      return NextResponse.json(
        { message: "A reason is required when rejecting reconciliation." },
        { status: 400 }
      );
    }

    const verification = await prisma.stocktakingVerification.findUnique({
      where: { id: verificationId },
      include: {
        asset: true,
        exercise: true,
        stocktakingReviews: {
          orderBy: { reviewedAt: "desc" },
          take: 1,
        },
        reconciliation: true,
      },
    });

    if (!verification) {
      return NextResponse.json(
        { message: "Stocktaking verification not found." },
        { status: 404 }
      );
    }

    if (
      !ALLOWED_STATUSES.includes(
        verification.exercise.status as (typeof ALLOWED_STATUSES)[number]
      )
    ) {
      return NextResponse.json(
        {
          message:
            "This stocktaking exercise is not open for reconciliation.",
        },
        { status: 409 }
      );
    }

    const latestReview = verification.stocktakingReviews[0];

    if (!latestReview || latestReview.decision !== "CONFIRMED") {
      return NextResponse.json(
        {
          message:
            "Only findings confirmed by the Head Custodian can be reconciled.",
        },
        { status: 409 }
      );
    }

    if (verification.reconciliation) {
      return NextResponse.json(
        {
          message:
            "This verification already has a reconciliation record.",
        },
        { status: 409 }
      );
    }

    // NOT_IN_REGISTER findings must use the asset registration workflow.
    if (
      verification.status === "NOT_IN_REGISTER" ||
      !verification.assetId
    ) {
      return NextResponse.json(
        {
          message:
            "This item is not in the Asset Register. Use the asset registration workflow instead.",
        },
        { status: 409 }
      );
    }

    if (!verification.asset) {
      return NextResponse.json(
        { message: "The linked asset could not be found." },
        { status: 404 }
      );
    }

    if (verification.asset.status === "DISPOSED") {
      return NextResponse.json(
        {
          message:
            "Disposed assets cannot be reconciled through stocktaking.",
        },
        { status: 409 }
      );
    }

    const asset = verification.asset;

    const beforeSnapshot = {
      assetCode: asset.assetCode,
      name: asset.name,
      description: asset.description,
      manufacturer: asset.manufacturer,
      model: asset.model,
      serialNumber: asset.serialNumber,
      condition: asset.condition,
      departmentId: asset.departmentId,
      locationId: asset.locationId,
      status: asset.status,
      categoryId: asset.categoryId,
    };

    if (action === "REJECT") {
      const result = await prisma.$transaction(async (tx) => {
        const reconciliation =
          await tx.stocktakingReconciliation.create({
            data: {
              verificationId: verification.id,
              assetId: asset.id,
              status: "REJECTED",
              beforeSnapshot,
              afterSnapshot: beforeSnapshot,
              notes,
              approvedById: session.user.id,
            },
          });

        await tx.auditLog.create({
          data: {
            action: "STOCKTAKING_RECONCILIATION_REJECTED",
            entity: "StocktakingReconciliation",
            entityId: reconciliation.id,
            description: `Admin rejected stocktaking reconciliation for asset ${asset.assetCode}.`,
            performedByUserId: session.user.id,
            metadata: {
              verificationId: verification.id,
              assetId: asset.id,
              assetCode: asset.assetCode,
              reason: notes,
            },
          },
        });

        return reconciliation;
      });

      return NextResponse.json(
        {
          message: "Reconciliation rejected successfully.",
          reconciliation: result,
        },
        { status: 200 }
      );
    }

    const rawChanges = body?.changes;

    if (
      !rawChanges ||
      typeof rawChanges !== "object" ||
      Array.isArray(rawChanges)
    ) {
      return NextResponse.json(
        { message: "A changes object is required for APPLY." },
        { status: 400 }
      );
    }

    const allowedKeys = new Set([
      "name",
      "description",
      "manufacturer",
      "model",
      "serialNumber",
      "condition",
      "departmentId",
      "locationId",
    ]);

    const suppliedKeys = Object.keys(rawChanges);

    if (
      suppliedKeys.length === 0 ||
      suppliedKeys.some((key) => !allowedKeys.has(key))
    ) {
      return NextResponse.json(
        {
          message:
            "Changes contain no editable fields or include unsupported fields.",
        },
        { status: 400 }
      );
    }

    const changes: ApprovedChanges = {};

    if (rawChanges.name !== undefined) {
      if (
        typeof rawChanges.name !== "string" ||
        !rawChanges.name.trim()
      ) {
        return NextResponse.json(
          { message: "Asset name must be a non-empty string." },
          { status: 400 }
        );
      }

      changes.name = rawChanges.name.trim();
    }

    for (const field of [
      "description",
      "manufacturer",
      "model",
      "serialNumber",
    ] as const) {
      const value = cleanOptionalText(rawChanges[field]);

      if (rawChanges[field] !== undefined && value === undefined) {
        return NextResponse.json(
          { message: `${field} must be a string or null.` },
          { status: 400 }
        );
      }

      if (value !== undefined) {
        changes[field] = value;
      }
    }

    if (rawChanges.condition !== undefined) {
      if (
        typeof rawChanges.condition !== "string" ||
        !ALLOWED_CONDITIONS.includes(
          rawChanges.condition as (typeof ALLOWED_CONDITIONS)[number]
        )
      ) {
        return NextResponse.json(
          { message: "Invalid asset condition." },
          { status: 400 }
        );
      }

      changes.condition = rawChanges.condition;
    }

    for (const field of ["departmentId", "locationId"] as const) {
      if (rawChanges[field] !== undefined) {
        const value = rawChanges[field];

        if (
          value !== null &&
          (typeof value !== "string" || !value.trim())
        ) {
          return NextResponse.json(
            { message: `${field} must be a valid ID or null.` },
            { status: 400 }
          );
        }

        changes[field] =
          typeof value === "string" ? value.trim() : null;
      }
    }

    if (changes.departmentId) {
      const department = await prisma.department.findUnique({
        where: { id: changes.departmentId },
        select: { id: true },
      });

      if (!department) {
        return NextResponse.json(
          { message: "Selected department does not exist." },
          { status: 400 }
        );
      }
    }

    if (changes.locationId) {
      const location = await prisma.location.findUnique({
        where: { id: changes.locationId },
        select: { id: true, isActive: true },
      });

      if (!location || !location.isActive) {
        return NextResponse.json(
          {
            message:
              "Selected location does not exist or is inactive.",
          },
          { status: 400 }
        );
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      // Re-check verification and asset inside the transaction.
      const current = await tx.stocktakingVerification.findUnique({
        where: { id: verification.id },
        include: {
          stocktakingReviews: {
            orderBy: { reviewedAt: "desc" },
            take: 1,
          },
          reconciliation: true,
          asset: true,
          exercise: true,
        },
      });

      if (
        !current ||
        current.reconciliation ||
        !current.asset ||
        current.asset.status === "DISPOSED" ||
        current.status === "NOT_IN_REGISTER" ||
        !current.stocktakingReviews[0] ||
        current.stocktakingReviews[0].decision !== "CONFIRMED" ||
        !ALLOWED_STATUSES.includes(
          current.exercise.status as (typeof ALLOWED_STATUSES)[number]
        )
      ) {
        throw new Error("RECONCILIATION_NO_LONGER_ELIGIBLE");
      }

      const currentAsset = current.asset;

      // Prevent overwriting values changed after Admin opened the queue.
      if (
        currentAsset.updatedAt.getTime() !== asset.updatedAt.getTime()
      ) {
        throw new Error("ASSET_CHANGED_SINCE_REVIEW");
      }

      const updatedAsset = await tx.asset.update({
        where: { id: currentAsset.id },
        data: changes,
      });

      const afterSnapshot = {
        assetCode: updatedAsset.assetCode,
        name: updatedAsset.name,
        description: updatedAsset.description,
        manufacturer: updatedAsset.manufacturer,
        model: updatedAsset.model,
        serialNumber: updatedAsset.serialNumber,
        condition: updatedAsset.condition,
        departmentId: updatedAsset.departmentId,
        locationId: updatedAsset.locationId,
        status: updatedAsset.status,
        categoryId: updatedAsset.categoryId,
      };

      const reconciliation =
        await tx.stocktakingReconciliation.create({
          data: {
            verificationId: current.id,
            assetId: updatedAsset.id,
            status: "APPLIED",
            beforeSnapshot,
            afterSnapshot,
            notes,
            approvedById: session.user.id,
            appliedAt: new Date(),
          },
        });

      await tx.auditLog.create({
        data: {
          action: "STOCKTAKING_RECONCILIATION_APPLIED",
          entity: "StocktakingReconciliation",
          entityId: reconciliation.id,
          description: `Admin applied stocktaking reconciliation for asset ${updatedAsset.assetCode}.`,
          performedByUserId: session.user.id,
          metadata: {
            verificationId: current.id,
            assetId: updatedAsset.id,
            assetCode: updatedAsset.assetCode,
            before: beforeSnapshot,
            after: afterSnapshot,
            notes,
          },
        },
      });

      return {
        reconciliation,
        asset: updatedAsset,
      };
    });

    return NextResponse.json(
      {
        message:
          "Reconciliation approved and Asset Register updated successfully.",
        reconciliation: result.reconciliation,
        asset: result.asset,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Stocktaking reconciliation approval error:", error);

    if (error instanceof Error) {
      if (error.message === "RECONCILIATION_NO_LONGER_ELIGIBLE") {
        return NextResponse.json(
          {
            message:
              "This finding is no longer eligible for reconciliation.",
          },
          { status: 409 }
        );
      }

      if (error.message === "ASSET_CHANGED_SINCE_REVIEW") {
        return NextResponse.json(
          {
            message:
              "The asset was changed after the reconciliation queue was opened. Refresh the record and review it again.",
          },
          { status: 409 }
        );
      }
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          message:
            "A reconciliation record already exists for this finding.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        message:
          "Internal server error while processing reconciliation.",
      },
      { status: 500 }
    );
  }
}
