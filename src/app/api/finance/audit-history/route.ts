
import { NextResponse, connection } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasFinancePermission } from "@/lib/finance-permissions";

export async function GET(request: Request) {
  await connection();

  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Unauthorised. Please log in." },
        { status: 401 }
      );
    }

    if (
      !hasFinancePermission(
        session.user.role,
        "VIEW_AUDIT_HISTORY"
      )
    ) {
      return NextResponse.json(
        { error: "You do not have permission to view Finance audit history." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);

    const entityId = searchParams.get("entityId")?.trim();
    const action = searchParams.get("action")?.trim();

    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(
      100,
      Math.max(1, Number(searchParams.get("limit") || 25))
    );

    if (!Number.isInteger(page) || !Number.isInteger(limit)) {
      return NextResponse.json(
        { error: "Invalid pagination parameters." },
        { status: 400 }
      );
    }

    const allowedActions = [
      "DEPRECIATION_SAVED",
      "DEPRECIATION_SETTINGS_UPDATED",
    ];

    if (action && !allowedActions.includes(action)) {
      return NextResponse.json(
        { error: "Invalid audit action filter." },
        { status: 400 }
      );
    }

    const where = {
      entity: "Asset",
      action: {
        in: allowedActions,
        ...(action ? { equals: action } : {}),
      },
      ...(entityId ? { entityId } : {}),
    };

    const [totalRecords, logs] = await Promise.all([
      prisma.auditLog.count({ where }),

      prisma.auditLog.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: {
          createdAt: "desc",
        },
        select: {
          id: true,
          action: true,
          entity: true,
          entityId: true,
          description: true,
          metadata: true,
          createdAt: true,
          performedByUser: {
            select: {
              id: true,
              fullName: true,
              username: true,
              role: true,
            },
          },
          performedBy: {
            select: {
              id: true,
              fullName: true,
              employeeNo: true,
            },
          },
        },
      }),
    ]);

    // Retrieve asset details for the audit records on this page.
    const assetIds = [
      ...new Set(
        logs
          .map((log) => log.entityId)
          .filter((id): id is string => Boolean(id))
      ),
    ];

    const assets = assetIds.length
      ? await prisma.asset.findMany({
          where: {
            id: { in: assetIds },
          },
          select: {
            id: true,
            assetCode: true,
            name: true,
          },
        })
      : [];

    const assetMap = new Map(
      assets.map((asset) => [asset.id, asset])
    );

    const records = logs.map((log) => ({
      ...log,
      asset: log.entityId
        ? assetMap.get(log.entityId) || null
        : null,
    }));

    return NextResponse.json({
      success: true,
      pagination: {
        page,
        limit,
        totalRecords,
        totalPages: Math.ceil(totalRecords / limit),
      },
      filters: {
        entityId: entityId || null,
        action: action || null,
      },
      records,
    });
  } catch (error) {
    console.error("FINANCE_AUDIT_HISTORY_ERROR:", error);

    return NextResponse.json(
      { error: "Failed to retrieve Finance audit history." },
      { status: 500 }
    );
  }
}
