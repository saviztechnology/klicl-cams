
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasFinancePermission } from "@/lib/finance-permissions";
import { calculateStraightLineDepreciation } from "@/lib/depreciation";

type RequestBody = {
  mode?: string;
  assetIds?: string[];
  notes?: string;
};

type ResultStatus =
  | "READY"
  | "SAVED"
  | "ALREADY_UP_TO_DATE"
  | "FAILED";

type DepreciationRecord = {
  period: Date;
  depreciationAmount: number;
  accumulatedDepreciation: number;
  bookValue: number;
};

type AssetResult = {
  assetId: string;
  assetCode: string;
  name: string;
  currency: string;
  success: boolean;
  status: ResultStatus;
  message: string;
  records?: DepreciationRecord[];
  totalDepreciation?: number;
  finalBookValue?: number;
};

type Candidate = {
  assetId: string;
  currency: string;
  calculatedRecords: DepreciationRecord[];
};

function money(value: unknown): number {
  return Number(value ?? 0);
}

function periodKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function sameMoney(a: unknown, b: number): boolean {
  return Number(money(a).toFixed(2)) === Number(b.toFixed(2));
}

function getBatchStatus(successful: number, failed: number) {
  if (successful === 0) return "FAILED";
  if (failed === 0) return "COMPLETED";
  return "PARTIALLY_COMPLETED";
}

function currencyTotals(results: AssetResult[]) {
  return Object.entries(
    results.reduce<Record<string, number>>((totals, item) => {
      if (item.status !== "SAVED") return totals;

      totals[item.currency] =
        (totals[item.currency] ?? 0) +
        (item.totalDepreciation ?? 0);

      return totals;
    }, {})
  ).map(([currency, totalDepreciation]) => ({
    currency,
    totalDepreciation: Number(totalDepreciation.toFixed(2)),
  }));
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id || !session.user.role) {
      return NextResponse.json(
        { success: false, message: "Unauthorized." },
        { status: 401 }
      );
    }

    let body: RequestBody;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const mode = body.mode?.toUpperCase();

    const assetIds = [
      ...new Set(
        Array.isArray(body.assetIds)
          ? body.assetIds
              .filter(
                (id): id is string =>
                  typeof id === "string" && id.trim() !== ""
              )
              .map((id) => id.trim())
          : []
      ),
    ];

    if (mode !== "PREVIEW" && mode !== "SAVE") {
      return NextResponse.json(
        { success: false, message: "Invalid mode." },
        { status: 400 }
      );
    }

    if (assetIds.length === 0) {
      return NextResponse.json(
        { success: false, message: "Select at least one asset." },
        { status: 400 }
      );
    }

    if (assetIds.length > 500) {
      return NextResponse.json(
        { success: false, message: "Maximum 500 assets per batch." },
        { status: 400 }
      );
    }

    if (
      typeof body.notes === "string" &&
      body.notes.length > 1000
    ) {
      return NextResponse.json(
        { success: false, message: "Batch notes cannot exceed 1000 characters." },
        { status: 400 }
      );
    }

    const permission =
      mode === "PREVIEW"
        ? "VIEW_FINANCIAL_ASSETS"
        : "RUN_BULK_DEPRECIATION";

    if (!hasFinancePermission(session.user.role, permission)) {
      return NextResponse.json(
        { success: false, message: "You do not have permission." },
        { status: 403 }
      );
    }

    const calculationDate = new Date();

    const assets = await prisma.asset.findMany({
      where: { id: { in: assetIds } },
      include: {
        depreciationRecords: {
          orderBy: { period: "asc" },
        },
      },
    });

    const assetMap = new Map(
      assets.map((asset) => [asset.id, asset])
    );

    const results: AssetResult[] = [];
    const candidates = new Map<string, Candidate>();

    for (const assetId of assetIds) {
      const asset = assetMap.get(assetId);

      if (!asset) {
        results.push({
          assetId,
          assetCode: assetId,
          name: "Unknown asset",
          currency: "TZS",
          success: false,
          status: "FAILED",
          message: "Asset not found.",
        });
        continue;
      }

      const currency = asset.currency || "TZS";

      const fail = (message: string) => {
        results.push({
          assetId,
          assetCode: asset.assetCode,
          name: asset.name,
          currency,
          success: false,
          status: "FAILED",
          message,
        });
      };

      if (asset.status === "DISPOSED" && !asset.disposedAt) {
        fail("Disposed asset has no disposal date.");
        continue;
      }

      if (
        asset.purchasePrice === null ||
        asset.availableForUseDate === null ||
        asset.usefulLifeMonths === null ||
        asset.residualValue === null ||
        asset.depreciationMethod === null
      ) {
        fail("Depreciation settings are incomplete.");
        continue;
      }

      if (asset.depreciationMethod !== "STRAIGHT_LINE") {
        fail("Unsupported depreciation method.");
        continue;
      }

      try {
        const purchasePrice = money(asset.purchasePrice);
        const residualValue = money(asset.residualValue);

        if (
          !Number.isFinite(purchasePrice) ||
          !Number.isFinite(residualValue) ||
          purchasePrice <= 0 ||
          residualValue < 0 ||
          residualValue > purchasePrice ||
          !Number.isInteger(asset.usefulLifeMonths) ||
          asset.usefulLifeMonths <= 0
        ) {
          throw new Error("Invalid depreciation settings.");
        }

        const calculation = calculateStraightLineDepreciation({
          method: asset.depreciationMethod,
          purchasePrice,
          residualValue,
          usefulLifeMonths: asset.usefulLifeMonths,
          availableForUseDate: asset.availableForUseDate,
          calculationDate,
          disposedAt: asset.disposedAt,
        });

        const calculatedRecords: DepreciationRecord[] =
          calculation.records.map((record) => ({
            period: new Date(record.period),
            depreciationAmount: money(record.depreciationAmount),
            accumulatedDepreciation: money(
              record.accumulatedDepreciation
            ),
            bookValue: money(record.bookValue),
          }));

        const calculatedByPeriod = new Map(
          calculatedRecords.map((record) => [
            periodKey(record.period),
            record,
          ])
        );

        // Validate every existing record against the current calculation.
        for (const existing of asset.depreciationRecords) {
          const key = periodKey(new Date(existing.period));
          const expected = calculatedByPeriod.get(key);

          if (
            !expected ||
            !sameMoney(
              existing.depreciationAmount,
              expected.depreciationAmount
            ) ||
            !sameMoney(
              existing.accumulatedDepreciation,
              expected.accumulatedDepreciation
            ) ||
            !sameMoney(existing.bookValue, expected.bookValue)
          ) {
            throw new Error(
              `Existing depreciation history does not match current settings (${key}).`
            );
          }
        }

        const existingPeriods = new Set(
          asset.depreciationRecords.map((record) =>
            periodKey(new Date(record.period))
          )
        );

        const newRecords = calculatedRecords.filter(
          (record) => !existingPeriods.has(periodKey(record.period))
        );

        if (newRecords.length === 0) {
          results.push({
            assetId,
            assetCode: asset.assetCode,
            name: asset.name,
            currency,
            success: true,
            status: "ALREADY_UP_TO_DATE",
            message: "No new depreciation periods are available.",
            records: [],
            totalDepreciation: 0,
          });
          continue;
        }

        candidates.set(assetId, {
          assetId,
          currency,
          calculatedRecords,
        });

        results.push({
          assetId,
          assetCode: asset.assetCode,
          name: asset.name,
          currency,
          success: true,
          status: "READY",
          message: "Ready for depreciation.",
          records: newRecords,
          totalDepreciation: Number(
            newRecords
              .reduce(
                (sum, record) => sum + record.depreciationAmount,
                0
              )
              .toFixed(2)
          ),
          finalBookValue: newRecords[newRecords.length - 1].bookValue,
        });
      } catch (error) {
        fail(
          error instanceof Error
            ? error.message
            : "Depreciation calculation failed."
        );
      }
    }

    const readyCount = results.filter(
      (item) => item.status === "READY"
    ).length;

    const failedCount = results.filter(
      (item) => item.status === "FAILED"
    ).length;

    const alreadyUpToDateCount = results.filter(
      (item) => item.status === "ALREADY_UP_TO_DATE"
    ).length;

    const previewCurrencyTotals = Object.entries(
      results.reduce<Record<string, number>>((totals, item) => {
        if (item.status !== "READY") return totals;

        totals[item.currency] =
          (totals[item.currency] ?? 0) +
          (item.totalDepreciation ?? 0);

        return totals;
      }, {})
    ).map(([currency, totalDepreciation]) => ({
      currency,
      totalDepreciation: Number(totalDepreciation.toFixed(2)),
    }));

    if (mode === "PREVIEW") {
      return NextResponse.json({
        success: true,
        mode,
        summary: {
          selectedAssets: assetIds.length,
          successfulAssets: readyCount,
          failedAssets: failedCount,
          alreadyUpToDateAssets: alreadyUpToDateCount,
          currencyTotals: previewCurrencyTotals,
        },
        results,
      });
    }

    if (readyCount === 0) {
      return NextResponse.json({
        success: true,
        mode: "SAVE",
        message: "There are no new depreciation records to save.",
        summary: {
          selectedAssets: assetIds.length,
          successfulAssets: alreadyUpToDateCount,
          failedAssets: failedCount,
          alreadyUpToDateAssets: alreadyUpToDateCount,
        },
        currencyTotals: [],
        results,
      });
    }

    const batchNumber = `BULK-${Date.now()}-${randomUUID()
      .slice(0, 8)
      .toUpperCase()}`;

    const transactionResult = await prisma.$transaction(
      async (tx) => {
        const batch = await tx.depreciationBatch.create({
          data: {
            batchNumber,
            source: "MANUAL_BULK",
            status: "COMPLETED",
            totalAssets: assetIds.length,
            successfulAssets: 0,
            failedAssets: failedCount,
            notes: body.notes?.trim() || null,
            createdById: session.user.id,
          },
        });

        for (const item of results) {
          if (item.status !== "READY") continue;

          const candidate = candidates.get(item.assetId);

          if (!candidate) continue;

          const newRecords = item.records ?? [];

          await tx.assetDepreciationRecord.createMany({
            data: newRecords.map((record) => ({
              assetId: item.assetId,
              period: record.period,
              depreciationAmount: record.depreciationAmount,
              accumulatedDepreciation:
                record.accumulatedDepreciation,
              bookValue: record.bookValue,
              currency: item.currency,
              batchId: batch.id,
            })),
            skipDuplicates: true,
          });

          // Read records actually inserted by this batch.
          const insertedRecords =
            await tx.assetDepreciationRecord.findMany({
              where: {
                assetId: item.assetId,
                batchId: batch.id,
              },
              orderBy: { period: "asc" },
            });

          // Recheck the complete history after insertion.
          const allRecords =
            await tx.assetDepreciationRecord.findMany({
              where: { assetId: item.assetId },
              orderBy: { period: "asc" },
            });

          const calculatedByPeriod = new Map(
            candidate.calculatedRecords.map((record) => [
              periodKey(record.period),
              record,
            ])
          );

          for (const existing of allRecords) {
            const key = periodKey(new Date(existing.period));
            const expected = calculatedByPeriod.get(key);

            if (
              !expected ||
              !sameMoney(
                existing.depreciationAmount,
                expected.depreciationAmount
              ) ||
              !sameMoney(
                existing.accumulatedDepreciation,
                expected.accumulatedDepreciation
              ) ||
              !sameMoney(existing.bookValue, expected.bookValue)
            ) {
              throw new Error(
                `DEPRECIATION_HISTORY_MISMATCH:${item.assetCode}:${key}`
              );
            }
          }

          if (insertedRecords.length === 0) {
            item.status = "ALREADY_UP_TO_DATE";
            item.success = true;
            item.message =
              "Another process has already saved these depreciation periods.";
            item.records = [];
            item.totalDepreciation = 0;
            continue;
          }

          const formattedInserted = insertedRecords.map((record) => ({
            period: new Date(record.period),
            depreciationAmount: money(record.depreciationAmount),
            accumulatedDepreciation: money(
              record.accumulatedDepreciation
            ),
            bookValue: money(record.bookValue),
          }));

          item.status = "SAVED";
          item.success = true;
          item.message = "Depreciation records saved successfully.";
          item.records = formattedInserted;
          item.totalDepreciation = Number(
            formattedInserted
              .reduce(
                (sum, record) => sum + record.depreciationAmount,
                0
              )
              .toFixed(2)
          );
          item.finalBookValue =
            formattedInserted[formattedInserted.length - 1].bookValue;

          await tx.auditLog.create({
            data: {
              action: "DEPRECIATION_SAVED",
              entity: "Asset",
              entityId: item.assetId,
              description: `Bulk depreciation saved for ${item.assetCode}. Batch: ${batchNumber}`,
              performedByUserId: session.user.id,
              metadata: {
                batchId: batch.id,
                batchNumber,
                source: "MANUAL_BULK",
                periodsSaved: formattedInserted.length,
                totalDepreciation: item.totalDepreciation,
                currency: item.currency,
              },
            },
          });
        }

        const savedCount = results.filter(
          (item) => item.status === "SAVED"
        ).length;

        const upToDateCount = results.filter(
          (item) => item.status === "ALREADY_UP_TO_DATE"
        ).length;

        const finalSuccessfulCount = savedCount + upToDateCount;

        const updatedBatch = await tx.depreciationBatch.update({
          where: { id: batch.id },
          data: {
            successfulAssets: finalSuccessfulCount,
            failedAssets: failedCount,
            status: getBatchStatus(
              finalSuccessfulCount,
              failedCount
            ),
          },
        });

        return {
          batch: updatedBatch,
          savedCount,
          upToDateCount,
        };
      },
      {
        maxWait: 10000,
        timeout: 60000,
      }
    );

    return NextResponse.json({
      success: true,
      mode: "SAVE",
      message: "Bulk depreciation processing completed.",
      batch: {
        id: transactionResult.batch.id,
        batchNumber: transactionResult.batch.batchNumber,
        status: transactionResult.batch.status,
        totalAssets: transactionResult.batch.totalAssets,
        successfulAssets:
          transactionResult.batch.successfulAssets,
        failedAssets: transactionResult.batch.failedAssets,
      },
      summary: {
        selectedAssets: assetIds.length,
        successfulAssets:
          transactionResult.batch.successfulAssets,
        failedAssets: transactionResult.batch.failedAssets,
        alreadyUpToDateAssets: transactionResult.upToDateCount,
        savedAssets: transactionResult.savedCount,
      },
      currencyTotals: currencyTotals(results),
      results,
    });
  } catch (error) {
    console.error("Bulk depreciation error:", error);

    if (
      error instanceof Error &&
      error.message.startsWith("DEPRECIATION_HISTORY_MISMATCH:")
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Existing depreciation history does not match current settings. No new records were saved.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Bulk depreciation failed.",
      },
      { status: 500 }
    );
  }
}
