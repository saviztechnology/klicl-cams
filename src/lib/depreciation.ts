
import { DepreciationMethod } from "@/generated/prisma/client";

export type DepreciationInput = {
  purchasePrice: number;
  residualValue: number;
  usefulLifeMonths: number;
  availableForUseDate: Date;
  calculationDate?: Date;
  disposedAt?: Date | null;
  method: DepreciationMethod;
};

export type MonthlyDepreciation = {
  period: Date;
  depreciationAmount: number;
  accumulatedDepreciation: number;
  bookValue: number;
};

export type DepreciationResult = {
  depreciableAmount: number;
  monthlyDepreciation: number;
  totalDepreciation: number;
  bookValue: number;
  records: MonthlyDepreciation[];
};

const roundMoney = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

function firstDayOfMonth(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)
  );
}

function addMonths(date: Date, months: number): Date {
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth() + months,
      1
    )
  );
}

function getMonthDifference(start: Date, end: Date): number {
  return (
    (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    end.getUTCMonth() -
    start.getUTCMonth()
  );
}

export function calculateStraightLineDepreciation(
  input: DepreciationInput
): DepreciationResult {
  const {
    purchasePrice,
    residualValue,
    usefulLifeMonths,
    availableForUseDate,
    calculationDate = new Date(),
    disposedAt = null,
    method,
  } = input;

  if (!Number.isFinite(purchasePrice) || purchasePrice <= 0) {
    throw new Error("Purchase price must be greater than zero.");
  }

  if (!Number.isFinite(residualValue) || residualValue < 0) {
    throw new Error("Residual value cannot be negative.");
  }

  if (residualValue > purchasePrice) {
    throw new Error("Residual value cannot exceed purchase price.");
  }

  if (!Number.isInteger(usefulLifeMonths) || usefulLifeMonths <= 0) {
    throw new Error("Useful life must be a positive number of months.");
  }

  if (Number.isNaN(availableForUseDate.getTime())) {
    throw new Error("Available for use date is invalid.");
  }

  if (Number.isNaN(calculationDate.getTime())) {
    throw new Error("Calculation date is invalid.");
  }

  if (disposedAt && Number.isNaN(disposedAt.getTime())) {
    throw new Error("Disposal date is invalid.");
  }

  if (method !== DepreciationMethod.STRAIGHT_LINE) {
    throw new Error("Unsupported depreciation method.");
  }

  const startMonth = firstDayOfMonth(availableForUseDate);
  const currentMonth = firstDayOfMonth(calculationDate);

  if (startMonth > currentMonth) {
    throw new Error("Available for use date cannot be in the future.");
  }

  if (disposedAt && disposedAt < availableForUseDate) {
    throw new Error("Disposal date cannot be before available for use date.");
  }

  // Full-month convention:
  // The month containing the available-for-use date
  // is treated as a complete depreciation month.
  let endMonth = currentMonth;

  if (disposedAt) {
    const disposalMonth = firstDayOfMonth(disposedAt);
    if (disposalMonth < endMonth) {
      endMonth = disposalMonth;
    }
  }

  const depreciableAmount = roundMoney(
    purchasePrice - residualValue
  );

  const monthlyDepreciation = roundMoney(
    depreciableAmount / usefulLifeMonths
  );

  const elapsedMonths = Math.max(
    0,
    getMonthDifference(startMonth, endMonth) + 1
  );

  const monthsToDepreciate = Math.min(
    elapsedMonths,
    usefulLifeMonths
  );

  const records: MonthlyDepreciation[] = [];
  let accumulatedDepreciation = 0;

  for (let index = 0; index < monthsToDepreciate; index++) {
    const period = addMonths(startMonth, index);

    const remainingAmount = roundMoney(
      depreciableAmount - accumulatedDepreciation
    );

    // Use remaining depreciable amount in the final month
    // to prevent rounding from exceeding the depreciable amount.
    const depreciationAmount =
      index === usefulLifeMonths - 1
        ? remainingAmount
        : Math.min(monthlyDepreciation, remainingAmount);

    accumulatedDepreciation = roundMoney(
      accumulatedDepreciation + depreciationAmount
    );

    const bookValue = Math.max(
      residualValue,
      roundMoney(purchasePrice - accumulatedDepreciation)
    );

    records.push({
      period,
      depreciationAmount,
      accumulatedDepreciation,
      bookValue,
    });
  }

  const totalDepreciation = accumulatedDepreciation;

  const bookValue = Math.max(
    residualValue,
    roundMoney(purchasePrice - totalDepreciation)
  );

  return {
    depreciableAmount,
    monthlyDepreciation,
    totalDepreciation,
    bookValue,
    records,
  };
}
