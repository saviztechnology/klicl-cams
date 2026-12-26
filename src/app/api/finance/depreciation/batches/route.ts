
import { NextResponse, connection } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasFinancePermission } from "@/lib/finance-permissions";

export async function GET() {
  await connection();

  try {
    // 1. Authenticate user
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Unauthorised. Please log in." },
        { status: 401 }
      );
    }

    // 2. Check permission
    if (
      !hasFinancePermission(
        session.user.role,
        "VIEW_DEPRECIATION_HISTORY"
      )
    ) {
      return NextResponse.json(
        {
          error:
            "You do not have permission to view depreciation batches.",
        },
        { status: 403 }
      );
    }

    // 3. Retrieve depreciation batches
    const batches = await prisma.depreciationBatch.findMany({
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
            username: true,
            role: true,
          },
        },
        records: {
          select: {
            id: true,
            assetId: true,
            period: true,
            depreciationAmount: true,
            accumulatedDepreciation: true,
            bookValue: true,
            currency: true,
            asset: {
              select: {
                id: true,
                assetCode: true,
                name: true,
              },
            },
          },
          orderBy: {
            period: "desc",
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    // 4. Format response
    const formattedBatches = batches.map((batch) => ({
      id: batch.id,
      batchNumber: batch.batchNumber,
      source: batch.source,
      status: batch.status,
      totalAssets: batch.totalAssets,
      successfulAssets: batch.successfulAssets,
      failedAssets: batch.failedAssets,
      notes: batch.notes,
      createdAt: batch.createdAt,

      createdBy: batch.createdBy
        ? {
            id: batch.createdBy.id,
            fullName: batch.createdBy.fullName,
            username: batch.createdBy.username,
            role: batch.createdBy.role,
          }
        : null,

      records: batch.records.map((record) => ({
        id: record.id,
        assetId: record.assetId,
        period: record.period,
        depreciationAmount: Number(record.depreciationAmount),
        accumulatedDepreciation: Number(
          record.accumulatedDepreciation
        ),
        bookValue: Number(record.bookValue),
        currency: record.currency,
        asset: record.asset,
      })),
    }));

    return NextResponse.json({
      success: true,
      totalBatches: formattedBatches.length,
      batches: formattedBatches,
    });
  } catch (error) {
    console.error("Depreciation batches API error:", error);

    return NextResponse.json(
      {
        error:
          "An error occurred while retrieving depreciation batches.",
      },
      { status: 500 }
    );
  }
}
