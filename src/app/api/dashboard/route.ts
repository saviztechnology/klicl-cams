
import { NextResponse, connection } from "next/server";
import { Prisma, type UserRole } from "@/generated/prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";

const headRoles: UserRole[] = [
  "HEAD_OF_ICT",
  "HCAM",
  "HEAD_OF_MAINTENANCE_SERVICE",
];

export async function GET() {
  await connection();

  try {
    const session = await auth();

    if (!session?.user?.id || !session.user.role) {
      return NextResponse.json(
        { success: false, message: "Not authenticated" },
        { status: 401 }
      );
    }

    // Always verify the account and role from the database.
    const dbUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        fullName: true,
        role: true,
        isActive: true,
        managerId: true,
      },
    });

    if (
      !dbUser ||
      !dbUser.isActive ||
      dbUser.role !== session.user.role
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Account is inactive or role has changed",
        },
        { status: 403 }
      );
    }

    const role = dbUser.role;
    const isAdmin = role === "SYSTEM_ADMIN";

    const canViewCompanyAssets =
      hasPermission(role, "assets:view_company") ||
      hasPermission(role, "finance:view_company_assets");

    const canViewAssignedAssets =
      hasPermission(role, "assets:view_assigned");

    if (
      !hasPermission(role, "dashboard:view") ||
      (!canViewCompanyAssets && !canViewAssignedAssets)
    ) {
      return NextResponse.json(
        { success: false, message: "Access denied" },
        { status: 403 }
      );
    }

    // Determine which categories the user may access.
    let categoryWhere: {
      isActive?: boolean;
      headCustodianId?: string;
    } = {};

    if (isAdmin) {
      // Admin sees active and inactive categories.
      categoryWhere = {};
    } else if (canViewCompanyAssets) {
      // MD and Finance can view all active company categories.
      categoryWhere = { isActive: true };
    } else if (headRoles.includes(role)) {
      // Head Custodians see only their own categories.
      categoryWhere = {
        isActive: true,
        headCustodianId: dbUser.id,
      };
    } else if (role === "SUBORDINATE" && dbUser.managerId) {
      // Subordinates inherit their Head Custodian's category scope.
      const manager = await prisma.user.findUnique({
        where: { id: dbUser.managerId },
        select: {
          id: true,
          role: true,
          isActive: true,
        },
      });

      if (
        manager &&
        manager.isActive &&
        headRoles.includes(manager.role)
      ) {
        categoryWhere = {
          isActive: true,
          headCustodianId: manager.id,
        };
      } else {
        categoryWhere = {
          isActive: true,
          headCustodianId: "__NO_ASSIGNED_CUSTODIAN__",
        };
      }
    } else {
      categoryWhere = {
        isActive: true,
        headCustodianId: "__NO_ASSIGNED_CUSTODIAN__",
      };
    }

    const categories = await prisma.assetCategory.findMany({
      where: categoryWhere,
      select: {
        id: true,
        name: true,
        code: true,
        isActive: true,
        _count: {
          select: { assets: true },
        },
      },
      orderBy: { name: "asc" },
    });

    const categoryIds = categories.map(
      (category) => category.id
    );

    // Company viewers see company assets.
    // Other users are limited to their assigned categories.
    const assetWhere = canViewCompanyAssets
      ? {}
      : {
          categoryId: { in: categoryIds },
        };

    // Registration trend: last 12 months.
    // The same category access scope is applied to this query.
    const now = new Date();

    const trendStart = new Date(
      now.getFullYear(),
      now.getMonth() - 11,
      1
    );

    const trendRows = canViewCompanyAssets
      ? await prisma.$queryRaw<
          { month: string; total: number }[]
        >`
          SELECT
            TO_CHAR(
              DATE_TRUNC('month', "createdAt"),
              'YYYY-MM'
            ) AS month,
            COUNT(*)::int AS total
          FROM "Asset"
          WHERE "createdAt" >= ${trendStart}
          GROUP BY DATE_TRUNC('month', "createdAt")
          ORDER BY DATE_TRUNC('month', "createdAt") ASC
        `
      : categoryIds.length > 0
        ? await prisma.$queryRaw<
            { month: string; total: number }[]
          >`
            SELECT
              TO_CHAR(
                DATE_TRUNC('month', "createdAt"),
                'YYYY-MM'
              ) AS month,
              COUNT(*)::int AS total
            FROM "Asset"
            WHERE "createdAt" >= ${trendStart}
              AND "categoryId" IN (${Prisma.join(categoryIds)})
            GROUP BY DATE_TRUNC('month', "createdAt")
            ORDER BY DATE_TRUNC('month', "createdAt") ASC
          `
        : [];

    // Fill months without registrations with zero.
    const registrationTrend = Array.from(
      { length: 12 },
      (_, index) => {
        const monthDate = new Date(
          now.getFullYear(),
          now.getMonth() - 11 + index,
          1
        );

        const year = monthDate.getFullYear();
        const monthNumber = String(
          monthDate.getMonth() + 1
        ).padStart(2, "0");

        const monthKey = `${year}-${monthNumber}`;

        const matchingRow = trendRows.find(
          (row) => row.month === monthKey
        );

        return {
          month: monthKey,
          total: matchingRow?.total ?? 0,
        };
      }
    );

    const canReviewRegistrations = hasPermission(
      role,
      "assets:review_registration"
    );

    const canReviewMaintenance = hasPermission(
      role,
      "maintenance:review"
    );

    const canReviewCompletions = hasPermission(
      role,
      "maintenance:review_completion"
    );

    const canReviewDisposals = hasPermission(
      role,
      "disposal:review"
    );

    const [
      totalAssets,
      availableAssets,
      assignedAssets,
      maintenanceAssets,
      disposedAssets,
      lostAssets,
      pendingRegistrations,
      pendingMaintenance,
      completionReviews,
      pendingDisposals,
      recentAssets,
      recentActivities,
    ] = await Promise.all([
      prisma.asset.count({
        where: assetWhere,
      }),

      prisma.asset.count({
        where: {
          ...assetWhere,
          status: "AVAILABLE",
        },
      }),

      prisma.asset.count({
        where: {
          ...assetWhere,
          status: "ASSIGNED",
        },
      }),

      prisma.asset.count({
        where: {
          ...assetWhere,
          status: "UNDER_MAINTENANCE",
        },
      }),

      prisma.asset.count({
        where: {
          ...assetWhere,
          status: "DISPOSED",
        },
      }),

      prisma.asset.count({
        where: {
          ...assetWhere,
          status: "LOST",
        },
      }),

      canReviewRegistrations
        ? prisma.assetRegistrationRequest.count({
            where: isAdmin
              ? { approvalStatus: "PENDING" }
              : {
                  categoryId: { in: categoryIds },
                  approvalStatus: "PENDING",
                },
          })
        : Promise.resolve(0),

      canReviewMaintenance
        ? prisma.maintenance.count({
            where: {
              asset: assetWhere,
              status: "REPORTED",
            },
          })
        : Promise.resolve(0),

      canReviewCompletions
        ? prisma.maintenance.count({
            where: {
              asset: assetWhere,
              status: "COMPLETION_SUBMITTED",
            },
          })
        : Promise.resolve(0),

      canReviewDisposals
        ? prisma.assetDisposalRequest.count({
            where: {
              asset: assetWhere,
              approvalStatus: "PENDING",
            },
          })
        : Promise.resolve(0),

      prisma.asset.findMany({
        where: assetWhere,
        take: 8,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          assetCode: true,
          name: true,
          status: true,
          createdAt: true,
          category: {
            select: {
              name: true,
              code: true,
            },
          },
          department: {
            select: {
              name: true,
            },
          },
        },
      }),

      isAdmin
        ? prisma.auditLog.findMany({
            take: 10,
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              action: true,
              entity: true,
              description: true,
              createdAt: true,
              performedByUser: {
                select: {
                  fullName: true,
                },
              },
            },
          })
        : Promise.resolve([]),
    ]);

    // Only System Admin receives the custodian summary.
    const custodianSummary = isAdmin
      ? await Promise.all(
          headRoles.map(async (headRole) => {
            const custodianCategories =
              await prisma.assetCategory.findMany({
                where: {
                  headCustodian: {
                    role: headRole,
                    isActive: true,
                  },
                },
                select: {
                  id: true,
                },
              });

            const ids = custodianCategories.map(
              (category) => category.id
            );

            const count = await prisma.asset.count({
              where: {
                categoryId: { in: ids },
              },
            });

            return {
              role: headRole,
              totalAssets: count,
            };
          })
        )
      : [];

    return NextResponse.json({
      success: true,

      user: {
        id: dbUser.id,
        fullName: dbUser.fullName,
        role: dbUser.role,
        isActive: dbUser.isActive,
      },

      scope: canViewCompanyAssets
        ? "COMPANY"
        : "MY_CATEGORIES",

      stats: {
        totalAssets,
        availableAssets,
        assignedAssets,
        maintenanceAssets,
        disposedAssets,
        lostAssets,
        pendingRegistrations,
        pendingMaintenance,
        completionReviews,
        pendingDisposals,
      },

      categories: categories.map((category) => ({
        id: category.id,
        name: category.name,
        code: category.code,
        isActive: category.isActive,
        totalAssets: category._count.assets,
      })),

      custodianSummary,
      registrationTrend,
      recentAssets,
      recentActivities,
    });
  } catch (error) {
    console.error("DASHBOARD_API_ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load dashboard data.",
      },
      { status: 500 }
    );
  }
  }
