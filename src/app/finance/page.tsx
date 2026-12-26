
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Boxes,
  Banknote,
  TrendingDown,
  RefreshCw,
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Wallet,
  ArrowUpRight,
  Landmark,
} from "lucide-react";

import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from "recharts";

type Asset = {
  id: string;
  assetCode: string;
  name: string;
  currency: string;
  purchasePrice: number | null;
  accumulatedDepreciation: number;
  bookValue: number | null;
  depreciationStatus: string;
  category?: { name?: string } | null;
};

type Summary = {
  totalAssets: number;
  missingSettings: number;
  notStarted: number;
  inProgress: number;
  fullyDepreciated: number;
  disposed: number;
};

type ApiResponse = {
  success: boolean;
  summary: Summary;
  assets: Asset[];
  message?: string;
};

type CurrencyGroup = {
  currency: string;
  purchase: number;
  depreciation: number;
  bookValue: number;
  activeAssets: number;
};

const emptySummary: Summary = {
  totalAssets: 0,
  missingSettings: 0,
  notStarted: 0,
  inProgress: 0,
  fullyDepreciated: 0,
  disposed: 0,
};

const statusItems = [
  { key: "MISSING_SETTINGS", label: "Missing Settings", color: "#dc2626" },
  { key: "NOT_STARTED", label: "Not Started", color: "#d97706" },
  { key: "IN_PROGRESS", label: "In Progress", color: "#2563eb" },
  { key: "FULLY_DEPRECIATED", label: "Fully Depreciated", color: "#16a34a" },
  { key: "DISPOSED", label: "Disposed", color: "#64748b" },
];

const CATEGORY_COLORS = [
  "#8a5a35",
  "#2563eb",
  "#059669",
  "#d97706",
  "#dc2626",
  "#7c3aed",
  "#0891b2",
  "#64748b",
  "#be185d",
  "#65a30d",
];

const STATUS_COLORS = [
  "#ef4444",
  "#f59e0b",
  "#3b82f6",
  "#10b981",
  "#94a3b8",
];

function money(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-TZ", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString("en-US", {
      maximumFractionDigits: 2,
    })}`;
  }
}

/* MODERN FINANCIAL OVERVIEW CARD */

function BarGraph({
  title,
  description,
  value,
  currency,
  color,
  maximum,
  icon: Icon,
  theme,
  percentage,
}: {
  title: string;
  description: string;
  value: number;
  currency: string;
  color: string;
  maximum: number;
  icon: React.ElementType;
  theme: "blue" | "amber" | "green";
  percentage: number;
}) {
  const percentageOfMaximum =
    maximum > 0
      ? Math.min(100, Math.max(0, (value / maximum) * 100))
      : 0;

  const themes = {
    blue: {
      background: "from-[#172B4D] via-[#1D3B66] to-[#244D7A]",
      iconBackground: "bg-white/15",
      iconColor: "text-blue-200",
      labelColor: "text-blue-100/80",
      descriptionColor: "text-blue-100/65",
      valueColor: "text-white",
      progressBackground: "bg-white/15",
      progressColor: "bg-blue-300",
      footerColor: "text-blue-100/70",
    },
    amber: {
      background: "from-[#422B18] via-[#68431F] to-[#875522]",
      iconBackground: "bg-white/15",
      iconColor: "text-orange-200",
      labelColor: "text-orange-100/80",
      descriptionColor: "text-orange-100/65",
      valueColor: "text-white",
      progressBackground: "bg-white/15",
      progressColor: "bg-orange-300",
      footerColor: "text-orange-100/70",
    },
    green: {
      background: "from-[#123B32] via-[#175344] to-[#1C7055]",
      iconBackground: "bg-white/15",
      iconColor: "text-emerald-200",
      labelColor: "text-emerald-100/80",
      descriptionColor: "text-emerald-100/65",
      valueColor: "text-white",
      progressBackground: "bg-white/15",
      progressColor: "bg-emerald-300",
      footerColor: "text-emerald-100/70",
    },
  };

  const style = themes[theme];

  return (
    <div
      className={`group relative isolate overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br ${style.background} p-4 shadow-lg transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl md:p-5`}
    >
      <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10 blur-2xl transition-transform duration-500 group-hover:scale-125" />

      <div className="pointer-events-none absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-black/10 blur-2xl" />

      <div className="relative z-10">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className={`text-xs font-bold uppercase tracking-[1.5px] ${style.labelColor}`}>
              {title}
            </p>

            <p className={`mt-2 text-xs leading-5 ${style.descriptionColor}`}>
              {description}
            </p>
          </div>

          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${style.iconBackground} shadow-inner ring-1 ring-white/10 transition-transform duration-300 group-hover:rotate-6 group-hover:scale-110`}
          >
            <Icon size={25} className={style.iconColor} />
          </div>
        </div>

        <div className="mt-5">
          <p className={`break-all text-2xl font-extrabold tracking-tight ${style.valueColor} md:text-[28px]`}>
            {money(value, currency)}
          </p>

          <div className={`mt-2 flex items-center gap-2 text-[11px] ${style.footerColor}`}>
            <span className="rounded-full bg-white/10 px-2 py-1 font-bold">
              {currency}
            </span>

            <span>Financial value</span>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between text-[11px]">
            <span className={style.footerColor}>Relative value</span>

            <span className={`font-bold ${style.valueColor}`}>
              {percentageOfMaximum.toFixed(1)}%
            </span>
          </div>

          <div className={`h-2 overflow-hidden rounded-full ${style.progressBackground}`}>
            <div
              className={`h-full rounded-full ${style.progressColor} transition-all duration-1000 ease-out`}
              style={{ width: `${percentageOfMaximum}%` }}
            />
          </div>
        </div>

        <div className={`mt-3 flex items-center justify-between border-t border-white/15 pt-4 text-[10px] ${style.footerColor}`}>
          <span>{currency} reporting</span>

          <span className="flex items-center gap-1 font-semibold">
            <ArrowUpRight size={13} />
            Asset overview
          </span>
        </div>
      </div>
    </div>
  );
}

/* FLOATING DONUT CHART */

function FloatingDonut({
  data,
  colors,
  tooltipLabel,
}: {
  data: Array<{ name: string; count: number }>;
  colors: string[];
  tooltipLabel: string;
}) {
  return (
    <div className="relative h-[320px] w-full">
      <div className="pointer-events-none absolute bottom-10 left-1/2 h-7 w-44 -translate-x-1/2 rounded-full bg-[#241812]/20 blur-xl" />

      <div className="relative z-10 h-full w-full drop-shadow-[0_15px_12px_rgba(36,24,18,0.18)]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="count"
              nameKey="name"
              cx="50%"
              cy="43%"
              innerRadius={66}
              outerRadius={102}
              paddingAngle={3}
              stroke="none"
              isAnimationActive={false}
            >
              {data.map((entry, index) => (
                <Cell
                  key={`depth-${entry.name}`}
                  fill={colors[index % colors.length]}
                />
              ))}
            </Pie>

            <Pie
              data={data}
              dataKey="count"
              nameKey="name"
              cx="50%"
              cy="37%"
              innerRadius={66}
              outerRadius={102}
              paddingAngle={3}
              stroke="#ffffff"
              strokeWidth={2}
              cornerRadius={5}
              isAnimationActive={true}
              animationDuration={1400}
            >
              {data.map((entry, index) => (
                <Cell
                  key={entry.name}
                  fill={colors[index % colors.length]}
                />
              ))}
            </Pie>

            <Tooltip
              formatter={(value) => [
                `${Number(value).toLocaleString("en-US")} ${tooltipLabel}`,
                "Total",
              ]}
              contentStyle={{
                borderRadius: "12px",
                border: "1px solid #eee7df",
                boxShadow: "0 8px 25px rgba(0,0,0,0.10)",
                fontSize: "12px",
              }}
            />

            <Legend
              verticalAlign="bottom"
              wrapperStyle={{
                fontSize: "11px",
                paddingTop: "8px",
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/* FINANCE DASHBOARD */

export default function FinanceDashboardPage() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [summary, setSummary] = useState<Summary>(emptySummary);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAssets = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/finance/assets", {
        cache: "no-store",
      });

      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }

      if (response.status === 403) {
        throw new Error("You do not have permission to access Finance.");
      }

      const data: ApiResponse = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to load financial assets.");
      }

      setAssets(data.assets ?? []);
      setSummary(data.summary ?? emptySummary);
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
    loadAssets();
  }, [loadAssets]);

  /* FINANCIAL TOTALS GROUPED BY CURRENCY */

  const currencyGroups = useMemo<CurrencyGroup[]>(() => {
    const groups = new Map<string, CurrencyGroup>();

    for (const asset of assets) {
      const currency = asset.currency || "TZS";

      if (!groups.has(currency)) {
        groups.set(currency, {
          currency,
          purchase: 0,
          depreciation: 0,
          bookValue: 0,
          activeAssets: 0,
        });
      }

      const group = groups.get(currency)!;

      group.purchase += Number(asset.purchasePrice ?? 0);
      group.depreciation += Number(asset.accumulatedDepreciation ?? 0);

      if (asset.depreciationStatus !== "DISPOSED") {
        group.activeAssets += 1;
        group.bookValue += Number(asset.bookValue ?? 0);
      }
    }

    return Array.from(groups.values()).sort((a, b) =>
      a.currency.localeCompare(b.currency)
    );
  }, [assets]);

  /* DEPRECIATION STATUS COUNTS */

  const statusCounts = useMemo(() => {
    return statusItems.map((item) => ({
      ...item,
      count: assets.filter(
        (asset) => asset.depreciationStatus === item.key
      ).length,
    }));
  }, [assets]);

  /* CATEGORY COUNTS */

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();

    assets.forEach((asset) => {
      const category = asset.category?.name || "Uncategorized";
      counts.set(category, (counts.get(category) ?? 0) + 1);
    });

    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [assets]);

  /* DONUT CHART DATA */

  const statusChartData = useMemo(
    () =>
      statusCounts
        .filter((item) => item.count > 0)
        .map((item) => ({
          name: item.label,
          count: item.count,
        })),
    [statusCounts]
  );

  const categoryChartData = useMemo(
    () => categoryCounts.filter((item) => item.count > 0),
    [categoryCounts]
  );

  return (
    <div className="space-y-8">
      {/* PAGE HEADING */}

      <section>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[2px] text-[#8a5a35]">
              KLICL CAMS / FINANCE
            </p>

            <h1 className="text-2xl font-bold text-[#241812] md:text-3xl">
              Finance Dashboard
            </h1>

            <p className="mt-2 text-sm text-gray-500">
              Company asset financial overview and depreciation monitoring.
            </p>
          </div>

          <button
            type="button"
            onClick={loadAssets}
            disabled={loading}
            className="flex items-center justify-center gap-2 rounded-xl border border-[#d9cabe] bg-white px-4 py-3 text-sm font-semibold text-[#6b4a32] shadow-sm transition-all hover:bg-[#f5f1eb] hover:shadow-md disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={loading ? "animate-spin" : ""}
            />
            Refresh Data
          </button>
        </div>

        {error && (
          <div className="mt-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={20} className="mt-0.5 shrink-0" />

            <div>
              <p className="font-bold">
                Unable to load Finance Dashboard
              </p>
              <p className="mt-1">{error}</p>
            </div>
          </div>
        )}
      </section>

      {/* TOTAL CURRENT ASSET VALUE */}

      <section className="overflow-hidden rounded-2xl border border-[#8a5a35]/40 bg-[#241812] p-5 text-white shadow-lg md:p-7">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#8a5a35] shadow-lg">
            <Wallet size={24} />
          </div>

          <div>
            <h2 className="text-base font-extrabold uppercase tracking-wide">
              Total Current Asset Value
            </h2>

            <p className="mt-1 text-xs text-gray-300">
              Current value of active company assets after depreciation.
            </p>
          </div>
        </div>

        {loading ? (
          <p className="py-5 text-sm text-gray-300">
            Calculating current asset value...
          </p>
        ) : currencyGroups.length === 0 ? (
          <p className="py-5 text-sm text-gray-300">
            No financial asset values available.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {currencyGroups.map((group) => (
              <div
                key={`current-${group.currency}`}
                className="rounded-xl border border-white/20 bg-white/5 p-5 transition-all duration-300 hover:-translate-y-1 hover:bg-white/10"
              >
                <p className="text-xs font-bold uppercase tracking-wider text-[#d6b18e]">
                  {group.currency}
                </p>

                <p className="mt-3 break-all text-2xl font-extrabold md:text-3xl">
                  {money(group.bookValue, group.currency)}
                </p>

                <p className="mt-3 border-t border-white/20 pt-3 text-xs text-gray-300">
                  {group.activeAssets.toLocaleString("en-US")} active assets
                </p>
              </div>
            ))}
          </div>
        )}

        <p className="mt-5 border-t border-white/20 pt-4 text-xs leading-5 text-gray-300">
          Disposed assets are excluded from current asset value. Their original
          purchase cost and depreciation history remain in the records.
          Different currencies are reported separately.
        </p>
      </section>

      {/* FINANCIAL OVERVIEW */}

      <section className="rounded-2xl border border-[#dfd2c5] bg-[#faf8f5] p-4 md:p-6">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#8a5a35] text-white shadow-md">
            <BarChart3 size={23} />
          </div>

          <div>
            <h2 className="text-base font-extrabold uppercase tracking-wide text-[#241812]">
              Asset Financial Overview
            </h2>

            <p className="mt-1 text-xs text-gray-500">
              Purchase value, accumulated depreciation and net book value.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="rounded-xl border border-[#e5dcd2] bg-white p-8 text-center text-sm text-gray-400">
            Loading financial overview...
          </div>
        ) : currencyGroups.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#d9cabe] bg-white px-5 py-12 text-center">
            <BarChart3 size={36} className="mx-auto text-[#c49a78]" />

            <h3 className="mt-3 text-sm font-bold text-[#241812]">
              No Financial Data Available
            </h3>

            <p className="mx-auto mt-2 max-w-md text-xs leading-6 text-gray-500">
              Financial graphs will appear here after assets have been
              registered and their financial values are available.
            </p>

            <p className="mt-3 text-xs font-semibold text-[#8a5a35]">
              Registered assets: {summary.totalAssets}
            </p>
          </div>
        ) : (
          <div className="space-y-7">
            {currencyGroups.map((group) => {
              const maximum = Math.max(
                group.purchase,
                group.depreciation,
                group.bookValue,
                0
              );

              const depreciationPercentage =
                group.purchase > 0
                  ? (group.depreciation / group.purchase) * 100
                  : 0;

              const bookValuePercentage =
                group.purchase > 0
                  ? (group.bookValue / group.purchase) * 100
                  : 0;

              return (
                <div key={group.currency}>
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#8a5a35]">
                        {group.currency} Financial Position
                      </h3>

                      <p className="mt-1 text-[11px] text-gray-400">
                        Financial breakdown by currency
                      </p>
                    </div>

                    <span className="rounded-full border border-[#e5dcd2] bg-white px-3 py-1.5 text-[10px] font-bold text-[#6b4a32]">
                      {group.activeAssets.toLocaleString("en-US")} ACTIVE ASSETS
                    </span>
                  </div>

                  <div className="grid gap-4 xl:grid-cols-3">
                    <BarGraph
                      title="Purchase Value"
                      description="Original recorded purchase cost."
                      value={group.purchase}
                      currency={group.currency}
                      color="#8a5a35"
                      maximum={maximum}
                      icon={Wallet}
                      theme="blue"
                      percentage={100}
                    />

                    <BarGraph
                      title="Accumulated Depreciation"
                      description="Depreciation recorded to date."
                      value={group.depreciation}
                      currency={group.currency}
                      color="#c18a5b"
                      maximum={maximum}
                      icon={TrendingDown}
                      theme="amber"
                      percentage={depreciationPercentage}
                    />

                    <BarGraph
                      title="Net Book Value"
                      description="Current value after depreciation."
                      value={group.bookValue}
                      currency={group.currency}
                      color="#477b58"
                      maximum={maximum}
                      icon={Landmark}
                      theme="green"
                      percentage={bookValuePercentage}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* FINANCIAL SUMMARY CARDS */}

      <section>
        <h2 className="mb-4 text-sm font-bold uppercase tracking-wider text-[#6b4a32]">
          Financial Summary
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-[#c49a78] bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">Total Assets</p>
              <Boxes size={22} className="text-[#8a5a35]" />
            </div>

            <p className="mt-4 text-3xl font-bold">
              {loading ? "—" : summary.totalAssets.toLocaleString("en-US")}
            </p>

            <p className="mt-2 text-xs text-gray-500">
              Company-wide asset records
            </p>
          </div>

          <div className="rounded-xl border border-[#dfd2c5] bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">Currency Groups</p>
              <Banknote size={22} className="text-[#8a5a35]" />
            </div>

            <p className="mt-4 text-3xl font-bold">
              {loading ? "—" : currencyGroups.length}
            </p>

            <p className="mt-2 text-xs text-gray-500">
              Separate financial currencies
            </p>
          </div>

          <div className="rounded-xl border border-[#dfd2c5] bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">Depreciated Assets</p>
              <TrendingDown size={22} className="text-[#8a5a35]" />
            </div>

            <p className="mt-4 text-3xl font-bold">
              {loading
                ? "—"
                : assets.filter(
                    (asset) => asset.accumulatedDepreciation > 0
                  ).length}
            </p>

            <p className="mt-2 text-xs text-gray-500">
              Assets with recorded depreciation
            </p>
          </div>

          <div className="rounded-xl border border-[#dfd2c5] bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">Missing Settings</p>
              <AlertTriangle size={22} className="text-red-600" />
            </div>

            <p className="mt-4 text-3xl font-bold">
              {loading ? "—" : summary.missingSettings}
            </p>

            <p className="mt-2 text-xs text-gray-500">
              Assets requiring finance setup
            </p>
          </div>
        </div>
      </section>

      {/* DEPRECIATION STATUS */}

      <section>
        <h2 className="mb-4 text-sm font-bold uppercase tracking-wider text-[#6b4a32]">
          Depreciation Status
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {statusCounts.map((item) => (
            <div
              key={item.key}
              className="rounded-xl border border-[#e5dcd2] bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-gray-500">
                  {item.label}
                </p>

                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
              </div>

              <p className="mt-3 text-2xl font-bold">
                {loading ? "—" : item.count}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* FINANCIAL ANALYTICS */}

      <section className="space-y-4">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#6b4a32]">
            Financial Analytics
          </h2>

          <p className="mt-1 text-xs text-gray-500">
            Interactive asset distribution and depreciation monitoring.
          </p>
        </div>

        <div className="grid gap-5 xl:grid-cols-2">
          <div className="group rounded-2xl border border-[#eee7df] bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl">
            <h3 className="font-extrabold text-[#241812]">
              Assets by Category
            </h3>

            <p className="mt-1 text-[10px] text-gray-400">
              Distribution of registered assets across categories
            </p>

            {loading ? (
              <p className="py-16 text-center text-xs text-gray-400">
                Loading chart...
              </p>
            ) : categoryChartData.length > 0 ? (
              <FloatingDonut
                data={categoryChartData}
                colors={CATEGORY_COLORS}
                tooltipLabel="assets"
              />
            ) : (
              <p className="py-16 text-center text-xs text-gray-400">
                No category data available.
              </p>
            )}
          </div>

          <div className="group rounded-2xl border border-[#eee7df] bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl">
            <h3 className="font-extrabold text-[#241812]">
              Assets by Depreciation Status
            </h3>

            <p className="mt-1 text-[10px] text-gray-400">
              Current depreciation progress across all assets
            </p>

            {loading ? (
              <p className="py-16 text-center text-xs text-gray-400">
                Loading chart...
              </p>
            ) : statusChartData.length > 0 ? (
              <FloatingDonut
                data={statusChartData}
                colors={STATUS_COLORS}
                tooltipLabel="assets"
              />
            ) : (
              <p className="py-16 text-center text-xs text-gray-400">
                No depreciation status data available.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* FINANCIAL TOTALS BY CURRENCY */}

      <section>
        <div className="mb-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#6b4a32]">
            Financial Values by Currency
          </h2>

          <p className="mt-1 text-xs text-gray-500">
            Currencies are reported separately and are not combined.
          </p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#e5dcd2] bg-white shadow-sm">
          <table className="w-full min-w-[650px] text-left text-sm">
            <thead className="bg-[#faf8f5] text-[10px] uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-5 py-4">Currency</th>
                <th className="px-5 py-4">Purchase Value</th>
                <th className="px-5 py-4">Accumulated Depreciation</th>
                <th className="px-5 py-4">Net Book Value</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[#eee7df]">
              {currencyGroups.map((group) => (
                <tr
                  key={group.currency}
                  className="transition-colors hover:bg-[#faf8f5]"
                >
                  <td className="px-5 py-4 font-bold">
                    {group.currency}
                  </td>

                  <td className="px-5 py-4">
                    {money(group.purchase, group.currency)}
                  </td>

                  <td className="px-5 py-4">
                    {money(group.depreciation, group.currency)}
                  </td>

                  <td className="px-5 py-4 font-bold">
                    {money(group.bookValue, group.currency)}
                  </td>
                </tr>
              ))}

              {!loading && currencyGroups.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-5 py-8 text-center text-gray-400"
                  >
                    No financial values available.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* FOOTER */}

      <footer className="border-t border-[#dfd2c5] py-5 text-center text-[10px] tracking-wide text-gray-500">
        KILIMANJARO INTERNATIONAL LEATHER INDUSTRIES CO. LTD
        <span className="mx-2">|</span>
        KLICL CAMS — NGOZI ZETU, BIDHAA ZETU
      </footer>
    </div>
  );
}
