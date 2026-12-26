
"use client";

import { useFinanceRole } from "../FinanceShell";
import { getFinancePermissions } from "@/lib/finance-permissions";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  Activity,
  AlertCircle,
  BarChart3,
  Calculator,
  CheckCircle2,
  Clock,
  Coins,
  FileClock,
  Loader2,
  RefreshCw,
  Search,
  Settings2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";

// ======================================================
// TYPES
// ======================================================

type DepreciationStatus =
  | "DISPOSED"
  | "MISSING_SETTINGS"
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "FULLY_DEPRECIATED";

type Asset = {
  id: string;
  assetCode: string;
  name: string;
  purchaseDate: string | null;
  purchasePrice: number | null;
  currency: string;
  availableForUseDate: string | null;
  usefulLifeMonths: number | null;
  residualValue: number | null;
  depreciationMethod: string | null;
  disposedAt: string | null;
  status: string;

  category: {
    id: string;
    name: string;
    code: string;
  } | null;

  department: {
    id: string;
    name: string;
    code: string;
  } | null;

  location: {
    id: string;
    name: string;
    code: string;
  } | null;

  financial: {
    depreciableAmount: number | null;
    accumulatedDepreciation: number;
    monthlyDepreciation: number | null;
    bookValue: number | null;
    latestDepreciationPeriod: string | null;
    depreciationCurrency: string;
    depreciationStatus: DepreciationStatus;
  };
};

type CurrencyAmount = {
  currency: string;
  amount: number;
};

type MonthlyTrend = {
  period: string;
  currency: string;
  amount: number;
};

type CategoryTotal = {
  category: string;
  currency: string;
  accumulatedDepreciation: number;
  netBookValue: number;
};

type DashboardData = {
  accumulatedDepreciation: CurrencyAmount[];
  netBookValue: CurrencyAmount[];
  currentYearDepreciation: CurrencyAmount[];
  monthlyTrend: MonthlyTrend[];
  categoryTotals: CategoryTotal[];
};

type AssetsResponse = {
  success: boolean;

  summary: {
    totalAssets: number;
    missingSettings: number;
    notStarted: number;
    inProgress: number;
    fullyDepreciated: number;
    disposed: number;
  };

  dashboard: DashboardData;
  assets: Asset[];
};

type PreviewRecord = {
  period: string;
  depreciationAmount: number;
  accumulatedDepreciation: number;
  bookValue: number;
};

type PreviewResponse = {
  success: boolean;
  mode: "PREVIEW";

  asset: {
    id: string;
    assetCode: string;
    name: string;
    currency: string;
  };

  summary: {
    depreciableAmount: number;
    monthlyDepreciation: number;
    totalDepreciation: number;
    bookValue: number;
    monthsCalculated: number;
  };

  records: PreviewRecord[];
};

// ======================================================
// FORMATTERS
// ======================================================

const currencyFormat = (
  value: number | null,
  currency: string
) => {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  try {
    return new Intl.NumberFormat("en-TZ", {
      style: "currency",
      currency: currency || "TZS",
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${numberFormat(value)}`;
  }
};

const dateFormat = (value: string | null) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const numberFormat = (value: number) =>
  new Intl.NumberFormat("en-TZ", {
    maximumFractionDigits: 2,
  }).format(value);

const periodFormat = (period: string) => {
  const parts = period.split("-");

  if (parts.length !== 2) return period;

  const date = new Date(
    Number(parts[0]),
    Number(parts[1]) - 1,
    1
  );

  return date.toLocaleDateString("en-GB", {
    month: "short",
    year: "numeric",
  });
};

const statusLabel: Record<DepreciationStatus, string> = {
  DISPOSED: "Disposed",
  MISSING_SETTINGS: "Missing Settings",
  NOT_STARTED: "Not Started",
  IN_PROGRESS: "In Progress",
  FULLY_DEPRECIATED: "Fully Depreciated",
};

const statusClass: Record<DepreciationStatus, string> = {
  DISPOSED: "bg-gray-100 text-gray-700",
  MISSING_SETTINGS: "bg-red-50 text-red-700",
  NOT_STARTED: "bg-amber-50 text-amber-700",
  IN_PROGRESS: "bg-blue-50 text-blue-700",
  FULLY_DEPRECIATED: "bg-green-50 text-green-700",
};

// ======================================================
// MAIN PAGE
// ======================================================

export default function DepreciationOverviewPage() {
  const role = useFinanceRole();

  const canSaveDepreciation =
    role !== null &&
    getFinancePermissions(role).includes(
      "RUN_MONTHLY_DEPRECIATION"
    );

  const [data, setData] =
    useState<AssetsResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [selectedAsset, setSelectedAsset] =
    useState<Asset | null>(null);

  const [preview, setPreview] =
    useState<PreviewResponse | null>(null);

  const [previewLoading, setPreviewLoading] =
    useState(false);

  const [saveLoading, setSaveLoading] =
    useState(false);

  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");

  // ====================================================
  // LOAD FINANCIAL DATA
  // ====================================================

  const loadAssets = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        "/api/finance/assets",
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error ||
            "Failed to load financial assets."
        );
      }

      setData(result as AssetsResponse);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  // ====================================================
  // FILTER ASSETS
  // ====================================================

  const filteredAssets = useMemo(() => {
    const query = search.trim().toLowerCase();

    return (data?.assets ?? []).filter((asset) => {
      const matchesSearch =
        !query ||
        asset.assetCode.toLowerCase().includes(query) ||
        asset.name.toLowerCase().includes(query) ||
        (asset.category?.name ?? "")
          .toLowerCase()
          .includes(query) ||
        (asset.location?.name ?? "")
          .toLowerCase()
          .includes(query);

      const matchesStatus =
        statusFilter === "ALL" ||
        asset.financial.depreciationStatus === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [data, search, statusFilter]);

  // ====================================================
  // MONTHLY TREND GROUPING
  // ====================================================

  const trendGroups = useMemo(() => {
    const trend = data?.dashboard?.monthlyTrend ?? [];

    const currencies = [
      ...new Set(trend.map((item) => item.currency)),
    ];

    return currencies.map((currency) => {
      const records = trend
        .filter((item) => item.currency === currency)
        .sort((a, b) =>
          a.period.localeCompare(b.period)
        );

      const maxAmount = Math.max(
        ...records.map((item) => item.amount),
        1
      );

      return {
        currency,
        records,
        maxAmount,
      };
    });
  }, [data]);

  // ====================================================
  // PREVIEW DEPRECIATION
  // ====================================================

  const openPreview = async (asset: Asset) => {
    setSelectedAsset(asset);
    setPreview(null);
    setActionMessage("");
    setActionError("");

    if (
      asset.financial.depreciationStatus ===
      "MISSING_SETTINGS"
    ) {
      setActionError(
        "This asset is missing depreciation settings. Configure its settings before calculating depreciation."
      );
      return;
    }

    if (
      asset.financial.depreciationStatus === "DISPOSED" ||
      asset.financial.depreciationStatus ===
        "FULLY_DEPRECIATED"
    ) {
      setActionError(
        "This asset does not require additional depreciation under its current status."
      );
      return;
    }

    setPreviewLoading(true);

    try {
      const response = await fetch(
        "/api/finance/depreciation",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            mode: "PREVIEW",
            assetId: asset.id,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error ||
            "Unable to preview depreciation."
        );
      }

      setPreview(result as PreviewResponse);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred."
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  // ====================================================
  // SAVE DEPRECIATION
  // ====================================================

  const saveDepreciation = async () => {
    if (!selectedAsset || !preview) return;

    const confirmed = window.confirm(
      `Save depreciation records for ${selectedAsset.assetCode}?\n\nThis action will create official depreciation records.`
    );

    if (!confirmed) return;

    setSaveLoading(true);
    setActionError("");
    setActionMessage("");

    try {
      const response = await fetch(
        "/api/finance/depreciation",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            mode: "SAVE",
            assetId: selectedAsset.id,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error ||
            "Unable to save depreciation records."
        );
      }

      setActionMessage(
        result.message ||
          "Depreciation records saved successfully."
      );

      setPreview(null);

      await loadAssets();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred."
      );
    } finally {
      setSaveLoading(false);
    }
  };

  // ====================================================
  // CLOSE MODAL
  // ====================================================

  const closeModal = () => {
    if (previewLoading || saveLoading) return;

    setSelectedAsset(null);
    setPreview(null);
    setActionMessage("");
    setActionError("");
  };

  const summary = data?.summary;
  const dashboard = data?.dashboard;

  // ====================================================
  // RENDER
  // ====================================================

  return (
    <div className="space-y-7">

      {/* PAGE HEADER */}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8a5a35]">
            Finance / Depreciation
          </p>

          <h1 className="mt-2 text-2xl font-bold text-[#241812]">
            Depreciation Overview
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Financial depreciation monitoring, asset valuation
            and depreciation records.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAssets()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 border border-gray-300 px-4 py-2.5 text-sm font-semibold text-[#241812] hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={loading ? "animate-spin" : ""}
          />
          Refresh Data
        </button>
      </div>

      {/* ERROR MESSAGE */}

      {error && (
        <div className="flex items-start gap-3 border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={19} className="mt-0.5 shrink-0" />

          <div>
            <p className="font-semibold">
              Unable to load depreciation data
            </p>
            <p className="mt-1">{error}</p>
          </div>
        </div>
      )}

      {/* FINANCIAL METRICS */}

      <section>
        <div className="mb-4 flex items-center gap-2">
          <Wallet size={19} className="text-[#8a5a35]" />
          <h2 className="font-bold text-[#241812]">
            Financial Position
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

          <MetricCard
            title="Total Assets"
            icon={<Coins size={20} />}
            loading={loading}
          >
            <p className="text-3xl font-bold text-[#241812]">
              {numberFormat(summary?.totalAssets ?? 0)}
            </p>
            <p className="mt-2 text-xs text-gray-500">
              Registered financial assets
            </p>
          </MetricCard>

          <MetricCard
            title="Accumulated Depreciation"
            icon={<TrendingDown size={20} />}
            loading={loading}
          >
            <CurrencyList
              items={
                dashboard?.accumulatedDepreciation ?? []
              }
            />
          </MetricCard>

          <MetricCard
            title="Net Book Value"
            icon={<Wallet size={20} />}
            loading={loading}
          >
            <CurrencyList
              items={dashboard?.netBookValue ?? []}
            />
          </MetricCard>

          <MetricCard
            title="Current Year Depreciation"
            icon={<TrendingUp size={20} />}
            loading={loading}
          >
            <CurrencyList
              items={
                dashboard?.currentYearDepreciation ?? []
              }
            />
          </MetricCard>

        </div>
      </section>

      {/* DEPRECIATION STATUS */}

      <section>
        <div className="mb-4 flex items-center gap-2">
          <Activity size={19} className="text-[#8a5a35]" />
          <h2 className="font-bold text-[#241812]">
            Depreciation Status
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">

          <StatusCard
            title="Missing Settings"
            value={summary?.missingSettings ?? 0}
            icon={<Settings2 size={18} />}
            color="red"
            loading={loading}
          />

          <StatusCard
            title="Not Started"
            value={summary?.notStarted ?? 0}
            icon={<Clock size={18} />}
            color="amber"
            loading={loading}
          />

          <StatusCard
            title="In Progress"
            value={summary?.inProgress ?? 0}
            icon={<Activity size={18} />}
            color="blue"
            loading={loading}
          />

          <StatusCard
            title="Fully Depreciated"
            value={summary?.fullyDepreciated ?? 0}
            icon={<CheckCircle2 size={18} />}
            color="green"
            loading={loading}
          />

          <StatusCard
            title="Disposed"
            value={summary?.disposed ?? 0}
            icon={<FileClock size={18} />}
            color="gray"
            loading={loading}
          />

        </div>
      </section>

      {/* MONTHLY DEPRECIATION TREND */}

      <section className="border border-gray-200 bg-white p-5">

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3
                size={19}
                className="text-[#8a5a35]"
              />
              <h2 className="font-bold text-[#241812]">
                Monthly Depreciation Trend
              </h2>
            </div>

            <p className="mt-1 text-sm text-gray-500">
              Depreciation recorded over the latest 12 months.
            </p>
          </div>
        </div>

        {loading ? (
          <LoadingPanel text="Loading monthly trend..." />
        ) : trendGroups.length === 0 ? (
          <EmptyPanel text="No monthly depreciation records are available yet." />
        ) : (
          <div className="mt-6 space-y-8">

            {trendGroups.map((group) => (
              <div key={group.currency}>

                <div className="mb-4 flex items-center justify-between border-b border-gray-100 pb-2">
                  <p className="text-sm font-bold text-[#8a5a35]">
                    {group.currency}
                  </p>

                  <p className="text-xs text-gray-500">
                    {group.records.length} recorded periods
                  </p>
                </div>

                <div className="flex h-52 items-end gap-2 overflow-x-auto pb-2">

                  {group.records.map((record) => {
                    const height = Math.max(
                      3,
                      (record.amount / group.maxAmount) * 100
                    );

                    return (
                      <div
                        key={`${record.period}-${group.currency}`}
                        className="flex h-full min-w-[48px] flex-1 flex-col items-center justify-end"
                        title={`${periodFormat(record.period)}: ${currencyFormat(record.amount, group.currency)}`}
                      >
                        <p className="mb-2 text-[10px] text-gray-500">
                          {numberFormat(record.amount)}
                        </p>

                        <div
                          className="w-full bg-[#8a5a35] hover:bg-[#704629]"
                          style={{
                            height: `${height}%`,
                            minHeight: "3px",
                          }}
                        />

                        <p className="mt-2 whitespace-nowrap text-[10px] text-gray-500">
                          {periodFormat(record.period)}
                        </p>
                      </div>
                    );
                  })}

                </div>
              </div>
            ))}

          </div>
        )}
      </section>

      {/* CATEGORY ANALYSIS */}

      <section className="border border-gray-200 bg-white">

        <div className="border-b border-gray-200 p-5">
          <div className="flex items-center gap-2">
            <BarChart3
              size={19}
              className="text-[#8a5a35]"
            />

            <h2 className="font-bold text-[#241812]">
              Depreciation by Asset Category
            </h2>
          </div>

          <p className="mt-1 text-sm text-gray-500">
            Accumulated depreciation and net book value by category.
          </p>
        </div>

        {loading ? (
          <LoadingPanel text="Loading category analysis..." />
        ) : !dashboard?.categoryTotals?.length ? (
          <EmptyPanel text="No category financial data available." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">

              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-4">Asset Category</th>
                  <th className="px-4 py-4">Currency</th>
                  <th className="px-4 py-4 text-right">
                    Accumulated Dep.
                  </th>
                  <th className="px-5 py-4 text-right">
                    Net Book Value
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {dashboard.categoryTotals.map(
                  (item, index) => (
                    <tr
                      key={`${item.category}-${item.currency}-${index}`}
                      className="hover:bg-gray-50"
                    >
                      <td className="px-5 py-4 font-semibold text-[#241812]">
                        {item.category}
                      </td>

                      <td className="px-4 py-4 text-gray-600">
                        {item.currency}
                      </td>

                      <td className="px-4 py-4 text-right text-gray-700">
                        {currencyFormat(
                          item.accumulatedDepreciation,
                          item.currency
                        )}
                      </td>

                      <td className="px-5 py-4 text-right font-semibold text-[#241812]">
                        {currencyFormat(
                          item.netBookValue,
                          item.currency
                        )}
                      </td>
                    </tr>
                  )
                )}
              </tbody>

            </table>
          </div>
        )}
      </section>

      {/* ASSET DEPRECIATION REGISTER */}

      <section className="border border-gray-200 bg-white">

        <div className="flex flex-col gap-4 border-b border-gray-200 p-5 lg:flex-row lg:items-center lg:justify-between">

          <div>
            <h2 className="font-bold text-[#241812]">
              Asset Depreciation Register
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Review individual assets and preview depreciation calculations.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">

            <div className="relative">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />

              <input
                type="search"
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                placeholder="Search assets..."
                className="w-full border border-gray-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#8a5a35] sm:w-60"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
              className="border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#8a5a35]"
            >
              <option value="ALL">All statuses</option>
              <option value="MISSING_SETTINGS">
                Missing Settings
              </option>
              <option value="NOT_STARTED">
                Not Started
              </option>
              <option value="IN_PROGRESS">
                In Progress
              </option>
              <option value="FULLY_DEPRECIATED">
                Fully Depreciated
              </option>
              <option value="DISPOSED">Disposed</option>
            </select>

          </div>
        </div>

        {loading ? (
          <LoadingPanel text="Loading financial assets..." />
        ) : !error && filteredAssets.length === 0 ? (
          <EmptyPanel
            text={
              data?.assets.length === 0
                ? "There are currently no assets in the financial register."
                : "No matching assets. Try changing your search or filter."
            }
          />
        ) : (
          <div className="overflow-x-auto">

            <table className="w-full min-w-[1100px] text-left text-sm">

              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-4">Asset</th>
                  <th className="px-4 py-4">Category</th>
                  <th className="px-4 py-4">Purchase Price</th>
                  <th className="px-4 py-4">Monthly Dep.</th>
                  <th className="px-4 py-4">Accumulated Dep.</th>
                  <th className="px-4 py-4">Book Value</th>
                  <th className="px-4 py-4">Status</th>
                  <th className="px-5 py-4 text-right">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">

                {filteredAssets.map((asset) => {
                  const status =
                    asset.financial.depreciationStatus;

                  return (
                    <tr
                      key={asset.id}
                      className="hover:bg-gray-50"
                    >

                      <td className="px-5 py-4">
                        <p className="font-semibold text-[#241812]">
                          {asset.name}
                        </p>

                        <p className="mt-1 text-xs text-gray-500">
                          {asset.assetCode}
                        </p>
                      </td>

                      <td className="px-4 py-4 text-gray-600">
                        {asset.category?.name ?? "—"}
                      </td>

                      <td className="px-4 py-4 text-gray-700">
                        {currencyFormat(
                          asset.purchasePrice,
                          asset.currency
                        )}
                      </td>

                      <td className="px-4 py-4 text-gray-700">
                        {currencyFormat(
                          asset.financial.monthlyDepreciation,
                          asset.financial.depreciationCurrency
                        )}
                      </td>

                      <td className="px-4 py-4 text-gray-700">
                        {currencyFormat(
                          asset.financial.accumulatedDepreciation,
                          asset.financial.depreciationCurrency
                        )}
                      </td>

                      <td className="px-4 py-4 font-semibold text-[#241812]">
                        {currencyFormat(
                          asset.financial.bookValue,
                          asset.financial.depreciationCurrency
                        )}
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex whitespace-nowrap px-2.5 py-1 text-xs font-semibold ${statusClass[status]}`}
                        >
                          {statusLabel[status]}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right">

                        {status === "MISSING_SETTINGS" ? (
                          <span className="text-xs text-red-600">
                            Configure settings
                          </span>
                        ) : status === "DISPOSED" ||
                          status === "FULLY_DEPRECIATED" ? (
                          <span className="text-xs text-gray-400">
                            No calculation needed
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              void openPreview(asset)
                            }
                            className="inline-flex items-center gap-2 border border-[#8a5a35] px-3 py-2 text-xs font-semibold text-[#8a5a35] hover:bg-[#8a5a35] hover:text-white"
                          >
                            <Calculator size={14} />
                            Preview
                          </button>
                        )}

                      </td>

                    </tr>
                  );
                })}

              </tbody>
            </table>

          </div>
        )}

        <div className="border-t border-gray-200 px-5 py-3 text-xs text-gray-500">
          Showing {filteredAssets.length} of{" "}
          {data?.assets.length ?? 0} assets
        </div>

      </section>

      {/* DEPRECIATION PREVIEW MODAL */}

      {selectedAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">

          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto border border-gray-200 bg-white shadow-xl">

            {/* MODAL HEADER */}

            <div className="sticky top-0 flex items-center justify-between border-b border-gray-200 bg-white p-5">

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#8a5a35]">
                  Depreciation Calculation
                </p>

                <h2 className="mt-1 text-lg font-bold text-[#241812]">
                  {selectedAsset.name}
                </h2>

                <p className="mt-1 text-xs text-gray-500">
                  {selectedAsset.assetCode}
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={previewLoading || saveLoading}
                className="p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-40"
                aria-label="Close"
              >
                <X size={21} />
              </button>

            </div>

            <div className="space-y-5 p-5">

              {/* ASSET DETAILS */}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">

                <DetailItem
                  label="Purchase Price"
                  value={currencyFormat(
                    selectedAsset.purchasePrice,
                    selectedAsset.currency
                  )}
                />

                <DetailItem
                  label="Residual Value"
                  value={currencyFormat(
                    selectedAsset.residualValue,
                    selectedAsset.currency
                  )}
                />

                <DetailItem
                  label="Useful Life"
                  value={
                    selectedAsset.usefulLifeMonths !== null
                      ? `${selectedAsset.usefulLifeMonths} months`
                      : "—"
                  }
                />

                <DetailItem
                  label="Method"
                  value={
                    selectedAsset.depreciationMethod ?? "—"
                  }
                />

                <DetailItem
                  label="Available for Use"
                  value={dateFormat(
                    selectedAsset.availableForUseDate
                  )}
                />

                <DetailItem
                  label="Last Depreciation Period"
                  value={dateFormat(
                    selectedAsset.financial.latestDepreciationPeriod
                  )}
                />

                <DetailItem
                  label="Current Book Value"
                  value={currencyFormat(
                    selectedAsset.financial.bookValue,
                    selectedAsset.financial.depreciationCurrency
                  )}
                />

                <DetailItem
                  label="Accumulated Depreciation"
                  value={currencyFormat(
                    selectedAsset.financial.accumulatedDepreciation,
                    selectedAsset.financial.depreciationCurrency
                  )}
                />

              </div>

              {/* PREVIEW LOADING */}

              {previewLoading && (
                <LoadingPanel text="Calculating depreciation preview..." />
              )}

              {/* ERRORS */}

              {actionError && (
                <div className="flex items-start gap-3 border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  <AlertCircle
                    size={18}
                    className="mt-0.5 shrink-0"
                  />
                  <p>{actionError}</p>
                </div>
              )}

              {/* SUCCESS */}

              {actionMessage && (
                <div className="flex items-start gap-3 border border-green-200 bg-green-50 p-4 text-sm text-green-700">
                  <CheckCircle2
                    size={18}
                    className="mt-0.5 shrink-0"
                  />
                  <p>{actionMessage}</p>
                </div>
              )}

              {/* PREVIEW RESULTS */}

              {preview && (
                <>

                  <div>
                    <h3 className="font-bold text-[#241812]">
                      Calculation Summary
                    </h3>

                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">

                      <DetailItem
                        label="Depreciable Amount"
                        value={currencyFormat(
                          preview.summary.depreciableAmount,
                          preview.asset.currency
                        )}
                      />

                      <DetailItem
                        label="Monthly Depreciation"
                        value={currencyFormat(
                          preview.summary.monthlyDepreciation,
                          preview.asset.currency
                        )}
                      />

                      <DetailItem
                        label="Total Depreciation"
                        value={currencyFormat(
                          preview.summary.totalDepreciation,
                          preview.asset.currency
                        )}
                      />

                      <DetailItem
                        label="Calculated Book Value"
                        value={currencyFormat(
                          preview.summary.bookValue,
                          preview.asset.currency
                        )}
                      />

                    </div>

                    <p className="mt-3 text-xs text-gray-500">
                      {numberFormat(
                        preview.summary.monthsCalculated
                      )}{" "}
                      monthly periods included in this preview.
                      No database changes have been made.
                    </p>
                  </div>

                  {/* MONTHLY SCHEDULE */}

                  <div>
                    <h3 className="font-bold text-[#241812]">
                      Monthly Depreciation Schedule
                    </h3>

                    {preview.records.length === 0 ? (
                      <EmptyPanel text="No depreciation periods were returned." />
                    ) : (
                      <div className="mt-3 max-h-72 overflow-auto border border-gray-200">

                        <table className="w-full min-w-[600px] text-left text-sm">

                          <thead className="sticky top-0 bg-gray-50 text-xs uppercase text-gray-500">
                            <tr>
                              <th className="px-4 py-3">
                                Period
                              </th>

                              <th className="px-4 py-3">
                                Depreciation
                              </th>

                              <th className="px-4 py-3">
                                Accumulated
                              </th>

                              <th className="px-4 py-3">
                                Book Value
                              </th>
                            </tr>
                          </thead>

                          <tbody className="divide-y divide-gray-100">
                            {preview.records.map(
                              (record, index) => (
                                <tr
                                  key={`${record.period}-${index}`}
                                >
                                  <td className="px-4 py-3">
                                    {dateFormat(record.period)}
                                  </td>

                                  <td className="px-4 py-3">
                                    {currencyFormat(
                                      record.depreciationAmount,
                                      preview.asset.currency
                                    )}
                                  </td>

                                  <td className="px-4 py-3">
                                    {currencyFormat(
                                      record.accumulatedDepreciation,
                                      preview.asset.currency
                                    )}
                                  </td>

                                  <td className="px-4 py-3 font-semibold">
                                    {currencyFormat(
                                      record.bookValue,
                                      preview.asset.currency
                                    )}
                                  </td>
                                </tr>
                              )
                            )}
                          </tbody>

                        </table>
                      </div>
                    )}
                  </div>

                  {/* SAVE PERMISSION */}

                  {canSaveDepreciation ? (
                    <div className="flex flex-col gap-3 border-t border-gray-200 pt-5 sm:flex-row sm:items-center sm:justify-between">

                      <p className="text-xs text-gray-500">
                        Saving creates official depreciation records
                        and an audit entry.
                      </p>

                      <button
                        type="button"
                        onClick={() =>
                          void saveDepreciation()
                        }
                        disabled={
                          saveLoading ||
                          previewLoading ||
                          preview.records.length === 0
                        }
                        className="inline-flex items-center justify-center gap-2 bg-[#8a5a35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#704629] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {saveLoading ? (
                          <Loader2
                            size={17}
                            className="animate-spin"
                          />
                        ) : (
                          <CheckCircle2 size={17} />
                        )}

                        {saveLoading
                          ? "Saving..."
                          : "Save Depreciation"}
                      </button>

                    </div>
                  ) : (
                    <div className="border-t border-gray-200 pt-5">
                      <p className="border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
                        Read-only access: You can review depreciation
                        calculations and financial records, but you
                        cannot save or update depreciation records.
                      </p>
                    </div>
                  )}

                </>
              )}

            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// ======================================================
// REUSABLE COMPONENTS
// ======================================================

function MetricCard({
  title,
  icon,
  loading,
  children,
}: {
  title: string;
  icon: ReactNode;
  loading: boolean;
  children: ReactNode;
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

function CurrencyList({
  items,
}: {
  items: CurrencyAmount[];
}) {
  if (items.length === 0) {
    return (
      <p className="text-sm text-gray-400">
        No recorded amount
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {items.map((item) => (
        <div
          key={item.currency}
          className="flex flex-wrap items-baseline gap-2"
        >
          <span className="text-xl font-bold text-[#241812]">
            {currencyFormat(item.amount, item.currency)}
          </span>
        </div>
      ))}
    </div>
  );
}

function StatusCard({
  title,
  value,
  icon,
  color,
  loading,
}: {
  title: string;
  value: number;
  icon: ReactNode;
  color: "red" | "amber" | "blue" | "green" | "gray";
  loading: boolean;
}) {
  const colors = {
    red: "bg-red-50 text-red-700",
    amber: "bg-amber-50 text-amber-700",
    blue: "bg-blue-50 text-blue-700",
    green: "bg-green-50 text-green-700",
    gray: "bg-gray-100 text-gray-700",
  };

  return (
    <div className="border border-gray-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-gray-500">
          {title}
        </p>

        <span className={`p-2 ${colors[color]}`}>
          {icon}
        </span>
      </div>

      <p className="mt-4 text-2xl font-bold text-[#241812]">
        {loading ? "—" : numberFormat(value)}
      </p>
    </div>
  );
}

function DetailItem({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="border border-gray-200 p-4">
      <p className="text-xs text-gray-500">
        {label}
      </p>

      <p className="mt-2 break-words text-sm font-semibold text-[#241812]">
        {value}
      </p>
    </div>
  );
}

function LoadingPanel({
  text,
}: {
  text: string;
}) {
  return (
    <div className="flex items-center justify-center gap-3 p-10 text-sm text-gray-500">
      <Loader2 size={20} className="animate-spin" />
      {text}
    </div>
  );
}

function EmptyPanel({
  text,
}: {
  text: string;
}) {
  return (
    <div className="px-5 py-12 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center bg-gray-100 text-gray-500">
        <BarChart3 size={23} />
      </div>

      <p className="mt-4 text-sm text-gray-500">
        {text}
      </p>
    </div>
  );
}
