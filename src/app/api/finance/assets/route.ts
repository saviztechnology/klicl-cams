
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

    // 2. Check Finance permissions
    const role = session.user.role;

    if (!hasFinancePermission(role, "VIEW_FINANCIAL_ASSETS")) {
      return NextResponse.json(
        {
          error:
            "You do not have permission to view financial asset records.",
        },
        { status: 403 }
      );
    }

    // 3. Fetch assets and depreciation history
    const assets = await prisma.asset.findMany({
      orderBy: {
        assetCode: "asc",
      },
      select: {
        id: true,
        assetCode: true,
        name: true,
        description: true,
        manufacturer: true,
        model: true,
        serialNumber: true,

        purchaseDate: true,
        purchasePrice: true,
        currency: true,

        availableForUseDate: true,
        usefulLifeMonths: true,
        residualValue: true,
        depreciationMethod: true,
        disposedAt: true,

        status: true,
        condition: true,

        category: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },

        department: {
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
            code: true,
          },
        },

        depreciationRecords: {
          orderBy: {
            period: "desc",
          },
          select: {
            period: true,
            depreciationAmount: true,
            accumulatedDepreciation: true,
            bookValue: true,
            currency: true,
          },
        },
      },
    });

    // 4. Prepare financial asset information
    const financialAssets = assets.map((asset) => {
      const purchasePrice =
        asset.purchasePrice === null
          ? null
          : Number(asset.purchasePrice);

      const residualValue =
        asset.residualValue === null
          ? null
          : Number(asset.residualValue);

      const latestRecord = asset.depreciationRecords[0] ?? null;

      const accumulatedDepreciation = latestRecord
        ? Number(latestRecord.accumulatedDepreciation)
        : 0;

      const bookValue = latestRecord
        ? Number(latestRecord.bookValue)
        : purchasePrice;

      const monthlyDepreciation =
        latestRecord?.depreciationAmount !== undefined &&
        latestRecord?.depreciationAmount !== null
          ? Number(latestRecord.depreciationAmount)
          : null;

      const depreciableAmount =
        purchasePrice !== null && residualValue !== null
          ? Math.max(0, purchasePrice - residualValue)
          : null;

      let depreciationStatus:
        | "DISPOSED"
        | "MISSING_SETTINGS"
        | "NOT_STARTED"
        | "IN_PROGRESS"
        | "FULLY_DEPRECIATED" = "NOT_STARTED";

      if (asset.status === "DISPOSED") {
        depreciationStatus = "DISPOSED";
      } else if (
        purchasePrice === null ||
        residualValue === null ||
        asset.availableForUseDate === null ||
        asset.usefulLifeMonths === null ||
        asset.depreciationMethod === null
      ) {
        depreciationStatus = "MISSING_SETTINGS";
      } else if (!latestRecord) {
        depreciationStatus = "NOT_STARTED";
      } else if (
        accumulatedDepreciation >=
        (depreciableAmount ?? 0) - 0.01
      ) {
        depreciationStatus = "FULLY_DEPRECIATED";
      } else {
        depreciationStatus = "IN_PROGRESS";
      }

      return {
        id: asset.id,
        assetCode: asset.assetCode,
        name: asset.name,
        description: asset.description,

        manufacturer: asset.manufacturer,
        model: asset.model,
        serialNumber: asset.serialNumber,

        purchaseDate: asset.purchaseDate,
        purchasePrice,
        currency: asset.currency,

        accumulatedDepreciation,
        monthlyDepreciation,
        bookValue,
        depreciationStatus,
        depreciableAmount,
        latestDepreciationPeriod: latestRecord?.period ?? null,

        availableForUseDate: asset.availableForUseDate,
        usefulLifeMonths: asset.usefulLifeMonths,
        residualValue,
        depreciationMethod: asset.depreciationMethod,
        disposedAt: asset.disposedAt,

        status: asset.status,
        condition: asset.condition,

        category: asset.category,
        department: asset.department,
        location: asset.location,

        financial: {
          depreciableAmount,
          accumulatedDepreciation,
          monthlyDepreciation,
          bookValue,
          latestDepreciationPeriod: latestRecord?.period ?? null,
          depreciationCurrency:
            latestRecord?.currency ?? asset.currency,
          depreciationStatus,
        },
      };
    });

    // 5. Asset depreciation status summary
    const summary = {
      totalAssets: financialAssets.length,

      missingSettings: financialAssets.filter(
        (asset) =>
          asset.financial.depreciationStatus === "MISSING_SETTINGS"
      ).length,

      notStarted: financialAssets.filter(
        (asset) =>
          asset.financial.depreciationStatus === "NOT_STARTED"
      ).length,

      inProgress: financialAssets.filter(
        (asset) =>
          asset.financial.depreciationStatus === "IN_PROGRESS"
      ).length,

      fullyDepreciated: financialAssets.filter(
        (asset) =>
          asset.financial.depreciationStatus === "FULLY_DEPRECIATED"
      ).length,

      disposed: financialAssets.filter(
        (asset) =>
          asset.financial.depreciationStatus === "DISPOSED"
      ).length,
    };

    // 6. Financial dashboard calculations
    // Different currencies are kept separate.
    const currencyMap = new Map<
      string,
      {
        accumulatedDepreciation: number;
        netBookValue: number;
      }
    >();

    const yearMap = new Map<string, number>();
    const monthlyMap = new Map<string, number>();

    const categoryMap = new Map<
      string,
      {
        category: string;
        currency: string;
        accumulatedDepreciation: number;
        netBookValue: number;
      }
    >();

    const now = new Date();
    const currentYear = now.getFullYear();

    const twelveMonthsAgo = new Date(
      currentYear,
      now.getMonth() - 11,
      1
    );

    for (const asset of assets) {
      const latestRecord = asset.depreciationRecords[0] ?? null;

      const currency = latestRecord?.currency ?? asset.currency;

      const accumulated = latestRecord
        ? Number(latestRecord.accumulatedDepreciation)
        : 0;

      const bookValue = latestRecord
        ? Number(latestRecord.bookValue)
        : asset.purchasePrice !== null
          ? Number(asset.purchasePrice)
          : 0;

      // Accumulated depreciation and net book value by currency
      const currencyTotals = currencyMap.get(currency) ?? {
        accumulatedDepreciation: 0,
        netBookValue: 0,
      };

      currencyTotals.accumulatedDepreciation += accumulated;
      currencyTotals.netBookValue += bookValue;

      currencyMap.set(currency, currencyTotals);

      // Category totals by currency
      const categoryName = asset.category?.name ?? "Uncategorized";
      const categoryKey = `${categoryName}::${currency}`;

      const categoryTotals = categoryMap.get(categoryKey) ?? {
        category: categoryName,
        currency,
        accumulatedDepreciation: 0,
        netBookValue: 0,
      };

      categoryTotals.accumulatedDepreciation += accumulated;
      categoryTotals.netBookValue += bookValue;

      categoryMap.set(categoryKey, categoryTotals);

      // Historical monthly and yearly depreciation
      for (const record of asset.depreciationRecords) {
        const periodDate = new Date(record.period);

        if (Number.isNaN(periodDate.getTime())) {
          continue;
        }

        const amount = Number(record.depreciationAmount);
        const recordCurrency = record.currency ?? asset.currency;

        // Current calendar year
        if (periodDate.getFullYear() === currentYear) {
          yearMap.set(
            recordCurrency,
            (yearMap.get(recordCurrency) ?? 0) + amount
          );
        }

        // Last 12 months
        if (periodDate >= twelveMonthsAgo && periodDate <= now) {
          const period =
            `${periodDate.getFullYear()}-` +
            `${String(periodDate.getMonth() + 1).padStart(2, "0")}`;

          const monthlyKey = `${period}::${recordCurrency}`;

          monthlyMap.set(
            monthlyKey,
            (monthlyMap.get(monthlyKey) ?? 0) + amount
          );
        }
      }
    }

    // 7. Format dashboard response
    const dashboard = {
      accumulatedDepreciation: Array.from(
        currencyMap.entries()
      ).map(([currency, values]) => ({
        currency,
        amount: values.accumulatedDepreciation,
      })),

      netBookValue: Array.from(
        currencyMap.entries()
      ).map(([currency, values]) => ({
        currency,
        amount: values.netBookValue,
      })),

      currentYearDepreciation: Array.from(
        yearMap.entries()
      ).map(([currency, amount]) => ({
        currency,
        amount,
      })),

      monthlyTrend: Array.from(
        monthlyMap.entries()
      )
        .map(([key, amount]) => {
          const [period, currency] = key.split("::");

          return {
            period,
            currency,
            amount,
          };
        })
        .sort((a, b) => a.period.localeCompare(b.period)),

      categoryTotals: Array.from(categoryMap.values()),
    };

    // 8. Return complete financial data
    return NextResponse.json({
      success: true,
      summary,
      dashboard,
      assets: financialAssets,
    });
  } catch (error) {
    console.error("Finance assets API error:", error);

    return NextResponse.json(
      {
        error:
          "An error occurred while retrieving financial asset records.",
      },
      { status: 500 }
    );
  }
}
