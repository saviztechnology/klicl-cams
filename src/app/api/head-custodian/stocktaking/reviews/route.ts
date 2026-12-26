
import { NextRequest, NextResponse, connection } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const HEAD_CUSTODIAN_ROLES = [
  "HEAD_OF_ICT",
  "HCAM",
  "HEAD_OF_MAINTENANCE_SERVICE",
] as const;

const ALLOWED_STATUSES = [
  "VERIFIED",
  "MISSING",
  "CONDITION_MISMATCH",
  "LOCATION_MISMATCH",
  "DETAILS_MISMATCH",
  "NOT_IN_REGISTER",
  "EXCLUDED",
] as const;

export async function GET(request: NextRequest) {
  await connection();

  try {
    // 1. Authenticate user
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Unauthorized. Please sign in." },
        { status: 401 }
      );
    }

    // 2. Verify active Head Custodian account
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

    // 3. Find categories managed by this Head Custodian
    const categories = await prisma.assetCategory.findMany({
      where: {
        headCustodianId: reviewer.id,
      },
      select: {
        id: true,
        name: true,
        code: true,
      },
    });

    const categoryIds = categories.map((category) => category.id);

    if (categoryIds.length === 0) {
      return NextResponse.json({
        categories: [],
        summary: {
          total: 0,
          awaitingReview: 0,
          confirmed: 0,
          returned: 0,
          disputed: 0,
        },
        verifications: [],
      });
    }

    // 4. Validate optional status filter
    const status = request.nextUrl.searchParams.get("status");

    if (
      status &&
      !ALLOWED_STATUSES.includes(
        status as (typeof ALLOWED_STATUSES)[number]
      )
    ) {
      return NextResponse.json(
        { error: "Invalid verification status filter." },
        { status: 400 }
      );
    }

    // 5. Load only verifications belonging to submitted assignments
    const verifications =
      await prisma.stocktakingVerification.findMany({
        where: {
          ...(status
            ? {
                status: status as (typeof ALLOWED_STATUSES)[number],
              }
            : {}),

          assignment: {
            completedAt: {
              not: null,
            },
            exercise: {
              status: {
                in: ["ACTIVE", "UNDER_REVIEW"],
              },
            },
          },

          OR: [
            {
              asset: {
                is: {
                  category: {
                    headCustodianId: reviewer.id,
                  },
                },
              },
            },
            {
              assetId: null,
              assignment: {
                categoryId: {
                  in: categoryIds,
                },
              },
            },
          ],
        },

        orderBy: {
          createdAt: "desc",
        },

        select: {
          id: true,
          status: true,
          observedCondition: true,
          observedAssetCode: true,
          observedName: true,
          observedLocation: true,
          notes: true,
          expectedSnapshot: true,
          observedSnapshot: true,
          createdAt: true,

          exercise: {
            select: {
              id: true,
              exerciseNo: true,
              title: true,
              status: true,
            },
          },

          assignment: {
            select: {
              id: true,
              completedAt: true,
              inspector: {
                select: {
                  id: true,
                  fullName: true,
                  username: true,
                },
              },
            },
          },

          asset: {
            select: {
              id: true,
              assetCode: true,
              name: true,
              condition: true,
              status: true,
              category: {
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
                },
              },
            },
          },

          stocktakingReviews: {
            orderBy: {
              reviewedAt: "desc",
            },
            select: {
              id: true,
              decision: true,
              notes: true,
              reviewedAt: true,
              reviewedBy: {
                select: {
                  id: true,
                  fullName: true,
                  username: true,
                },
              },
            },
          },
        },
      });

    // 6. Calculate review summary using latest review
    const summary = {
      total: verifications.length,

      awaitingReview: verifications.filter(
        (item) => item.stocktakingReviews.length === 0
      ).length,

      confirmed: verifications.filter(
        (item) =>
          item.stocktakingReviews[0]?.decision === "CONFIRMED"
      ).length,

      returned: verifications.filter(
        (item) =>
          item.stocktakingReviews[0]?.decision === "RETURNED"
      ).length,

      disputed: verifications.filter(
        (item) =>
          item.stocktakingReviews[0]?.decision === "DISPUTED"
      ).length,
    };

    return NextResponse.json({
      categories,
      summary,
      verifications,
    });
  } catch (error) {
    console.error("Head Custodian review inbox error:", error);

    return NextResponse.json(
      { error: "Unable to load stocktaking review inbox." },
      { status: 500 }
    );
  }
}
