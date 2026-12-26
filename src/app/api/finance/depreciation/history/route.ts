
import { NextResponse, connection } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasFinancePermission } from "@/lib/finance-permissions";

function parsePeriod(value: string | null) {
  if (!value) return null;

  if (!/^\d{4}-\d{2}$/.test(value)) {
    return undefined;
  }

  const [year, month] = value.split("-").map(Number);

  if (month < 1 || month > 12) {
    return undefined;
  }

  return { year, month };
}

function periodStart(value: string) {
  const parsed = parsePeriod(value);

  if (!parsed) return null;

  return new Date(
    Date.UTC(parsed.year, parsed.month - 1, 1)
  );
}

function periodEndExclusive(value: string) {
  const parsed = parsePeriod(value);

  if (!parsed) return null;

  return new Date(
    Date.UTC(parsed.year, parsed.month, 1)
  );
}

export async function GET(request: Request) {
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
            "You do not have permission to view depreciation history.",
        },
        { status: 403 }
      );
    }

    // 3. Read filters
    const { searchParams } = new URL(request.url);

    const assetId = searchParams.get("assetId")?.trim();
    const batchId = searchParams.get("batchId")?.trim();
    const currency = searchParams.get("currency")?.trim().toUpperCase();
    const periodFrom = searchParams.get("periodFrom")?.trim() || null;
    const periodTo = searchParams.get("periodTo")?.trim() || null;

    // 4. Validate period filters
    const from = parsePeriod(periodFrom);
    const to = parsePeriod(periodTo);

    if (
      from === undefined ||
      to === undefined ||
      (periodFrom && !periodStart(periodFrom)) ||
      (periodTo && !periodEndExclusive(periodTo))
    ) {
      return NextResponse.json(
        { error: "Invalid period. Use YYYY-MM format." },
        { status: 400 }
      );
    }

    if (
      periodFrom &&
      periodTo &&
      periodFrom > periodTo
    ) {
      return NextResponse.json(
        {
          error:
            "The start period cannot be later than the end period.",
        },
        { status: 400 }
      );
    }

    // 5. Build database filters
    const where = {
      ...(assetId ? { assetId } : {}),
      ...(batchId ? { batchId } : {}),
      ...(currency ? { currency } : {}),
      ...(periodFrom || periodTo
        ? {
            period: {
              ...(periodFrom
                ? { gte: periodStart(periodFrom)! }
                : {}),
              ...(periodTo
                ? { lt: periodEndExclusive(periodTo)! }
                : {}),
            },
          }
        : {}),
    };

    // 6. Retrieve records
    const records =
      await prisma.assetDepreciationRecord.findMany({
        where,
        include: {
          asset: {
            select: {
              id: true,
              assetCode: true,
              name: true,
              currency: true,
              category: {
                select: {
                  name: true,
                },
              },
            },
          },
          batch: {
            select: {
              id: true,
              batchNumber: true,
              source: true,
              status: true,
              createdAt: true,
              createdBy: {
                select: {
                  id: true,
                  fullName: true,
                  username: true,
                },
              },
            },
          },
        },
        orderBy: [
          { period: "desc" },
          { createdAt: "desc" },
        ],
      });

    // 7. Format Decimal values and relations
    const formattedRecords = records.map((record) => ({
      id: record.id,
      assetId: record.assetId,
      period: record.period,
      depreciationAmount: Number(record.depreciationAmount),
      accumulatedDepreciation: Number(
        record.accumulatedDepreciation
      ),
      bookValue: Number(record.bookValue),
      currency: record.currency,
      createdAt: record.createdAt,

      asset: {
        id: record.asset.id,
        assetCode: record.asset.assetCode,
        name: record.asset.name,
        currency: record.asset.currency,
        category: record.asset.category
          ? {
              name: record.asset.category.name,
            }
          : null,
      },

      batch: record.batch
        ? {
            id: record.batch.id,
            batchNumber: record.batch.batchNumber,
            source: record.batch.source,
            status: record.batch.status,
            createdAt: record.batch.createdAt,
            createdBy: record.batch.createdBy,
          }
        : null,
    }));

    // 8. Summary grouped by currency
    const summaryMap = formattedRecords.reduce<
      Record<
        string,
        {
          currency: string;
          recordCount: number;
          totalDepreciation: number;
          totalAccumulatedDepreciation: number;
          totalBookValue: number;
        }
      >
    >((summary, record) => {
      const recordCurrency = record.currency || "TZS";

      if (!summary[recordCurrency]) {
        summary[recordCurrency] = {
          currency: recordCurrency,
          recordCount: 0,
          totalDepreciation: 0,
          totalAccumulatedDepreciation: 0,
          totalBookValue: 0,
        };
      }

      summary[recordCurrency].recordCount += 1;

      summary[recordCurrency].totalDepreciation +=
        record.depreciationAmount;

      summary[recordCurrency].totalAccumulatedDepreciation +=
        record.accumulatedDepreciation;

      summary[recordCurrency].totalBookValue +=
        record.bookValue;

      return summary;
    }, {});

    const summaryByCurrency = Object.values(summaryMap);

    // 9. Batch summary
    const uniqueBatches = new Set(
      formattedRecords
        .map((record) => record.batch?.id)
        .filter(Boolean)
    );

    // 10. Response
    return NextResponse.json({
      success: true,

      totalRecords: formattedRecords.length,
      totalBatches: uniqueBatches.size,

      filters: {
        assetId: assetId || null,
        batchId: batchId || null,
        currency: currency || null,
        periodFrom,
        periodTo,
      },

      summaryByCurrency,
      records: formattedRecords,
    });
  } catch (error) {
    console.error(
      "Depreciation history API error:",
      error
    );

    return NextResponse.json(
      {
        error:
          "An error occurred while retrieving depreciation history.",
      },
      { status: 500 }
    );
  }
}
