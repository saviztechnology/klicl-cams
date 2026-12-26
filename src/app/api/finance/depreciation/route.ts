
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { calculateStraightLineDepreciation } from "@/lib/depreciation";
import { hasFinancePermission } from "@/lib/finance-permissions";


type RequestBody = {
  mode?: string;
  assetId?: string;
};

export async function POST(request: Request) {
  try {
    // 1. Authenticate user
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Unauthorised. Please log in." },
        { status: 401 }
      );
    }



    // 3. Validate request body
    let body: RequestBody;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const mode = body.mode?.toUpperCase();
    const assetId = body.assetId?.trim();

    if (mode !== "PREVIEW" && mode !== "SAVE") {
      return NextResponse.json(
        { error: "Mode must be PREVIEW or SAVE." },
        { status: 400 }
      );
    }

    if (!assetId) {
      return NextResponse.json(
        { error: "Asset ID is required." },
        { status: 400 }
      );
    }

    // 3. Check permission for the requested operation
const role = session.user.role;

const requiredPermission =
  mode === "PREVIEW"
    ? "VIEW_FINANCIAL_ASSETS"
    : "RUN_MONTHLY_DEPRECIATION";

if (!hasFinancePermission(role, requiredPermission)) {
  return NextResponse.json(
    {
      error:
        mode === "PREVIEW"
          ? "You do not have permission to preview depreciation."
          : "You do not have permission to save depreciation records.",
    },
    { status: 403 }
  );
}

    // 4. Read asset financial settings from database
    const asset = await prisma.asset.findUnique({
      where: { id: assetId },
      select: {
        id: true,
        assetCode: true,
        name: true,
        purchasePrice: true,
        currency: true,
        availableForUseDate: true,
        usefulLifeMonths: true,
        residualValue: true,
        depreciationMethod: true,
        disposedAt: true,
        status: true,
      },
    });

    if (!asset) {
      return NextResponse.json(
        { error: "Asset not found." },
        { status: 404 }
      );
    }

    // 5. Validate depreciation configuration
    if (
      asset.purchasePrice === null ||
      asset.availableForUseDate === null ||
      asset.usefulLifeMonths === null ||
      asset.residualValue === null ||
      asset.depreciationMethod === null
    ) {
      return NextResponse.json(
        {
          error:
            "This asset is missing depreciation settings. Configure purchase price, available-for-use date, useful life, residual value and depreciation method first.",
        },
        { status: 422 }
      );
    }

    if (asset.status === "DISPOSED" && !asset.disposedAt) {
      return NextResponse.json(
        {
          error:
            "This disposed asset has no disposal date. Update its disposal information before calculating depreciation.",
        },
        { status: 422 }
      );
    }

    // 6. Calculate depreciation on the server
    const result = calculateStraightLineDepreciation({
      purchasePrice: Number(asset.purchasePrice),
      residualValue: Number(asset.residualValue),
      usefulLifeMonths: asset.usefulLifeMonths,
      availableForUseDate: asset.availableForUseDate,
      calculationDate: new Date(),
      disposedAt: asset.disposedAt,
      method: asset.depreciationMethod,
    });

    // 7. Preview only: no database changes
    if (mode === "PREVIEW") {
      return NextResponse.json({
        success: true,
        mode: "PREVIEW",
        asset: {
          id: asset.id,
          assetCode: asset.assetCode,
          name: asset.name,
          currency: asset.currency,
        },
        summary: {
          depreciableAmount: result.depreciableAmount,
          monthlyDepreciation: result.monthlyDepreciation,
          totalDepreciation: result.totalDepreciation,
          bookValue: result.bookValue,
          monthsCalculated: result.records.length,
        },
        records: result.records,
      });
    }

    // 8. Check available depreciation periods
    if (result.records.length === 0) {
      return NextResponse.json(
        { error: "There are no depreciation periods to save." },
        { status: 422 }
      );
    }

    const batchNumber = `DEP-${Date.now()}-${randomUUID()
      .slice(0, 8)
      .toUpperCase()}`;

    // 9. Save only missing records; preserve existing history
    const savedResult = await prisma.$transaction(async (tx) => {
      const existingRecords = await tx.assetDepreciationRecord.findMany({
        where: {
          assetId: asset.id,
          period: {
            in: result.records.map((record) => record.period),
          },
        },
        select: {
          period: true,
          depreciationAmount: true,
          accumulatedDepreciation: true,
          bookValue: true,
        },
      });

      const money = (value: number | { toString(): string }) =>
        Number(value).toFixed(2);

      const existingByPeriod = new Map(
        existingRecords.map((record) => [
          record.period.toISOString().slice(0, 10),
          record,
        ])
      );

      // Check that existing history matches current calculations
      for (const calculated of result.records) {
        const key = calculated.period.toISOString().slice(0, 10);
        const existing = existingByPeriod.get(key);

        if (!existing) continue;

        const matches =
          money(existing.depreciationAmount) ===
            money(calculated.depreciationAmount) &&
          money(existing.accumulatedDepreciation) ===
            money(calculated.accumulatedDepreciation) &&
          money(existing.bookValue) === money(calculated.bookValue);

        if (!matches) {
          throw new Error(`DEPRECIATION_HISTORY_MISMATCH:${key}`);
        }
      }

      // Select months that do not have records yet
      const missingRecords = result.records.filter((record) => {
        const key = record.period.toISOString().slice(0, 10);
        return !existingByPeriod.has(key);
      });

      if (missingRecords.length === 0) {
        return {
          alreadyUpToDate: true,
          monthsSaved: 0,
          batch: null,
        };
      }

      const batch = await tx.depreciationBatch.create({
        data: {
          batchNumber,
          source: "MANUAL_BULK",
          status: "COMPLETED",
          totalAssets: 1,
          successfulAssets: 1,
          failedAssets: 0,
          notes: `Monthly depreciation update for ${asset.assetCode}`,
          createdById: session.user.id,
        },
      });

      await tx.assetDepreciationRecord.createMany({
        data: missingRecords.map((record) => ({
          assetId: asset.id,
          period: record.period,
          depreciationAmount: record.depreciationAmount,
          accumulatedDepreciation: record.accumulatedDepreciation,
          bookValue: record.bookValue,
          currency: asset.currency,
          batchId: batch.id,
        })),
      });

      await tx.auditLog.create({
        data: {
          action: "DEPRECIATION_SAVED",
          entity: "Asset",
          entityId: asset.id,
          description: `Saved ${missingRecords.length} new monthly depreciation records for ${asset.assetCode}.`,
          performedByUserId: session.user.id,
          metadata: {
            batchNumber,
            monthsSaved: missingRecords.length,
            totalDepreciation: result.totalDepreciation,
            bookValue: result.bookValue,
            currency: asset.currency,
          },
        },
      });

      return {
        alreadyUpToDate: false,
        monthsSaved: missingRecords.length,
        batch,
      };
    });

    // 10. Return result
    if (savedResult.alreadyUpToDate) {
      return NextResponse.json({
        success: true,
        mode: "SAVE",
        message: "This asset's depreciation is already up to date.",
        monthsSaved: 0,
        asset: {
          id: asset.id,
          assetCode: asset.assetCode,
          name: asset.name,
          currency: asset.currency,
        },
      });
    }

    return NextResponse.json(
      {
        success: true,
        mode: "SAVE",
        message: "New depreciation records saved successfully.",
        batch: {
          id: savedResult.batch!.id,
          batchNumber: savedResult.batch!.batchNumber,
          status: savedResult.batch!.status,
        },
        asset: {
          id: asset.id,
          assetCode: asset.assetCode,
          name: asset.name,
          currency: asset.currency,
        },
        summary: {
          monthsSaved: savedResult.monthsSaved,
          totalDepreciation: result.totalDepreciation,
          bookValue: result.bookValue,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Depreciation API error:", error);

    if (
      error instanceof Error &&
      error.message.startsWith("DEPRECIATION_HISTORY_MISMATCH:")
    ) {
      return NextResponse.json(
        {
          error:
            "Existing depreciation history does not match current asset settings. No new records were saved. Review the asset's depreciation settings and history.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        error: "An error occurred while processing depreciation.",
      },
      { status: 500 }
    );
  }
}
