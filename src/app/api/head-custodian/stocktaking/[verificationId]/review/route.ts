
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const HEAD_CUSTODIAN_ROLES = [
  "HEAD_OF_ICT",
  "HCAM",
  "HEAD_OF_MAINTENANCE_SERVICE",
] as const;

const REVIEW_DECISIONS = [
  "CONFIRMED",
  "RETURNED",
  "DISPUTED",
] as const;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ verificationId: string }> }
) {
  try {
    // 1. Authenticate Head Custodian
    const session = await auth();

    if (
      !session?.user?.id ||
      !HEAD_CUSTODIAN_ROLES.includes(
        session.user.role as typeof HEAD_CUSTODIAN_ROLES[number]
      )
    ) {
      return NextResponse.json(
        { error: "Unauthorized. Head Custodian access required." },
        { status: 403 }
      );
    }

    const reviewer = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        role: true,
        isActive: true,
      },
    });

    if (
      !reviewer ||
      !reviewer.isActive ||
      !HEAD_CUSTODIAN_ROLES.includes(
        reviewer.role as typeof HEAD_CUSTODIAN_ROLES[number]
      )
    ) {
      return NextResponse.json(
        { error: "Your Head Custodian account is inactive or unauthorized." },
        { status: 403 }
      );
    }

    const { verificationId } = await params;

    if (!verificationId) {
      return NextResponse.json(
        { error: "Verification ID is required." },
        { status: 400 }
      );
    }

    // 2. Parse request
    let body: Record<string, unknown>;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const decision =
      typeof body.decision === "string" ? body.decision.trim() : "";

    const notes =
      typeof body.notes === "string" ? body.notes.trim() : "";

    if (
      !REVIEW_DECISIONS.includes(
        decision as typeof REVIEW_DECISIONS[number]
      )
    ) {
      return NextResponse.json(
        { error: "A valid review decision is required." },
        { status: 400 }
      );
    }

    if (notes.length > 2000) {
      return NextResponse.json(
        { error: "Review notes cannot exceed 2000 characters." },
        { status: 400 }
      );
    }

    if (
      (decision === "RETURNED" || decision === "DISPUTED") &&
      !notes
    ) {
      return NextResponse.json(
        {
          error:
            "Notes are required when returning or disputing a verification.",
        },
        { status: 400 }
      );
    }

    // 3. Load verification and determine its responsible category
    const verification =
      await prisma.stocktakingVerification.findUnique({
        where: { id: verificationId },
        select: {
          id: true,
          exerciseId: true,
          assignmentId: true,
          assetId: true,
          status: true,
          observedAssetCode: true,
          observedName: true,
          assignment: {
            select: {
              id: true,
              categoryId: true,
              exercise: {
                select: {
                  id: true,
                  exerciseNo: true,
                  title: true,
                  status: true,
                },
              },
            },
          },
          asset: {
            select: {
              id: true,
              assetCode: true,
              category: {
                select: {
                  id: true,
                  name: true,
                  headCustodianId: true,
                },
              },
            },
          },
        },
      });

    if (!verification) {
      return NextResponse.json(
        { error: "Stocktaking verification not found." },
        { status: 404 }
      );
    }

    if (
      verification.assignment.exercise.status !== "ACTIVE" &&
      verification.assignment.exercise.status !== "UNDER_REVIEW"
    ) {
      return NextResponse.json(
        {
          error:
            "This exercise is not currently available for Head Custodian review.",
        },
        { status: 409 }
      );
    }

    // 4. Determine category ownership
    const categoryId =
      verification.asset?.category.id ??
      verification.assignment.categoryId;

    if (!categoryId) {
      return NextResponse.json(
        {
          error:
            "The responsible category cannot be determined. Admin must resolve the assignment scope before review.",
        },
        { status: 409 }
      );
    }

    const category = await prisma.assetCategory.findUnique({
      where: { id: categoryId },
      select: {
        id: true,
        name: true,
        headCustodianId: true,
      },
    });

    if (!category) {
      return NextResponse.json(
        { error: "The responsible asset category was not found." },
        { status: 404 }
      );
    }

    if (category.headCustodianId !== reviewer.id) {
      return NextResponse.json(
        {
          error:
            "You are not the Head Custodian responsible for this asset category.",
        },
        { status: 403 }
      );
    }

    // 5. Save review and audit record in one transaction
    const result = await prisma.$transaction(async (tx) => {
      const review = await tx.stocktakingReview.create({
        data: {
          verificationId: verification.id,
          reviewedById: reviewer.id,
          decision: decision as typeof REVIEW_DECISIONS[number],
          notes: notes || null,
        },
      });

      await tx.auditLog.create({
        data: {
          action: "REVIEW",
          entity: "STOCKTAKING_VERIFICATION",
          entityId: verification.id,
          description:
            `Head Custodian ${decision} verification for ${
              verification.asset?.assetCode ??
              verification.observedAssetCode ??
              verification.observedName ??
              verification.id
            }.`,
          performedByUserId: reviewer.id,
          metadata: {
            reviewId: review.id,
            verificationId: verification.id,
            exerciseId: verification.exerciseId,
            exerciseNo: verification.assignment.exercise.exerciseNo,
            assignmentId: verification.assignmentId,
            assetId: verification.assetId,
            categoryId: category.id,
            categoryName: category.name,
            decision,
          },
        },
      });

      return review;
    });

    return NextResponse.json(
      {
        message: "Stocktaking review recorded successfully.",
        review: result,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Head Custodian stocktaking review error:", error);

    return NextResponse.json(
      {
        error:
          "An unexpected error occurred while recording the Head Custodian review.",
      },
      { status: 500 }
    );
  }
}
