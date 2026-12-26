
import { NextResponse, connection } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";

export async function GET() {
  await connection();

  try {
    // 1. Verify authenticated session
    const session = await auth();

    if (!session?.user?.id || !session.user.role) {
      return NextResponse.json(
        { success: false, message: "Not authenticated." },
        { status: 401 }
      );
    }

    // 2. Verify current database account and role
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        fullName: true,
        role: true,
        isActive: true,
      },
    });

    if (!user || !user.isActive || user.role !== session.user.role) {
      return NextResponse.json(
        {
          success: false,
          message: "Account is inactive or role has changed.",
        },
        { status: 403 }
      );
    }

    // 3. Only Managing Director can access this dashboard
    if (
      user.role !== "MANAGING_DIRECTOR" ||
      !hasPermission(user.role, "dashboard:view_company") ||
      !hasPermission(user.role, "assets:view_company")
    ) {
      return NextResponse.json(
        { success: false, message: "Access denied." },
        { status: 403 }
      );
    }

    // 4. Prepare the last twelve calendar months
    const now = new Date();

    const firstMonth = new Date(
      now.getFullYear(),
      now.getMonth() - 11,
      1
    );

    // Exclusive beginning of the current month.
    const currentMonthStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      1
    );

    const nextMonthStart = new Date(
      now.getFullYear(),
      now.getMonth() + 1,
      1
    );

    const previousMonthEnd = new Date(
      currentMonthStart.getTime() - 1
    );

    const months = Array.from({ length: 12 }, (_, index) => {
      const date = new Date(
        firstMonth.getFullYear(),
        firstMonth.getMonth() + index,
        1
      );

      return {
        key: `${date.getFullYear()}-${String(
          date.getMonth() + 1
        ).padStart(2, "0")}`,
        label: date.toLocaleDateString("en-US", {
          month: "short",
          year: "numeric",
        }),
      };
    });

    const monthTotals = Object.fromEntries(
      months.map((month) => [month.key, 0])
    ) as Record<string, number>;

    const getMonthKey = (date: Date) =>
      `${date.getFullYear()}-${String(
        date.getMonth() + 1
      ).padStart(2, "0")}`;

    // 5. Load company-wide information and trend records
    const [
      totalAssets,
      availableAssets,
      assignedAssets,
      maintenanceAssets,
      disposedAssets,
      lostAssets,
      pendingDisposals,
      pendingMaintenance,
      pendingMovements,
      categories,
      recentAssets,
      disposalRequests,
      assetsForValuation,
      assetsForPreviousMonthValuation,
      recentActivities,
      departmentCount,
      employeeCount,

      // Trend data
      depreciationTrendRecords,
      disposalTrendRecords,
      maintenanceTrendRecords,
      movementTrendRecords,
      registrationTrendRecords,
    ] = await Promise.all([
      prisma.asset.count(),

      prisma.asset.count({
        where: { status: "AVAILABLE" },
      }),

      prisma.asset.count({
        where: { status: "ASSIGNED" },
      }),

      prisma.asset.count({
        where: { status: "UNDER_MAINTENANCE" },
      }),

      prisma.asset.count({
        where: { status: "DISPOSED" },
      }),

      prisma.asset.count({
        where: { status: "LOST" },
      }),

      // Disposal requests awaiting Managing Director review
      prisma.assetDisposalRequest.count({
        where: { approvalStatus: "HEAD_APPROVED" },
      }),

      prisma.maintenance.count({
        where: {
          status: {
            in: ["REPORTED", "IN_PROGRESS", "COMPLETION_SUBMITTED"],
          },
        },
      }),

      prisma.assetMovement.count({
        where: { status: "PENDING" },
      }),

      prisma.assetCategory.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          code: true,
          _count: {
            select: {
              assets: true,
            },
          },
        },
        orderBy: { name: "asc" },
      }),

      prisma.asset.findMany({
        take: 8,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          assetCode: true,
          name: true,
          status: true,
          condition: true,
          purchasePrice: true,
          currency: true,
          createdAt: true,
          category: {
            select: { name: true, code: true },
          },
          department: {
            select: { name: true },
          },
        },
      }),

      // Disposal requests awaiting Managing Director review
      prisma.assetDisposalRequest.findMany({
        where: {
          approvalStatus: "HEAD_APPROVED",
        },
        take: 8,
        orderBy: { submittedAt: "asc" },
        select: {
          id: true,
          reason: true,
          approvalStatus: true,
          submittedAt: true,
          reviewedAt: true,
          reviewNotes: true,
          asset: {
            select: {
              id: true,
              assetCode: true,
              name: true,
              status: true,
              purchasePrice: true,
              currency: true,
              category: {
                select: { name: true },
              },
              department: {
                select: { name: true },
              },
            },
          },
          submittedBy: {
            select: { fullName: true },
          },
          reviewedBy: {
            select: { fullName: true },
          },
        },
      }),

      // Current active portfolio valuation.
      // Disposed assets are excluded.
      prisma.asset.findMany({
        where: {
          status: { not: "DISPOSED" },
        },
        select: {
          purchasePrice: true,
          depreciationRecords: {
            take: 1,
            orderBy: { period: "desc" },
            select: {
              accumulatedDepreciation: true,
              bookValue: true,
              period: true,
            },
          },
        },
      }),

      // Reconstruct previous month-end portfolio.
      prisma.asset.findMany({
        where: {
          createdAt: {
            lt: currentMonthStart,
          },
          OR: [
            {
              status: {
                not: "DISPOSED",
              },
            },
            {
              disposedAt: {
                gte: currentMonthStart,
              },
            },
          ],
        },
        select: {
          purchasePrice: true,
          depreciationRecords: {
            where: {
              period: {
                lt: currentMonthStart,
              },
            },
            take: 1,
            orderBy: {
              period: "desc",
            },
            select: {
              accumulatedDepreciation: true,
              bookValue: true,
              period: true,
            },
          },
        },
      }),

      prisma.auditLog.findMany({
        take: 10,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          action: true,
          entity: true,
          entityId: true,
          description: true,
          createdAt: true,
          performedByUser: {
            select: { fullName: true },
          },
          performedBy: {
            select: { fullName: true },
          },
        },
      }),

      prisma.department.count(),

      prisma.employee.count({
        where: { isActive: true },
      }),

      // Depreciation trend uses actual accounting period.
      prisma.assetDepreciationRecord.findMany({
        where: {
          period: {
            gte: firstMonth,
            lt: nextMonthStart,
          },
        },
        select: {
          depreciationAmount: true,
          period: true,
        },
      }),

      // Disposal requests submitted during the last twelve months
      prisma.assetDisposalRequest.findMany({
        where: {
          submittedAt: { gte: firstMonth, lt: nextMonthStart },
        },
        select: {
          submittedAt: true,
        },
      }),

      // Maintenance requests use their actual reported date
      prisma.maintenance.findMany({
        where: {
          reportedAt: { gte: firstMonth, lt: nextMonthStart },
        },
        select: {
          reportedAt: true,
        },
      }),

      // Movement requests use their actual requested date
      prisma.assetMovement.findMany({
        where: {
          requestedAt: { gte: firstMonth, lt: nextMonthStart },
        },
        select: {
          requestedAt: true,
        },
      }),

      // Count only officially approved registrations
      // that have an approved asset linked to them.
      prisma.assetRegistrationRequest.findMany({
        where: {
          approvalStatus: "APPROVED",
          approvedAssetId: {
            not: null,
          },
          reviewedAt: {
            gte: firstMonth,
            lt: nextMonthStart,
          },
        },
        select: {
          reviewedAt: true,
        },
      }),
    ]);

    // 6. Calculate current active portfolio values
    let totalPurchaseValue = 0;
    let accumulatedDepreciation = 0;
    let netBookValue = 0;
    let assetsWithoutPurchasePrice = 0;

    for (const asset of assetsForValuation) {
      const purchasePrice = asset.purchasePrice
        ? Number(asset.purchasePrice)
        : null;

      if (purchasePrice === null) {
        assetsWithoutPurchasePrice += 1;
        continue;
      }

      totalPurchaseValue += purchasePrice;

      const latestRecord = asset.depreciationRecords[0];

      if (latestRecord) {
        accumulatedDepreciation += Number(
          latestRecord.accumulatedDepreciation
        );

        netBookValue += Number(latestRecord.bookValue);
      } else {
        netBookValue += purchasePrice;
      }
    }

    // 7. Calculate previous month-end NBV
    let previousMonthNetBookValue = 0;
    let previousMonthAssetsWithoutPurchasePrice = 0;

    for (const asset of assetsForPreviousMonthValuation) {
      const purchasePrice = asset.purchasePrice
        ? Number(asset.purchasePrice)
        : null;

      if (purchasePrice === null) {
        previousMonthAssetsWithoutPurchasePrice += 1;
        continue;
      }

      const previousMonthRecord = asset.depreciationRecords[0];

      if (previousMonthRecord) {
        previousMonthNetBookValue += Number(
          previousMonthRecord.bookValue
        );
      } else {
        previousMonthNetBookValue += purchasePrice;
      }
    }

    const roundedFinancials = {
      totalPurchaseValue: Number(totalPurchaseValue.toFixed(2)),
      accumulatedDepreciation: Number(
        accumulatedDepreciation.toFixed(2)
      ),
      netBookValue: Number(netBookValue.toFixed(2)),
      previousMonthNetBookValue: Number(
        previousMonthNetBookValue.toFixed(2)
      ),
      assetsWithoutPurchasePrice,
      previousMonthAssetsWithoutPurchasePrice,
      previousMonthEnd: previousMonthEnd.toISOString(),
      currency: "TZS",
    };

    // 8. Build twelve-month trend data.
    // Months without records automatically remain zero.
    const depreciationByMonth = { ...monthTotals };
    const disposalsByMonth = { ...monthTotals };
    const maintenanceByMonth = { ...monthTotals };
    const movementsByMonth = { ...monthTotals };
    const registrationsByMonth = { ...monthTotals };

    for (const record of depreciationTrendRecords) {
      const key = getMonthKey(record.period);

      if (key in depreciationByMonth) {
        depreciationByMonth[key] += Number(
          record.depreciationAmount
        );
      }
    }

    for (const record of disposalTrendRecords) {
      const key = getMonthKey(record.submittedAt);

      if (key in disposalsByMonth) {
        disposalsByMonth[key] += 1;
      }
    }

    for (const record of maintenanceTrendRecords) {
      const key = getMonthKey(record.reportedAt);

      if (key in maintenanceByMonth) {
        maintenanceByMonth[key] += 1;
      }
    }

    for (const record of movementTrendRecords) {
      const key = getMonthKey(record.requestedAt);

      if (key in movementsByMonth) {
        movementsByMonth[key] += 1;
      }
    }

    for (const record of registrationTrendRecords) {
      if (!record.reviewedAt) continue;

      const key = getMonthKey(record.reviewedAt);

      if (key in registrationsByMonth) {
        registrationsByMonth[key] += 1;
      }
    }

    const trends = {
      months: months.map((month) => month.label),

      depreciation: months.map((month) =>
        Number(depreciationByMonth[month.key].toFixed(2))
      ),

      disposals: months.map(
        (month) => disposalsByMonth[month.key]
      ),

      maintenance: months.map(
        (month) => maintenanceByMonth[month.key]
      ),

      movements: months.map(
        (month) => movementsByMonth[month.key]
      ),

      registrations: months.map(
        (month) => registrationsByMonth[month.key]
      ),
    };

    // 9. Return executive dashboard data
    return NextResponse.json({
      success: true,

      user: {
        id: user.id,
        fullName: user.fullName,
        role: user.role,
      },

      stats: {
        totalAssets,
        availableAssets,
        assignedAssets,
        maintenanceAssets,
        disposedAssets,
        lostAssets,
        pendingDisposals,
        pendingMaintenance,
        pendingMovements,
        departmentCount,
        employeeCount,
      },

      financials: roundedFinancials,

      trends,

      categories: categories.map((category) => ({
        id: category.id,
        name: category.name,
        code: category.code,
        totalAssets: category._count.assets,
      })),

      disposalRequests: disposalRequests.map((request) => ({
        id: request.id,
        reason: request.reason,
        approvalStatus: request.approvalStatus,
        submittedAt: request.submittedAt,
        reviewedAt: request.reviewedAt,
        reviewNotes: request.reviewNotes,
        asset: {
          ...request.asset,
          purchasePrice: request.asset.purchasePrice
            ? Number(request.asset.purchasePrice)
            : null,
        },
        submittedBy: request.submittedBy,
        reviewedBy: request.reviewedBy,
      })),

      recentAssets: recentAssets.map((asset) => ({
        ...asset,
        purchasePrice: asset.purchasePrice
          ? Number(asset.purchasePrice)
          : null,
      })),

      recentActivities: recentActivities.map((activity) => ({
        ...activity,
        performedBy:
          activity.performedByUser?.fullName ||
          activity.performedBy?.fullName ||
          "System",
      })),
    });
  } catch (error) {
    console.error("MANAGING_DIRECTOR_DASHBOARD_ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load Managing Director dashboard data.",
      },
      { status: 500 }
    );
  }
}
