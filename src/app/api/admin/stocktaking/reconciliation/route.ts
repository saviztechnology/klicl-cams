
import { NextRequest, NextResponse, connection } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const ALLOWED_STATUSES = [
  "MISSING",
  "CONDITION_MISMATCH",
  "LOCATION_MISMATCH",
  "DETAILS_MISMATCH",
  "NOT_IN_REGISTER",
] as const;

type AllowedStatus = (typeof ALLOWED_STATUSES)[number];

export async function GET(request: NextRequest) {
  await connection();

  try {
    // 1. Authenticate System Admin
    const session = await auth();

    if (
      !session?.user?.id ||
      session.user.role !== "SYSTEM_ADMIN"
    ) {
      return NextResponse.json(
        { success: false, message: "SYSTEM_ADMIN access required." },
        { status: 403 }
      );
    }

    // 2. Verify active administrator
    const admin = await prisma.user.findFirst({
      where: {
        id: session.user.id,
        role: "SYSTEM_ADMIN",
        isActive: true,
      },
      select: { id: true },
    });

    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Active administrator not found." },
        { status: 403 }
      );
    }

    // 3. Read filters
    const params = request.nextUrl.searchParams;
    const exerciseId = params.get("exerciseId");
    const statusParam = params.get("status");

    if (
      statusParam &&
      !ALLOWED_STATUSES.includes(statusParam as AllowedStatus)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid reconciliation status." },
        { status: 400 }
      );
    }

    // 4. Load eligible verification records
    const records = await prisma.stocktakingVerification.findMany({
      where: {
        ...(exerciseId ? { exerciseId } : {}),
        status: statusParam
          ? (statusParam as AllowedStatus)
          : { in: [...ALLOWED_STATUSES] },

        assignment: {
          is: {
            completedAt: { not: null },
          },
        },

        exercise: {
          status: {
            in: ["ACTIVE", "UNDER_REVIEW", "RECONCILIATION"],
          },
        },

        reconciliation: null,

        stocktakingReviews: {
          some: {
            decision: "CONFIRMED",
          },
        },

        OR: [
          { assetId: null },
          {
            asset: {
              is: {
                status: { not: "DISPOSED" },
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
        exerciseId: true,
        assignmentId: true,
        assetId: true,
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
            locationId: true,
            departmentId: true,

            category: {
              select: {
                id: true,
                name: true,
                code: true,
                headCustodianId: true,
              },
            },

            department: {
              select: {
                id: true,
                name: true,
              },
            },

            location: {
              select: {
                id: true,
                name: true,
                parentId: true,
              },
            },
          },
        },

        stocktakingReviews: {
          orderBy: {
            reviewedAt: "desc",
          },
          take: 1,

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
                role: true,
              },
            },
          },
        },

        reconciliation: {
          select: {
            id: true,
            status: true,
            notes: true,
            approvedAt: true,
            appliedAt: true,

            approvedBy: {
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

    // 5. Only the latest review can authorize reconciliation
    const confirmedRecords = records.filter(
      (record) => record.stocktakingReviews[0]?.decision === "CONFIRMED"
    );

    // 6. Summary
    const summary = {
      totalConfirmed: confirmedRecords.length,

      registeredAssets: confirmedRecords.filter(
        (record) => record.assetId !== null
      ).length,

      unregisteredAssets: confirmedRecords.filter(
        (record) => record.status === "NOT_IN_REGISTER"
      ).length,

      missingAssets: confirmedRecords.filter(
        (record) => record.status === "MISSING"
      ).length,

      conditionDifferences: confirmedRecords.filter(
        (record) => record.status === "CONDITION_MISMATCH"
      ).length,

      locationDifferences: confirmedRecords.filter(
        (record) => record.status === "LOCATION_MISMATCH"
      ).length,

      detailsDifferences: confirmedRecords.filter(
        (record) => record.status === "DETAILS_MISMATCH"
      ).length,

      notInRegister: confirmedRecords.filter(
        (record) => record.status === "NOT_IN_REGISTER"
      ).length,
    };

    return NextResponse.json({
      success: true,
      message: "Stocktaking reconciliation records loaded successfully.",
      summary,
      records: confirmedRecords,
    });
  } catch (error) {
    console.error("Stocktaking reconciliation GET error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to load reconciliation records.",
      },
      { status: 500 }
    );
  }
}
