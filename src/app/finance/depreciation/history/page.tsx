
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  History,
  RefreshCw,
  Search,
  AlertCircle,
  FileText,
  Layers,
  Coins,
  TrendingDown,
  Wallet,
  Filter,
  X,
  Download,
} from "lucide-react";

// ======================================================
// TYPES
// ======================================================

type HistoryRecord = {
  id: string;
  assetId: string;
  period: string;
  depreciationAmount: number;
  accumulatedDepreciation: number;
  bookValue: number;
  currency: string;
  createdAt: string;

  asset?: {
    id: string;
    assetCode: string;
    name: string;
    currency: string;
    category?: {
      name: string;
    } | null;
  };

  batch?: {
    id: string;
    batchNumber: string;
    source: string;
    status: string;
    createdAt: string;
    createdBy?: {
      id: string;
      fullName?: string | null;
      username?: string | null;
    } | null;
  } | null;
};

type CurrencySummary = {
  currency: string;
  recordCount: number;
  totalDepreciation: number;
  totalAccumulatedDepreciation: number;
  totalBookValue: number;
};

type HistoryResponse = {
  success: boolean;
  totalRecords: number;
  totalBatches: number;
  summaryByCurrency: CurrencySummary[];
  records: HistoryRecord[];
};

// ======================================================
// FORMATTERS
// ======================================================

function money(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-TZ", {
      style: "currency",
      currency: currency || "TZS",
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString("en-TZ")}`;
  }
}

function numberFormat(value: number) {
  return new Intl.NumberFormat("en-TZ", {
    maximumFractionDigits: 2,
  }).format(value);
}

function formatPeriod(value: string) {
  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-GB", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
}

function formatDate(value: string) {
  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
}

// ======================================================
// MAIN PAGE
// ======================================================

export default function DepreciationHistoryPage() {
  const [records, setRecords] = useState<HistoryRecord[]>([]);
  const [summary, setSummary] = useState<CurrencySummary[]>([]);

  const [totalRecords, setTotalRecords] = useState(0);
  const [totalBatches, setTotalBatches] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Search and filters
  const [search, setSearch] = useState("");
  const [currency, setCurrency] = useState("");
  const [periodFrom, setPeriodFrom] = useState("");
  const [periodTo, setPeriodTo] = useState("");
  const [batchId, setBatchId] = useState("");

  const [showFilters, setShowFilters] = useState(false);

  // ====================================================
  // LOAD HISTORY
  // ====================================================

  const loadHistory = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams();

      if (currency) params.set("currency", currency);
      if (periodFrom) params.set("periodFrom", periodFrom);
      if (periodTo) params.set("periodTo", periodTo);
      if (batchId) params.set("batchId", batchId);

      const query = params.toString();

      const response = await fetch(
        `/api/finance/depreciation/history${query ? `?${query}` : ""}`,
        {
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Failed to load depreciation history."
        );
      }

      setRecords(
        Array.isArray(data.records) ? data.records : []
      );

      setSummary(
        Array.isArray(data.summaryByCurrency)
          ? data.summaryByCurrency
          : []
      );

      setTotalRecords(data.totalRecords ?? 0);
      setTotalBatches(data.totalBatches ?? 0);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load depreciation history."
      );
    } finally {
      setLoading(false);
    }
  }, [currency, periodFrom, periodTo, batchId]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  // ====================================================
  // FILTER RECORDS BY SEARCH
  // ====================================================

  const filteredRecords = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return records;

    return records.filter((record) => {
      return (
        (record.asset?.assetCode || "")
          .toLowerCase()
          .includes(term) ||
        (record.asset?.name || "")
          .toLowerCase()
          .includes(term) ||
        (record.batch?.batchNumber || "")
          .toLowerCase()
          .includes(term) ||
        (record.currency || "")
          .toLowerCase()
          .includes(term) ||
        (record.asset?.category?.name || "")
          .toLowerCase()
          .includes(term) ||
        (record.batch?.createdBy?.fullName || "")
          .toLowerCase()
          .includes(term) ||
        (record.batch?.createdBy?.username || "")
          .toLowerCase()
          .includes(term)
      );
    });
  }, [records, search]);

  // ====================================================
  // DISTINCT BATCHES
  // ====================================================

  const batches = useMemo(() => {
    const map = new Map<
      string,
      { id: string; batchNumber: string }
    >();

    records.forEach((record) => {
      if (record.batch?.id) {
        map.set(record.batch.id, {
          id: record.batch.id,
          batchNumber: record.batch.batchNumber,
        });
      }
    });

    return Array.from(map.values());
  }, [records]);

  // ====================================================
  // RESET FILTERS
  // ====================================================

  function resetFilters() {
    setSearch("");
    setCurrency("");
    setPeriodFrom("");
    setPeriodTo("");
    setBatchId("");
  }

  const hasFilters = Boolean(
    search || currency || periodFrom || periodTo || batchId
  );

  // ====================================================
  // EXPORT CSV
  // ====================================================

  function exportCSV() {
    if (filteredRecords.length === 0) return;

    const headers = [
      "Period",
      "Asset Code",
      "Asset Name",
      "Category",
      "Batch Number",
      "Batch Status",
      "Created By",
      "Depreciation Amount",
      "Accumulated Depreciation",
      "Book Value",
      "Currency",
      "Created At",
    ];

    const rows = filteredRecords.map((record) => [
      formatPeriod(record.period),
      record.asset?.assetCode ?? "",
      record.asset?.name ?? "",
      record.asset?.category?.name ?? "",
      record.batch?.batchNumber ?? "",
      record.batch?.status ?? "",
      record.batch?.createdBy?.fullName ??
        record.batch?.createdBy?.username ??
        "",
      record.depreciationAmount,
      record.accumulatedDepreciation,
      record.bookValue,
      record.currency,
      formatDate(record.createdAt),
    ]);

    const escapeCSV = (value: string | number) => {
      const text = String(value ?? "");
      return `"${text.replace(/"/g, '""')}"`;
    };

    const csv = [
      headers.map(escapeCSV).join(","),
      ...rows.map((row) =>
        row.map(escapeCSV).join(",")
      ),
    ].join("\r\n");

    const blob = new Blob(
      ["\uFEFF", csv],
      { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `KLICL_Depreciation_History_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
  }

  // ====================================================
  // RENDER
  // ====================================================

  return (
    <div className="space-y-6 p-4 md:p-7">

      {/* HEADER */}

      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">

        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-[#8a5a35]">
            <History size={16} />
            FINANCE MANAGEMENT
          </div>

          <h1 className="text-2xl font-bold text-[#241812]">
            Depreciation History
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Historical monthly depreciation records for registered assets.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">

          <button
            type="button"
            onClick={exportCSV}
            disabled={
              loading || filteredRecords.length === 0
            }
            className="flex items-center justify-center gap-2 border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-40"
          >
            <Download size={16} />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => void loadHistory()}
            disabled={loading}
            className="flex items-center justify-center gap-2 border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-40"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>

        </div>
      </div>

      {/* ERROR */}

      {error && (
        <div className="flex items-start gap-3 border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">
              Unable to load depreciation history
            </p>
            <p className="mt-1">{error}</p>
          </div>
        </div>
      )}

      {/* SUMMARY */}

      <section>
        <div className="mb-4 flex items-center gap-2">
          <Layers size={19} className="text-[#8a5a35]" />
          <h2 className="font-bold text-[#241812]">
            History Summary
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

          <SummaryCard
            title="Total Records"
            icon={<FileText size={19} />}
            loading={loading}
          >
            <p className="text-2xl font-bold text-[#241812]">
              {numberFormat(totalRecords)}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Depreciation entries
            </p>
          </SummaryCard>

          <SummaryCard
            title="Total Batches"
            icon={<Layers size={19} />}
            loading={loading}
          >
            <p className="text-2xl font-bold text-[#241812]">
              {numberFormat(totalBatches)}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Unique batches in filtered records
            </p>
          </SummaryCard>

          <SummaryCard
            title="Depreciation Amount"
            icon={<TrendingDown size={19} />}
            loading={loading}
          >
            <CurrencyAmounts
              items={summary}
              field="totalDepreciation"
            />
          </SummaryCard>

          <SummaryCard
            title="Accumulated Depreciation"
            icon={<Wallet size={19} />}
            loading={loading}
          >
            <CurrencyAmounts
              items={summary}
              field="totalAccumulatedDepreciation"
            />
          </SummaryCard>

        </div>
      </section>

      {/* CURRENCY SUMMARY */}

      {!loading && summary.length > 0 && (
        <section className="border border-gray-200 bg-white">

          <div className="border-b border-gray-200 p-5">
            <div className="flex items-center gap-2">
              <Coins size={18} className="text-[#8a5a35]" />
              <h2 className="font-bold text-[#241812]">
                Financial Summary by Currency
              </h2>
            </div>

            <p className="mt-1 text-xs text-gray-500">
              Currency totals are displayed separately.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">

            {summary.map((item) => (
              <div
                key={item.currency}
                className="border border-gray-200 p-4"
              >
                <p className="text-sm font-bold text-[#8a5a35]">
                  {item.currency}
                </p>

                <div className="mt-4 space-y-3">

                  <FinancialLine
                    label="Depreciation"
                    value={money(
                      item.totalDepreciation,
                      item.currency
                    )}
                  />

                  <FinancialLine
                    label="Accumulated Depreciation"
                    value={money(
                      item.totalAccumulatedDepreciation,
                      item.currency
                    )}
                  />

                  <FinancialLine
                    label="Total Book Value"
                    value={money(
                      item.totalBookValue,
                      item.currency
                    )}
                  />

                  <FinancialLine
                    label="Record Count"
                    value={numberFormat(item.recordCount)}
                  />

                </div>
              </div>
            ))}

          </div>
        </section>
      )}

      {/* FILTERS */}

      <section className="border border-gray-200 bg-white">

        <div className="flex flex-col justify-between gap-3 border-b border-gray-200 p-4 md:flex-row md:items-center">

          <div>
            <p className="font-semibold text-[#241812]">
              Depreciation Records
            </p>

            <p className="mt-1 text-xs text-gray-500">
              {filteredRecords.length} records displayed
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className="flex items-center justify-center gap-2 border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
          >
            <Filter size={16} />
            {showFilters ? "Hide Filters" : "Advanced Filters"}
          </button>

        </div>

        <div className="grid grid-cols-1 gap-3 p-4 md:grid-cols-[1fr_auto]">

          <div className="relative">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />

            <input
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              placeholder="Search asset, code, category, batch or user..."
              className="w-full border border-gray-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#8a5a35]"
            />
          </div>

          <select
            value={currency}
            onChange={(event) =>
              setCurrency(event.target.value)
            }
            className="border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#8a5a35]"
          >
            <option value="">All currencies</option>

            {summary.map((item) => (
              <option
                key={item.currency}
                value={item.currency}
              >
                {item.currency}
              </option>
            ))}
          </select>

        </div>

        {showFilters && (
          <div className="grid grid-cols-1 gap-4 border-t border-gray-200 bg-gray-50 p-4 md:grid-cols-2 xl:grid-cols-4">

            <div>
              <label className="mb-2 block text-xs font-semibold text-gray-600">
                Period From
              </label>

              <input
                type="month"
                value={periodFrom}
                onChange={(event) =>
                  setPeriodFrom(event.target.value)
                }
                className="w-full border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#8a5a35]"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold text-gray-600">
                Period To
              </label>

              <input
                type="month"
                value={periodTo}
                min={periodFrom || undefined}
                onChange={(event) =>
                  setPeriodTo(event.target.value)
                }
                className="w-full border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#8a5a35]"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold text-gray-600">
                Batch
              </label>

              <select
                value={batchId}
                onChange={(event) =>
                  setBatchId(event.target.value)
                }
                className="w-full border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#8a5a35]"
              >
                <option value="">All batches</option>

                {batches.map((batch) => (
                  <option
                    key={batch.id}
                    value={batch.id}
                  >
                    {batch.batchNumber}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={resetFilters}
                className="flex w-full items-center justify-center gap-2 border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-100"
              >
                <X size={15} />
                Clear Filters
              </button>
            </div>

          </div>
        )}

        {hasFilters && (
          <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 px-4 py-3">

            <span className="text-xs text-gray-500">
              Active filters:
            </span>

            {currency && (
              <FilterTag label={currency} />
            )}

            {periodFrom && (
              <FilterTag label={`From: ${periodFrom}`} />
            )}

            {periodTo && (
              <FilterTag label={`To: ${periodTo}`} />
            )}

            {batchId && (
              <FilterTag label="Batch selected" />
            )}

            {search && (
              <FilterTag label={`Search: ${search}`} />
            )}

            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-[#8a5a35] hover:underline"
            >
              Clear all
            </button>

          </div>
        )}

      </section>

      {/* HISTORY TABLE */}

      {loading ? (
        <div className="flex min-h-[250px] items-center justify-center text-sm text-gray-500">
          <RefreshCw
            size={18}
            className="mr-2 animate-spin"
          />
          Loading depreciation history...
        </div>
      ) : (
        <div className="overflow-x-auto border border-gray-200 bg-white">

          <table className="w-full min-w-[1250px] text-left text-sm">

            <thead className="bg-gray-50 text-xs uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-5 py-4">Period</th>
                <th className="px-5 py-4">Asset Code</th>
                <th className="px-5 py-4">Asset Name</th>
                <th className="px-5 py-4">Category</th>
                <th className="px-5 py-4">Batch</th>
                <th className="px-5 py-4">Created By</th>
                <th className="px-5 py-4 text-right">
                  Depreciation
                </th>
                <th className="px-5 py-4 text-right">
                  Accumulated
                </th>
                <th className="px-5 py-4 text-right">
                  Book Value
                </th>
                <th className="px-5 py-4">Currency</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">

              {filteredRecords.map((record) => (
                <tr
                  key={record.id}
                  className="hover:bg-gray-50"
                >

                  <td className="whitespace-nowrap px-5 py-4 font-medium text-gray-900">
                    {formatPeriod(record.period)}
                  </td>

                  <td className="px-5 py-4 font-medium text-gray-700">
                    {record.asset?.assetCode || "—"}
                  </td>

                  <td className="px-5 py-4 text-gray-700">
                    {record.asset?.name || "—"}
                  </td>

                  <td className="px-5 py-4 text-gray-600">
                    {record.asset?.category?.name || "—"}
                  </td>

                  <td className="px-5 py-4">
                    <div className="font-medium text-gray-700">
                      {record.batch?.batchNumber || "—"}
                    </div>

                    {record.batch?.status && (
                      <span className="mt-1 inline-block text-[10px] uppercase text-gray-400">
                        {record.batch.status}
                      </span>
                    )}
                  </td>

                  <td className="px-5 py-4 text-gray-600">
                    {record.batch?.createdBy?.fullName ||
                      record.batch?.createdBy?.username ||
                      "—"}
                  </td>

                  <td className="whitespace-nowrap px-5 py-4 text-right tabular-nums">
                    {money(
                      record.depreciationAmount,
                      record.currency
                    )}
                  </td>

                  <td className="whitespace-nowrap px-5 py-4 text-right tabular-nums">
                    {money(
                      record.accumulatedDepreciation,
                      record.currency
                    )}
                  </td>

                  <td className="whitespace-nowrap px-5 py-4 text-right font-semibold tabular-nums text-[#241812]">
                    {money(
                      record.bookValue,
                      record.currency
                    )}
                  </td>

                  <td className="px-5 py-4 text-gray-600">
                    {record.currency || "TZS"}
                  </td>

                </tr>
              ))}

              {filteredRecords.length === 0 && (
                <tr>
                  <td
                    colSpan={10}
                    className="px-5 py-12 text-center"
                  >
                    <FileText
                      size={28}
                      className="mx-auto mb-3 text-gray-400"
                    />

                    <p className="font-medium text-gray-700">
                      No depreciation records found
                    </p>

                    <p className="mt-1 text-xs text-gray-500">
                      Records will appear here after depreciation is saved.
                    </p>
                  </td>
                </tr>
              )}

            </tbody>
          </table>

          <div className="border-t border-gray-200 px-5 py-3 text-xs text-gray-500">
            Showing {filteredRecords.length} of {totalRecords} records
          </div>

        </div>
      )}

    </div>
  );
}

// ======================================================
// REUSABLE COMPONENTS
// ======================================================

function SummaryCard({
  title,
  icon,
  loading,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  loading: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="border border-gray-200 bg-white p-5">

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-500">
          {title}
        </p>

        <span className="text-[#8a5a35]">
          {icon}
        </span>
      </div>

      <div className="mt-4 min-h-[48px]">
        {loading ? (
          <p className="text-2xl font-bold text-gray-300">
            —
          </p>
        ) : (
          children
        )}
      </div>

    </div>
  );
}

function CurrencyAmounts({
  items,
  field,
}: {
  items: CurrencySummary[];
  field:
    | "totalDepreciation"
    | "totalAccumulatedDepreciation";
}) {
  if (items.length === 0) {
    return (
      <p className="text-sm text-gray-400">
        No records
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {items.map((item) => (
        <p
          key={item.currency}
          className="text-lg font-bold text-[#241812]"
        >
          {money(item[field], item.currency)}
        </p>
      ))}
    </div>
  );
}

function FinancialLine({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-2 last:border-0 last:pb-0">
      <span className="text-xs text-gray-500">
        {label}
      </span>

      <span className="text-right text-xs font-semibold text-[#241812]">
        {value}
      </span>
    </div>
  );
}

function FilterTag({
  label,
}: {
  label: string;
}) {
  return (
    <span className="border border-[#8a5a35]/20 bg-[#8a5a35]/5 px-2.5 py-1 text-xs text-[#8a5a35]">
      {label}
    </span>
  );
}
