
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

type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate Head Custodian
    const session = await auth();

    if (
      !session?.user?.id ||
      !HEAD_CUSTODIAN_ROLES.includes(
        session.user.role as (typeof HEAD_CUSTODIAN_ROLES)[number]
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
        reviewer.role as (typeof HEAD_CUSTODIAN_ROLES)[number]
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Your Head Custodian account is inactive or unauthorized.",
        },
        { status: 403 }
      );
    }

    // 2. Parse and validate request body
    let body: Record<string, unknown>;

    try {
      const parsed: unknown = await request.json();

      if (
        !parsed ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      ) {
        return NextResponse.json(
          { error: "Request body must be a valid JSON object." },
          { status: 400 }
        );
      }

      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    // 3. Validate verification IDs
    const rawIds = body.verificationIds;

    if (
      !Array.isArray(rawIds) ||
      rawIds.length === 0 ||
      rawIds.length > 200 ||
      !rawIds.every(
        (id) => typeof id === "string" && id.trim().length > 0
      )
    ) {
      return NextResponse.json(
        {
          error: "Provide between 1 and 200 valid verification IDs.",
        },
        { status: 400 }
      );
    }

    const verificationIds = (rawIds as string[]).map((id) =>
      id.trim()
    );

    if (new Set(verificationIds).size !== verificationIds.length) {
      return NextResponse.json(
        { error: "Duplicate verification IDs are not allowed." },
        { status: 400 }
      );
    }

    // 4. Validate decision and notes
    const decision =
      typeof body.decision === "string"
        ? body.decision.trim()
        : "";

    const notes =
      typeof body.notes === "string"
        ? body.notes.trim()
        : "";

    if (
      !REVIEW_DECISIONS.includes(decision as ReviewDecision)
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
            "Notes are required when returning or disputing verifications.",
        },
        { status: 400 }
      );
    }

    // 5. Load selected verifications
    const verifications =
      await prisma.stocktakingVerification.findMany({
        where: {
          id: { in: verificationIds },
        },
        select: {
          id: true,
          exerciseId: true,
          assignmentId: true,
          assetId: true,
          observedAssetCode: true,
          observedName: true,

          assignment: {
            select: {
              id: true,
              categoryId: true,
              completedAt: true,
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

          stocktakingReviews: {
            select: {
              id: true,
              decision: true,
              reviewedAt: true,
            },
            orderBy: {
              reviewedAt: "desc",
            },
            take: 1,
          },
        },
      });

    if (verifications.length !== verificationIds.length) {
      return NextResponse.json(
        {
          error:
            "One or more selected verifications were not found. No reviews were saved.",
        },
        { status: 404 }
      );
    }

    // 6. Ensure all records belong to one assignment
    const assignmentIds = new Set(
      verifications.map((item) => item.assignmentId)
    );

    if (assignmentIds.size !== 1) {
      return NextResponse.json(
        {
          error:
            "Bulk review must contain assets from one Inspector assignment only. Select one assignment at a time.",
        },
        { status: 400 }
      );
    }

    const assignment = verifications[0].assignment;

    // 7. Validate assignment submission
    if (!assignment.completedAt) {
      return NextResponse.json(
        {
          error:
            "This Inspector assignment has not been submitted yet. Only submitted assignments can be reviewed.",
        },
        { status: 409 }
      );
    }

    // 8. Validate each verification
    const validatedItems: {
      verification: (typeof verifications)[number];
      categoryId: string;
      categoryName: string;
    }[] = [];

    for (const verification of verifications) {
      // Ensure verification belongs to its assignment exercise
      if (
        verification.exerciseId !==
        verification.assignment.exercise.id
      ) {
        return NextResponse.json(
          {
            error:
              "A verification does not match its assigned stocktaking exercise.",
          },
          { status: 409 }
        );
      }

      const exerciseStatus =
        verification.assignment.exercise.status;

      if (
        exerciseStatus !== "ACTIVE" &&
        exerciseStatus !== "UNDER_REVIEW"
      ) {
        return NextResponse.json(
          {
            error:
              "One or more selected exercises are not available for review. No reviews were saved.",
          },
          { status: 409 }
        );
      }

      if (verification.stocktakingReviews.length > 0) {
        return NextResponse.json(
          {
            error:
              "One or more selected verifications have already been reviewed. Refresh the list and select pending items only.",
          },
          { status: 409 }
        );
      }

      const categoryId =
        verification.asset?.category.id ??
        verification.assignment.categoryId;

      if (!categoryId) {
        return NextResponse.json(
          {
            error:
              "A selected verification has no identifiable asset category. Admin must resolve its assignment scope.",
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
          {
            error:
              "A selected verification has an invalid asset category.",
          },
          { status: 404 }
        );
      }

      if (category.headCustodianId !== reviewer.id) {
        return NextResponse.json(
          {
            error:
              "You are not authorized to review every selected asset. No reviews were saved.",
          },
          { status: 403 }
        );
      }

      validatedItems.push({
        verification,
        categoryId: category.id,
        categoryName: category.name,
      });
    }

    // 9. Save all reviews and audit logs atomically
    const result = await prisma.$transaction(
      async (tx) => {
        // Recheck duplicate reviews inside transaction
        const existingReviews =
          await tx.stocktakingReview.findMany({
            where: {
              verificationId: { in: verificationIds },
            },
            select: {
              verificationId: true,
            },
          });

        if (existingReviews.length > 0) {
          return {
            conflict: true as const,
            reviews: [],
          };
        }

        // Recheck assignment submission and exercise status
        const currentAssignment =
          await tx.stocktakingAssignment.findUnique({
            where: {
              id: assignment.id,
            },
            select: {
              id: true,
              completedAt: true,
              exercise: {
                select: {
                  id: true,
                  status: true,
                },
              },
            },
          });

        if (
          !currentAssignment ||
          !currentAssignment.completedAt ||
          !["ACTIVE", "UNDER_REVIEW"].includes(
            currentAssignment.exercise.status
          )
        ) {
          throw new Error(
            "BULK_REVIEW_ASSIGNMENT_NOT_AVAILABLE"
          );
        }

        // Recheck category ownership inside transaction
        const categoryIds = [
          ...new Set(
            validatedItems.map((item) => item.categoryId)
          ),
        ];

        const ownedCategories =
          await tx.assetCategory.findMany({
            where: {
              id: { in: categoryIds },
              headCustodianId: reviewer.id,
            },
            select: {
              id: true,
            },
          });

        if (ownedCategories.length !== categoryIds.length) {
          throw new Error(
            "BULK_REVIEW_CATEGORY_ACCESS_CHANGED"
          );
        }

        // Save one review and one audit log for every verification
        const savedReviews: Awaited<
          ReturnType<typeof tx.stocktakingReview.create>
        >[] = [];

        for (const item of validatedItems) {
          const verification = item.verification;

          const review = await tx.stocktakingReview.create({
            data: {
              verificationId: verification.id,
              reviewedById: reviewer.id,
              decision: decision as ReviewDecision,
              notes: notes || null,
            },
          });

          await tx.auditLog.create({
            data: {
              action: "REVIEW",
              entity: "STOCKTAKING_VERIFICATION",
              entityId: verification.id,
              description:
                `Head Custodian bulk ${decision} verification for ${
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
                exerciseNo:
                  verification.assignment.exercise.exerciseNo,
                assignmentId: verification.assignmentId,
                assetId: verification.assetId,
                categoryId: item.categoryId,
                categoryName: item.categoryName,
                decision,
                bulkReview: true,
                bulkCount: verificationIds.length,
              },
            },
          });

          savedReviews.push(review);
        }

        return {
          conflict: false as const,
          reviews: savedReviews,
        };
      },
      {
        isolationLevel: "Serializable",
      }
    );

    // 10. Handle duplicate-review conflict
    if (result.conflict) {
      return NextResponse.json(
        {
          error:
            "One or more selected verifications have already been reviewed. Refresh the list and try again.",
        },
        { status: 409 }
      );
    }

    // 11. Successful response
    return NextResponse.json(
      {
        message: `${result.reviews.length} stocktaking verifications reviewed successfully.`,
        count: result.reviews.length,
        decision,
        reviews: result.reviews,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(
      "Head Custodian bulk stocktaking review error:",
      error
    );

    // Assignment changed or is no longer available
    if (
      error instanceof Error &&
      error.message === "BULK_REVIEW_ASSIGNMENT_NOT_AVAILABLE"
    ) {
      return NextResponse.json(
        {
          error:
            "The assignment is no longer available for review. Refresh and try again.",
        },
        { status: 409 }
      );
    }

    // Category ownership changed
    if (
      error instanceof Error &&
      error.message === "BULK_REVIEW_CATEGORY_ACCESS_CHANGED"
    ) {
      return NextResponse.json(
        {
          error:
            "Your category review permissions have changed. Refresh and try again.",
        },
        { status: 403 }
      );
    }

    // Prisma serialization conflict
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2034"
    ) {
      return NextResponse.json(
        {
          error:
            "A review operation was happening at the same time. Refresh the page and try again.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        error:
          "An unexpected error occurred while recording the bulk stocktaking review.",
      },
      { status: 500 }
    );
  }
}
