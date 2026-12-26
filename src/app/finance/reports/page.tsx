
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  FileSpreadsheet,
  FileText,
  Printer,
  RefreshCw,
  TrendingDown,
  Wallet,
  Building2,
  Package,
  AlertCircle,
  Download,
} from "lucide-react";
import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";

type FinancialAsset = {
  id: string;
  assetCode: string;
  name: string;
  currency: string;
  purchasePrice: number | null;
  category: { id: string; name: string; code: string } | null;
  financial: {
    depreciableAmount: number | null;
    accumulatedDepreciation: number;
    monthlyDepreciation: number | null;
    bookValue: number | null;
    depreciationStatus:
      | "DISPOSED"
      | "MISSING_SETTINGS"
      | "NOT_STARTED"
      | "IN_PROGRESS"
      | "FULLY_DEPRECIATED";
  };
};

type HistoryRecord = {
  id?: string;
  period: string;
  currency: string;
  depreciationAmount?: number;
  depreciation?: number;
  amount?: number;
  accumulatedDepreciation?: number;
  bookValue?: number;
  assetCode?: string;
  assetName?: string;
  asset?: {
    id?: string;
    assetCode?: string;
    name?: string;
    category?: { name?: string } | null;
  } | null;
};

type CurrencySummary = {
  currency: string;
  assets: number;
  purchaseValue: number;
  depreciableAmount: number;
  accumulatedDepreciation: number;
  bookValue: number;
  monthlyDepreciation: number;
  periodDepreciation: number;
};

type CategoryReport = {
  category: string;
  currency: string;
  assets: number;
  purchaseValue: number;
  accumulatedDepreciation: number;
  bookValue: number;
  periodDepreciation: number;
};

const money = (value: number, currency: string) =>
  new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: currency || "TZS",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

const numberFormat = (value: number) =>
  new Intl.NumberFormat("en-TZ", {
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

function getDepreciation(record: HistoryRecord) {
  return Number(
    record.depreciationAmount ?? record.depreciation ?? record.amount ?? 0
  );
}

function getAssetCode(record: HistoryRecord) {
  return record.asset?.assetCode || record.assetCode || "N/A";
}

function getAssetName(record: HistoryRecord) {
  return record.asset?.name || record.assetName || "Unnamed asset";
}

function getCategory(record: HistoryRecord) {
  return record.asset?.category?.name || "Uncategorized";
}

function getRecordAccumulated(record: HistoryRecord) {
  return Number(record.accumulatedDepreciation || 0);
}

function getRecordBookValue(record: HistoryRecord) {
  return Number(record.bookValue || 0);
}

function addWorksheet(
  workbook: ExcelJS.Workbook,
  name: string,
  rows: Record<string, string | number>[]
) {
  const sheet = workbook.addWorksheet(name);

  // Handle empty data
  if (rows.length === 0) {
    sheet.addRow(["No data available"]);
    sheet.getColumn(1).width = 25;

    sheet.getCell("A1").font = {
      italic: true,
      color: { argb: "FF808080" },
    };

    return sheet;
  }

  // Get table headers
  const headers = Object.keys(rows[0]);

  // Add header row
  sheet.addRow(headers);

  // Add data rows
  rows.forEach((row) => {
    sheet.addRow(
      headers.map((header) => row[header] ?? "")
    );
  });

  // Automatically calculate column widths
  headers.forEach((header, index) => {
    const columnNumber = index + 1;

    const values = sheet.getColumn(columnNumber).values;

    const contentWidth = Math.max(
      14,
      header.length + 2,
      ...values
        .filter(
          (value): value is string | number =>
            value !== undefined && value !== null
        )
        .map((value) => String(value).length + 2)
    );

    sheet.getColumn(columnNumber).width = Math.min(
      contentWidth,
      35
    );
  });

  // Style header row
  const headerRow = sheet.getRow(1);

  headerRow.font = {
    bold: true,
    color: { argb: "FFFFFFFF" },
  };

  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF49301F" },
  };

  headerRow.alignment = {
    vertical: "middle",
    wrapText: true,
  };

  headerRow.height = 25;

  // Freeze header row
  sheet.views = [
    {
      state: "frozen",
      ySplit: 1,
    },
  ];

  // Enable filters
  sheet.autoFilter = {
    from: {
      row: 1,
      column: 1,
    },
    to: {
      row: 1,
      column: headers.length,
    },
  };

  return sheet;
}
export default function FinancialReportsPage() {
  const [assets, setAssets] = useState<FinancialAsset[]>([]);
  const [records, setRecords] = useState<HistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedCurrency, setSelectedCurrency] = useState("ALL");
  const [periodFrom, setPeriodFrom] = useState("");
  const [periodTo, setPeriodTo] = useState("");
  const [search, setSearch] = useState("");

  const loadReports = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams();

      if (selectedCurrency !== "ALL") {
        params.set("currency", selectedCurrency);
      }

      if (periodFrom) params.set("periodFrom", periodFrom);
      if (periodTo) params.set("periodTo", periodTo);

      const [assetsResponse, historyResponse] = await Promise.all([
        fetch("/api/finance/assets", { cache: "no-store" }),
        fetch(
          `/api/finance/depreciation/history?${params.toString()}`,
          { cache: "no-store" }
        ),
      ]);

      const [assetsData, historyData] = await Promise.all([
        assetsResponse.json(),
        historyResponse.json(),
      ]);

      if (!assetsResponse.ok) {
        throw new Error(
          assetsData.error || "Failed to load financial assets"
        );
      }

      if (!historyResponse.ok) {
        throw new Error(
          historyData.error || "Failed to load depreciation history"
        );
      }

      setAssets(Array.isArray(assetsData.assets) ? assetsData.assets : []);
      setRecords(
        Array.isArray(historyData.records) ? historyData.records : []
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load financial reports"
      );
    } finally {
      setLoading(false);
    }
  }, [selectedCurrency, periodFrom, periodTo]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const currencies = useMemo(() => {
    const values = new Set<string>();

    assets.forEach((asset) => values.add(asset.currency || "TZS"));
    records.forEach((record) => values.add(record.currency || "TZS"));

    return Array.from(values).sort();
  }, [assets, records]);

  const filteredAssets = useMemo(() => {
    return assets.filter((asset) => {
      const currencyMatch =
        selectedCurrency === "ALL" ||
        (asset.currency || "TZS") === selectedCurrency;

      const searchMatch =
        !search ||
        asset.assetCode.toLowerCase().includes(search.toLowerCase()) ||
        asset.name.toLowerCase().includes(search.toLowerCase()) ||
        (asset.category?.name || "")
          .toLowerCase()
          .includes(search.toLowerCase());

      return currencyMatch && searchMatch;
    });
  }, [assets, selectedCurrency, search]);

  const filteredRecords = useMemo(() => {
    return records.filter((record) => {
      const currencyMatch =
        selectedCurrency === "ALL" ||
        (record.currency || "TZS") === selectedCurrency;

      const searchMatch =
        !search ||
        getAssetCode(record).toLowerCase().includes(search.toLowerCase()) ||
        getAssetName(record).toLowerCase().includes(search.toLowerCase()) ||
        getCategory(record).toLowerCase().includes(search.toLowerCase());

      return currencyMatch && searchMatch;
    });
  }, [records, selectedCurrency, search]);

  const currencySummaries = useMemo(() => {
    const grouped = new Map<string, CurrencySummary>();

    for (const asset of filteredAssets) {
      const currency = asset.currency || "TZS";

      if (!grouped.has(currency)) {
        grouped.set(currency, {
          currency,
          assets: 0,
          purchaseValue: 0,
          depreciableAmount: 0,
          accumulatedDepreciation: 0,
          bookValue: 0,
          monthlyDepreciation: 0,
          periodDepreciation: 0,
        });
      }

      const item = grouped.get(currency)!;

      item.assets += 1;
      item.purchaseValue += Number(asset.purchasePrice || 0);
      item.depreciableAmount += Number(
        asset.financial?.depreciableAmount || 0
      );
      item.accumulatedDepreciation += Number(
        asset.financial?.accumulatedDepreciation || 0
      );
      item.bookValue += Number(asset.financial?.bookValue || 0);
      item.monthlyDepreciation += Number(
        asset.financial?.monthlyDepreciation || 0
      );
    }

    for (const record of filteredRecords) {
      const currency = record.currency || "TZS";

      if (!grouped.has(currency)) {
        grouped.set(currency, {
          currency,
          assets: 0,
          purchaseValue: 0,
          depreciableAmount: 0,
          accumulatedDepreciation: 0,
          bookValue: 0,
          monthlyDepreciation: 0,
          periodDepreciation: 0,
        });
      }

      grouped.get(currency)!.periodDepreciation +=
        getDepreciation(record);
    }

    return Array.from(grouped.values()).sort((a, b) =>
      a.currency.localeCompare(b.currency)
    );
  }, [filteredAssets, filteredRecords]);

  const accumulatedByAsset = useMemo(() => {
    const latest = new Map<string, HistoryRecord>();

    for (const record of filteredRecords) {
      const key = record.asset?.id || getAssetCode(record);
      const existing = latest.get(key);

      if (
        !existing ||
        new Date(record.period).getTime() >
          new Date(existing.period).getTime()
      ) {
        latest.set(key, record);
      }
    }

    return Array.from(latest.values());
  }, [filteredRecords]);

  const accumulatedByCurrency = useMemo(() => {
    const grouped = new Map<string, number>();

    for (const record of accumulatedByAsset) {
      const currency = record.currency || "TZS";

      grouped.set(
        currency,
        (grouped.get(currency) || 0) + getRecordAccumulated(record)
      );
    }

    return Array.from(grouped.entries()).map(([currency, amount]) => ({
      currency,
      amount,
    }));
  }, [accumulatedByAsset]);

  const categoryReports = useMemo(() => {
    const grouped = new Map<string, CategoryReport>();

    for (const asset of filteredAssets) {
      const category = asset.category?.name || "Uncategorized";
      const currency = asset.currency || "TZS";
      const key = `${category}__${currency}`;

      if (!grouped.has(key)) {
        grouped.set(key, {
          category,
          currency,
          assets: 0,
          purchaseValue: 0,
          accumulatedDepreciation: 0,
          bookValue: 0,
          periodDepreciation: 0,
        });
      }

      const item = grouped.get(key)!;
      item.assets += 1;
      item.purchaseValue += Number(asset.purchasePrice || 0);
      item.accumulatedDepreciation += Number(
        asset.financial?.accumulatedDepreciation || 0
      );
      item.bookValue += Number(asset.financial?.bookValue || 0);
    }

    for (const record of filteredRecords) {
      const category = getCategory(record);
      const currency = record.currency || "TZS";
      const key = `${category}__${currency}`;

      if (!grouped.has(key)) {
        grouped.set(key, {
          category,
          currency,
          assets: 0,
          purchaseValue: 0,
          accumulatedDepreciation: 0,
          bookValue: 0,
          periodDepreciation: 0,
        });
      }

      grouped.get(key)!.periodDepreciation += getDepreciation(record);
    }

    return Array.from(grouped.values()).sort((a, b) =>
      a.category.localeCompare(b.category)
    );
  }, [filteredAssets, filteredRecords]);

  const statusReports = useMemo(() => {
    const statuses = [
      "IN_PROGRESS",
      "NOT_STARTED",
      "FULLY_DEPRECIATED",
      "MISSING_SETTINGS",
      "DISPOSED",
    ];

    return statuses.map((status) => ({
      status,
      count: filteredAssets.filter(
        (asset) => asset.financial?.depreciationStatus === status
      ).length,
    }));
  }, [filteredAssets]);

  const totalAssets = filteredAssets.length;
  const totalCategories = new Set(
    filteredAssets.map((asset) => asset.category?.id || "uncategorized")
  ).size;

  function statusLabel(status: string) {
    return status.replaceAll("_", " ");
  }

  async function exportExcel() {
    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "KLICL CAMS";
      workbook.subject = "Financial Reports";
      workbook.title = "KLICL Financial Reports";
      workbook.created = new Date();

      const financialSheet = currencySummaries.map((item) => ({
        Currency: item.currency,
        "Number of Assets": item.assets,
        "Total Purchase Value": item.purchaseValue,
        "Depreciable Amount": item.depreciableAmount,
        "Accumulated Depreciation": item.accumulatedDepreciation,
        "Net Book Value": item.bookValue,
        "Monthly Depreciation": item.monthlyDepreciation,
        "Depreciation In Selected Period": item.periodDepreciation,
      }));

      const assetSheet = filteredAssets.map((asset) => ({
        "Asset Code": asset.assetCode,
        "Asset Name": asset.name,
        Category: asset.category?.name || "Uncategorized",
        Currency: asset.currency || "TZS",
        "Purchase Value": Number(asset.purchasePrice || 0),
        "Depreciable Amount": Number(
          asset.financial?.depreciableAmount || 0
        ),
        "Accumulated Depreciation": Number(
          asset.financial?.accumulatedDepreciation || 0
        ),
        "Net Book Value": Number(asset.financial?.bookValue || 0),
        "Monthly Depreciation": Number(
          asset.financial?.monthlyDepreciation || 0
        ),
        Status: asset.financial?.depreciationStatus || "N/A",
      }));

      const categorySheet = categoryReports.map((item) => ({
        Category: item.category,
        Currency: item.currency,
        Assets: item.assets,
        "Purchase Value": item.purchaseValue,
        "Accumulated Depreciation": item.accumulatedDepreciation,
        "Net Book Value": item.bookValue,
        "Depreciation In Selected Period": item.periodDepreciation,
      }));

      const historySheet = filteredRecords.map((record) => ({
        Period: record.period,
        "Asset Code": getAssetCode(record),
        "Asset Name": getAssetName(record),
        Category: getCategory(record),
        Currency: record.currency || "TZS",
        Depreciation: getDepreciation(record),
        "Accumulated Depreciation": getRecordAccumulated(record),
        "Net Book Value": getRecordBookValue(record),
      }));

      const statusSheet = statusReports.map((item) => ({
        Status: statusLabel(item.status),
        Assets: item.count,
      }));

      addWorksheet(workbook, "Financial Summary", financialSheet);
      addWorksheet(workbook, "Asset Valuation", assetSheet);
      addWorksheet(workbook, "Category Depreciation", categorySheet);
      addWorksheet(workbook, "Depreciation History", historySheet);
      addWorksheet(workbook, "Depreciation Status", statusSheet);

      const buffer = await workbook.xlsx.writeBuffer();

      const blob = new Blob([new Uint8Array(buffer)], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = `KLICL_Financial_Reports_${new Date()
        .toISOString()
        .slice(0, 10)}.xlsx`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Excel export failed: ${err.message}`
          : "Unable to export Excel report."
      );
    }
  }

  function exportPDF() {
    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    let y = 18;

    const addLine = (label: string, value: string) => {
      if (y > pageHeight - 18) {
        doc.addPage();
        y = 18;
      }

      doc.setFontSize(9);
      doc.text(label, 14, y);
      doc.text(value, pageWidth - 14, y, { align: "right" });
      y += 7;
    };

    doc.setFontSize(18);
    doc.text("KLICL - FINANCIAL REPORTS", 14, y);
    y += 9;

    doc.setFontSize(9);
    doc.text(
      `Generated: ${new Date().toLocaleDateString("en-TZ")}`,
      14,
      y
    );
    y += 6;

    doc.text(
      `Period: ${periodFrom || "Beginning"} to ${periodTo || "Current"}`,
      14,
      y
    );
    y += 6;

    doc.text(
      `Currency: ${selectedCurrency === "ALL" ? "All currencies" : selectedCurrency}`,
      14,
      y
    );
    y += 12;

    doc.setFontSize(13);
    doc.text("1. Financial Position by Currency", 14, y);
    y += 8;

    for (const item of currencySummaries) {
      doc.setFontSize(10);
      doc.text(`${item.currency} (${item.assets} assets)`, 14, y);
      y += 7;

      addLine("Total Purchase Value", money(item.purchaseValue, item.currency));
      addLine("Depreciable Amount", money(item.depreciableAmount, item.currency));
      addLine(
        "Accumulated Depreciation",
        money(item.accumulatedDepreciation, item.currency)
      );
      addLine("Net Book Value", money(item.bookValue, item.currency));
      addLine(
        "Monthly Depreciation",
        money(item.monthlyDepreciation, item.currency)
      );
      addLine(
        "Depreciation In Selected Period",
        money(item.periodDepreciation, item.currency)
      );

      y += 3;
    }

    if (y > pageHeight - 45) {
      doc.addPage();
      y = 18;
    }

    doc.setFontSize(13);
    doc.text("2. Category-wise Depreciation", 14, y);
    y += 9;

    doc.setFontSize(8);
    doc.text(
      "Category | Currency | Assets | Purchase Value | Accumulated Dep. | Net Book Value | Period Dep.",
      14,
      y
    );
    y += 7;

    for (const item of categoryReports) {
      if (y > pageHeight - 12) {
        doc.addPage();
        y = 18;
      }

      const line = [
        item.category,
        item.currency,
        String(item.assets),
        numberFormat(item.purchaseValue),
        numberFormat(item.accumulatedDepreciation),
        numberFormat(item.bookValue),
        numberFormat(item.periodDepreciation),
      ].join(" | ");

      doc.text(line.substring(0, 175), 14, y);
      y += 6;
    }

    doc.addPage();
    y = 18;

    doc.setFontSize(13);
    doc.text("3. Asset Register Valuation", 14, y);
    y += 9;

    doc.setFontSize(8);
    doc.text(
      "Asset Code | Asset Name | Category | Currency | Purchase Value | Accumulated Dep. | Net Book Value",
      14,
      y
    );
    y += 7;

    for (const asset of filteredAssets) {
      if (y > pageHeight - 12) {
        doc.addPage();
        y = 18;
      }

      const line = [
        asset.assetCode,
        asset.name,
        asset.category?.name || "Uncategorized",
        asset.currency || "TZS",
        numberFormat(Number(asset.purchasePrice || 0)),
        numberFormat(Number(asset.financial?.accumulatedDepreciation || 0)),
        numberFormat(Number(asset.financial?.bookValue || 0)),
      ].join(" | ");

      doc.text(line.substring(0, 175), 14, y);
      y += 6;
    }

    doc.addPage();
    y = 18;

    doc.setFontSize(13);
    doc.text("4. Depreciation History", 14, y);
    y += 9;

    doc.setFontSize(8);
    doc.text(
      "Period | Asset Code | Asset Name | Currency | Depreciation | Accumulated Dep. | Book Value",
      14,
      y
    );
    y += 7;

    for (const record of filteredRecords) {
      if (y > pageHeight - 12) {
        doc.addPage();
        y = 18;
      }

      const line = [
        record.period,
        getAssetCode(record),
        getAssetName(record),
        record.currency || "TZS",
        numberFormat(getDepreciation(record)),
        numberFormat(getRecordAccumulated(record)),
        numberFormat(getRecordBookValue(record)),
      ].join(" | ");

      doc.text(line.substring(0, 175), 14, y);
      y += 6;
    }

    doc.save(
      `KLICL_Financial_Reports_${new Date().toISOString().slice(0, 10)}.pdf`
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center text-sm text-gray-500">
        <RefreshCw className="mr-2 h-5 w-5 animate-spin" />
        Loading financial reports...
      </div>
    );
  }

  return (
    <div className="space-y-7 p-4 md:p-7">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-amber-700">
            <BarChart3 size={16} />
            FINANCE MANAGEMENT
          </div>

          <h1 className="text-2xl font-bold text-gray-900">
            Financial Reports
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Financial position, asset valuation and depreciation analysis.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={loadReports}
            className="flex items-center gap-2 border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
          >
            <RefreshCw size={16} />
            Refresh
          </button>

          <button
            onClick={exportExcel}
            className="flex items-center gap-2 border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
          >
            <FileSpreadsheet size={16} />
            Export Excel
          </button>

          <button
            onClick={exportPDF}
            className="flex items-center gap-2 bg-[#241812] px-4 py-2 text-sm font-medium text-white hover:bg-[#49301f]"
          >
            <Download size={16} />
            Export PDF
          </button>

          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
          >
            <Printer size={16} />
            Print
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={19} />
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 border border-gray-200 bg-white p-4 md:grid-cols-2 xl:grid-cols-4">
        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-gray-500">
            Currency
          </label>
          <select
            value={selectedCurrency}
            onChange={(event) => setSelectedCurrency(event.target.value)}
            className="w-full border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-700"
          >
            <option value="ALL">All currencies</option>
            {currencies.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-gray-500">
            Period From
          </label>
          <input
            type="month"
            value={periodFrom}
            max={periodTo || undefined}
            onChange={(event) => setPeriodFrom(event.target.value)}
            className="w-full border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-700"
          />
        </div>

        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-gray-500">
            Period To
          </label>
          <input
            type="month"
            value={periodTo}
            min={periodFrom || undefined}
            onChange={(event) => setPeriodTo(event.target.value)}
            className="w-full border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-700"
          />
        </div>

        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-gray-500">
            Search Assets
          </label>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Asset code, name or category..."
            className="w-full border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-700"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">Total Assets</span>
            <Package className="text-amber-700" size={21} />
          </div>
          <p className="mt-3 text-3xl font-bold text-gray-900">
            {numberFormat(totalAssets)}
          </p>
          <p className="mt-1 text-xs text-gray-500">Assets in selected view</p>
        </div>

        <div className="border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">Categories</span>
            <Building2 className="text-amber-700" size={21} />
          </div>
          <p className="mt-3 text-3xl font-bold text-gray-900">
            {numberFormat(totalCategories)}
          </p>
          <p className="mt-1 text-xs text-gray-500">Categories represented</p>
        </div>

        <div className="border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">Depreciation Records</span>
            <TrendingDown className="text-amber-700" size={21} />
          </div>
          <p className="mt-3 text-3xl font-bold text-gray-900">
            {numberFormat(filteredRecords.length)}
          </p>
          <p className="mt-1 text-xs text-gray-500">Records in selected period</p>
        </div>

        <div className="border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">Missing Settings</span>
            <AlertCircle className="text-red-600" size={21} />
          </div>
          <p className="mt-3 text-3xl font-bold text-gray-900">
            {statusReports.find(
              (item) => item.status === "MISSING_SETTINGS"
            )?.count || 0}
          </p>
          <p className="mt-1 text-xs text-gray-500">Require financial setup</p>
        </div>
      </div>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Wallet size={19} className="text-amber-700" />
          <h2 className="text-lg font-bold text-gray-900">
            1. Depreciation Summary Report
          </h2>
        </div>

        <div className="overflow-x-auto border border-gray-200 bg-white">
          <table className="w-full min-w-[950px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-5 py-4">Currency</th>
                <th className="px-5 py-4 text-right">Assets</th>
                <th className="px-5 py-4 text-right">Purchase Value</th>
                <th className="px-5 py-4 text-right">Depreciable Amount</th>
                <th className="px-5 py-4 text-right">Accumulated Dep.</th>
                <th className="px-5 py-4 text-right">Net Book Value</th>
                <th className="px-5 py-4 text-right">Period Dep.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {currencySummaries.map((item) => (
                <tr key={item.currency}>
                  <td className="px-5 py-4 font-semibold">{item.currency}</td>
                  <td className="px-5 py-4 text-right">{item.assets}</td>
                  <td className="px-5 py-4 text-right">
                    {money(item.purchaseValue, item.currency)}
                  </td>
                  <td className="px-5 py-4 text-right">
                    {money(item.depreciableAmount, item.currency)}
                  </td>
                  <td className="px-5 py-4 text-right">
                    {money(item.accumulatedDepreciation, item.currency)}
                  </td>
                  <td className="px-5 py-4 text-right font-semibold">
                    {money(item.bookValue, item.currency)}
                  </td>
                  <td className="px-5 py-4 text-right">
                    {money(item.periodDepreciation, item.currency)}
                  </td>
                </tr>
              ))}
              {currencySummaries.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-gray-500">
                    No financial data available.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Package size={19} className="text-amber-700" />
          <h2 className="text-lg font-bold text-gray-900">
            2. Asset Register Valuation Report
          </h2>
        </div>

        <div className="overflow-x-auto border border-gray-200 bg-white">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-4 py-4">Asset Code</th>
                <th className="px-4 py-4">Asset Name</th>
                <th className="px-4 py-4">Category</th>
                <th className="px-4 py-4">Currency</th>
                <th className="px-4 py-4 text-right">Purchase Value</th>
                <th className="px-4 py-4 text-right">Accumulated Dep.</th>
                <th className="px-4 py-4 text-right">Net Book Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredAssets.map((asset) => (
                <tr key={asset.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium">{asset.assetCode}</td>
                  <td className="px-4 py-3">{asset.name}</td>
                  <td className="px-4 py-3">
                    {asset.category?.name || "Uncategorized"}
                  </td>
                  <td className="px-4 py-3">{asset.currency || "TZS"}</td>
                  <td className="px-4 py-3 text-right">
                    {money(Number(asset.purchasePrice || 0), asset.currency)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {money(
                      Number(asset.financial?.accumulatedDepreciation || 0),
                      asset.currency
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {money(
                      Number(asset.financial?.bookValue || 0),
                      asset.currency
                    )}
                  </td>
                </tr>
              ))}
              {filteredAssets.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                    No assets found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <TrendingDown size={19} className="text-amber-700" />
          <h2 className="text-lg font-bold text-gray-900">
            3. Accumulated Depreciation Report
          </h2>
        </div>

        <div className="overflow-x-auto border border-gray-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-5 py-4">Currency</th>
                <th className="px-5 py-4 text-right">Assets With Records</th>
                <th className="px-5 py-4 text-right">Accumulated Depreciation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {accumulatedByCurrency.map((item) => (
                <tr key={item.currency}>
                  <td className="px-5 py-4 font-semibold">{item.currency}</td>
                  <td className="px-5 py-4 text-right">
                    {
                      accumulatedByAsset.filter(
                        (record) => (record.currency || "TZS") === item.currency
                      ).length
                    }
                  </td>
                  <td className="px-5 py-4 text-right font-semibold">
                    {money(item.amount, item.currency)}
                  </td>
                </tr>
              ))}
              {accumulatedByCurrency.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-5 py-8 text-center text-gray-500">
                    No accumulated depreciation records in this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Wallet size={19} className="text-amber-700" />
          <h2 className="text-lg font-bold text-gray-900">
            4. Net Book Value Report
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {currencySummaries.map((item) => (
            <div
              key={item.currency}
              className="border border-gray-200 bg-white p-5"
            >
              <p className="text-sm text-gray-500">{item.currency}</p>
              <p className="mt-2 text-2xl font-bold text-gray-900">
                {money(item.bookValue, item.currency)}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Current net book value of {item.assets} registered assets
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <FileText size={19} className="text-amber-700" />
          <h2 className="text-lg font-bold text-gray-900">
            5. Category-wise Depreciation Report
          </h2>
        </div>

        <div className="overflow-x-auto border border-gray-200 bg-white">
          <table className="w-full min-w-[950px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-5 py-4">Category</th>
                <th className="px-5 py-4">Currency</th>
                <th className="px-5 py-4 text-right">Assets</th>
                <th className="px-5 py-4 text-right">Purchase Value</th>
                <th className="px-5 py-4 text-right">Accumulated Dep.</th>
                <th className="px-5 py-4 text-right">Net Book Value</th>
                <th className="px-5 py-4 text-right">Period Dep.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {categoryReports.map((item, index) => (
                <tr key={`${item.category}-${item.currency}-${index}`}>
                  <td className="px-5 py-4 font-medium">{item.category}</td>
                  <td className="px-5 py-4">{item.currency}</td>
                  <td className="px-5 py-4 text-right">{item.assets}</td>
                  <td className="px-5 py-4 text-right">
                    {money(item.purchaseValue, item.currency)}
                  </td>
                  <td className="px-5 py-4 text-right">
                    {money(item.accumulatedDepreciation, item.currency)}
                  </td>
                  <td className="px-5 py-4 text-right font-semibold">
                    {money(item.bookValue, item.currency)}
                  </td>
                  <td className="px-5 py-4 text-right">
                    {money(item.periodDepreciation, item.currency)}
                  </td>
                </tr>
              ))}
              {categoryReports.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-gray-500">
                    No category data available.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-gray-900">
          6. Depreciation Status Report
        </h2>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {statusReports.map((item) => (
            <div
              key={item.status}
              className="border border-gray-200 bg-white p-4"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                {statusLabel(item.status)}
              </p>
              <p className="mt-3 text-2xl font-bold text-gray-900">
                {item.count}
              </p>
              <p className="mt-1 text-xs text-gray-500">Assets</p>
            </div>
          ))}
        </div>
      </section>

      <div className="border border-gray-200 bg-gray-50 p-4 text-xs leading-6 text-gray-600">
        <strong>Reporting note:</strong> Financial values are presented
        separately by currency. Asset valuation and net book value represent
        the current asset register position. Depreciation in the selected
        period is based on depreciation history records. Accumulated
        depreciation in the history report uses the latest available record
        per asset within the selected period. This is an asset-management
        report, not a general accounting financial statement.
      </div>

      <style jsx global>{`
        @media print {
          body {
            background: white !important;
          }

          aside,
          nav,
          button,
          select,
          input {
            display: none !important;
          }

          main {
            width: 100% !important;
          }

          section,
          .border {
            break-inside: avoid;
          }

          table {
            font-size: 9px !important;
          }
        }
      `}</style>
    </div>
  );
}
