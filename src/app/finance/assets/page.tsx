
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  RefreshCw,
  Search,
  Eye,
  X,
  Wallet,
  TrendingDown,
  AlertCircle,
  CheckCircle2,
  Clock,
  Archive,
  Settings2,
  Save,
} from "lucide-react";

type FinancialAsset = {
  id: string;
  assetCode: string;
  name: string;
  description: string | null;
  manufacturer: string | null;
  model: string | null;
  serialNumber: string | null;
  purchaseDate: string | null;
  purchasePrice: number | null;
  currency: string;
  availableForUseDate: string | null;
  usefulLifeMonths: number | null;
  residualValue: number | null;
  depreciationMethod: string | null;
  disposedAt: string | null;
  status: string;
  condition: string;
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
    depreciationStatus:
      | "DISPOSED"
      | "MISSING_SETTINGS"
      | "NOT_STARTED"
      | "IN_PROGRESS"
      | "FULLY_DEPRECIATED";
  };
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
  assets: FinancialAsset[];
  error?: string;
};

type DepreciationSettings = {
  availableForUseDate: string;
  usefulLifeMonths: number;
  residualValue: number;
  depreciationMethod: "STRAIGHT_LINE";
};

type BulkResult = {
  assetId: string;
  assetCode: string;
  name: string;
  currency: string;
  success: boolean;
  status: "READY" | "SAVED" | "ALREADY_UP_TO_DATE" | "FAILED";
  message: string;
  totalDepreciation?: number;
  finalBookValue?: number;
  records?: {
    period: string;
    depreciationAmount: number;
    accumulatedDepreciation: number;
    bookValue: number;
  }[];
};

type BulkResponse = {
  success: boolean;
  mode?: string;
  message?: string;
  summary?: {
    selectedAssets: number;
    successfulAssets: number;
    failedAssets: number;
    alreadyUpToDateAssets?: number;
    savedAssets?: number;
    currencyTotals?: {
      currency: string;
      totalDepreciation: number;
    }[];
  };
  batch?: {
    batchNumber: string;
    status: string;
  };
  results?: BulkResult[];
};

const statusLabels: Record<string, string> = {
  DISPOSED: "Disposed",
  MISSING_SETTINGS: "Missing Settings",
  NOT_STARTED: "Not Started",
  IN_PROGRESS: "In Progress",
  FULLY_DEPRECIATED: "Fully Depreciated",
};

const statusStyles: Record<string, string> = {
  DISPOSED: "bg-gray-100 text-gray-700",
  MISSING_SETTINGS: "bg-red-100 text-red-700",
  NOT_STARTED: "bg-yellow-100 text-yellow-800",
  IN_PROGRESS: "bg-blue-100 text-blue-700",
  FULLY_DEPRECIATED: "bg-green-100 text-green-700",
};

const emptySummary: AssetsResponse["summary"] = {
  totalAssets: 0,
  missingSettings: 0,
  notStarted: 0,
  inProgress: 0,
  fullyDepreciated: 0,
  disposed: 0,
};

export default function AssetFinancialRegisterPage() {
  const [assets, setAssets] = useState<FinancialAsset[]>([]);
  const [summary, setSummary] =
    useState<AssetsResponse["summary"]>(emptySummary);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
const [bulkNotes, setBulkNotes] = useState("");
const [bulkLoading, setBulkLoading] = useState(false);
const [bulkError, setBulkError] = useState("");
const [bulkResponse, setBulkResponse] = useState<BulkResponse | null>(null);
const [bulkMode, setBulkMode] = useState<"PREVIEW" | "SAVE" | null>(null);

  const [selectedAsset, setSelectedAsset] =
    useState<FinancialAsset | null>(null);

  const [showSettingsForm, setShowSettingsForm] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const [settingsSuccess, setSettingsSuccess] = useState("");

  const [settings, setSettings] = useState<DepreciationSettings>({
    availableForUseDate: "",
    usefulLifeMonths: 0,
    residualValue: 0,
    depreciationMethod: "STRAIGHT_LINE",
  });

  const fetchAssets = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/finance/assets", {
        cache: "no-store",
      });

      const data: AssetsResponse = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Failed to retrieve financial assets."
        );
      }

      setAssets(data.assets || []);
      setSummary(data.summary || emptySummary);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load financial assets."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAssets();
  }, [fetchAssets]);

  const filteredAssets = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return assets.filter((asset) => {
      const matchesSearch =
        !keyword ||
        [
          asset.assetCode,
          asset.name,
          asset.model,
          asset.serialNumber,
          asset.category?.name,
          asset.department?.name,
          asset.location?.name,
        ]
          .filter(Boolean)
          .some((value) =>
            String(value).toLowerCase().includes(keyword)
          );

      const matchesStatus =
        statusFilter === "ALL" ||
        asset.financial.depreciationStatus === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [assets, search, statusFilter]);

  function formatMoney(
    amount: number | null,
    currency: string | null | undefined
  ) {
    if (amount === null || amount === undefined) return "—";

    return `${currency || ""} ${amount.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`.trim();
  }

  function formatDate(value: string | null) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleDateString();
  }

  function toDateInput(value: string | null) {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    return date.toISOString().slice(0, 10);
  }

  function statusIcon(status: string) {
    switch (status) {
      case "DISPOSED":
        return <Archive size={14} />;
      case "MISSING_SETTINGS":
        return <AlertCircle size={14} />;
      case "NOT_STARTED":
        return <Clock size={14} />;
      case "FULLY_DEPRECIATED":
        return <CheckCircle2 size={14} />;
      default:
        return <TrendingDown size={14} />;
    }
  }

  function openAssetDetails(asset: FinancialAsset) {
    setSelectedAsset(asset);
    setShowSettingsForm(false);
    setSettingsError("");
    setSettingsSuccess("");
  }

  function closeAssetDetails() {
    if (savingSettings) return;

    setSelectedAsset(null);
    setShowSettingsForm(false);
    setSettingsError("");
    setSettingsSuccess("");
  }

  function openSettingsForm(asset: FinancialAsset) {
    setSettingsError("");
    setSettingsSuccess("");

    setSettings({
      availableForUseDate: toDateInput(asset.availableForUseDate),
      usefulLifeMonths: asset.usefulLifeMonths ?? 0,
      residualValue: asset.residualValue ?? 0,
      depreciationMethod: "STRAIGHT_LINE",
    });

    setShowSettingsForm(true);
  }

  async function saveSettings() {
    if (!selectedAsset) return;

    setSettingsError("");
    setSettingsSuccess("");

    if (!settings.availableForUseDate) {
      setSettingsError("Please select the available-for-use date.");
      return;
    }

    if (
      !Number.isInteger(settings.usefulLifeMonths) ||
      settings.usefulLifeMonths <= 0
    ) {
      setSettingsError(
        "Useful life must be a positive whole number of months."
      );
      return;
    }

    if (
      !Number.isFinite(settings.residualValue) ||
      settings.residualValue < 0
    ) {
      setSettingsError(
        "Residual value must be a valid non-negative amount."
      );
      return;
    }

    if (selectedAsset.purchasePrice === null) {
      setSettingsError(
        "Purchase price must be available before configuring depreciation."
      );
      return;
    }

    if (settings.residualValue > selectedAsset.purchasePrice) {
      setSettingsError(
        "Residual value cannot exceed the purchase price."
      );
      return;
    }

    setSavingSettings(true);

    try {
      const response = await fetch(
        `/api/finance/assets/${encodeURIComponent(selectedAsset.id)}/settings`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            availableForUseDate: settings.availableForUseDate,
            usefulLifeMonths: settings.usefulLifeMonths,
            residualValue: settings.residualValue,
            depreciationMethod: settings.depreciationMethod,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Failed to save depreciation settings."
        );
      }

      setSettingsSuccess(
        data.message || "Depreciation settings saved successfully."
      );

      setShowSettingsForm(false);

      await fetchAssets();

      const refreshedResponse = await fetch(
        "/api/finance/assets",
        { cache: "no-store" }
      );

      const refreshedData: AssetsResponse =
        await refreshedResponse.json();

      if (refreshedResponse.ok && refreshedData.success) {
        const updatedAsset = refreshedData.assets.find(
          (asset) => asset.id === selectedAsset.id
        );

        if (updatedAsset) {
          setSelectedAsset(updatedAsset);
        }
      }
    } catch (err) {
      setSettingsError(
        err instanceof Error
          ? err.message
          : "Unable to save depreciation settings."
      );
    } finally {
      setSavingSettings(false);
    }
  }

  function toggleAssetSelection(assetId: string) {
  setSelectedAssetIds((current) =>
    current.includes(assetId)
      ? current.filter((id) => id !== assetId)
      : [...current, assetId]
  );
}

function toggleSelectAll() {
  const visibleIds = filteredAssets.map((asset) => asset.id);

  const allSelected =
    visibleIds.length > 0 &&
    visibleIds.every((id) => selectedAssetIds.includes(id));

  setSelectedAssetIds((current) =>
    allSelected
      ? current.filter((id) => !visibleIds.includes(id))
      : [...new Set([...current, ...visibleIds])]
  );
}

async function processBulkDepreciation(
  mode: "PREVIEW" | "SAVE"
) {
  if (selectedAssetIds.length === 0) {
    setBulkError("Please select at least one asset.");
    return;
  }

  if (selectedAssetIds.length > 500) {
    setBulkError("Maximum 500 assets per batch.");
    return;
  }

  setBulkLoading(true);
  setBulkError("");

  try {
    const response = await fetch(
      "/api/finance/depreciation/bulk",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          mode,
          assetIds: selectedAssetIds,
          notes: bulkNotes,
        }),
      }
    );

    const data: BulkResponse = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(
        data.message || "Bulk depreciation processing failed."
      );
    }

    setBulkResponse(data);
    setBulkMode(mode);

    if (mode === "SAVE") {
      setSelectedAssetIds([]);
      setBulkNotes("");
      await fetchAssets();
    }
  } catch (err) {
    setBulkError(
      err instanceof Error
        ? err.message
        : "Unable to process bulk depreciation."
    );
  } finally {
    setBulkLoading(false);
  }
}

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#241812]">
            Asset Financial Register
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Financial information and depreciation status of registered assets.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchAssets}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={loading ? "animate-spin" : ""}
          />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-3 border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">
              Unable to load financial assets
            </p>
            <p className="mt-1">{error}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Total Assets</p>
            <Wallet size={20} className="text-[#8a5a35]" />
          </div>
          <p className="mt-3 text-2xl font-bold text-[#241812]">
            {summary.totalAssets.toLocaleString()}
          </p>
        </div>

        <div className="border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Missing Settings</p>
            <AlertCircle size={20} className="text-red-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-red-700">
            {summary.missingSettings}
          </p>
        </div>

        <div className="border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Not Started</p>
            <Clock size={20} className="text-yellow-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-yellow-700">
            {summary.notStarted}
          </p>
        </div>

        <div className="border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">In Progress</p>
            <TrendingDown size={20} className="text-blue-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-blue-700">
            {summary.inProgress}
          </p>
        </div>

        <div className="border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Fully Depreciated</p>
            <CheckCircle2 size={20} className="text-green-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-green-700">
            {summary.fullyDepreciated}
          </p>
        </div>

        <div className="border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Disposed Assets</p>
            <Archive size={20} className="text-gray-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-700">
            {summary.disposed}
          </p>
        </div>
      </div>

      <div className="border border-gray-200 bg-white p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="asset-search"
              className="mb-2 block text-sm font-semibold text-gray-700"
            >
              Search Assets
            </label>

            <div className="relative">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                id="asset-search"
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search asset code, name, model, location..."
                className="w-full border border-gray-300 py-2 pl-10 pr-3 text-sm outline-none focus:border-[#8a5a35]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="status-filter"
              className="mb-2 block text-sm font-semibold text-gray-700"
            >
              Depreciation Status
            </label>

            <select
              id="status-filter"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="w-full border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#8a5a35]"
            >
              <option value="ALL">All Statuses</option>
              <option value="MISSING_SETTINGS">Missing Settings</option>
              <option value="NOT_STARTED">Not Started</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="FULLY_DEPRECIATED">Fully Depreciated</option>
              <option value="DISPOSED">Disposed</option>
            </select>
          </div>
        </div>
      </div>

           {/* BULK DEPRECIATION */}
      <div className="border border-gray-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-bold text-[#241812]">
              Bulk Depreciation
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Select assets and calculate depreciation in one batch.
            </p>
          </div>

          <span className="text-sm font-semibold text-[#8a5a35]">
            {selectedAssetIds.length} assets selected
          </span>
        </div>

        <div>
          <label
            htmlFor="bulk-notes"
            className="mb-2 block text-sm font-semibold text-gray-700"
          >
            Batch Notes (Optional)
          </label>

          <textarea
            id="bulk-notes"
            value={bulkNotes}
            onChange={(event) => setBulkNotes(event.target.value)}
            maxLength={1000}
            placeholder="Enter depreciation batch notes..."
            className="w-full border border-gray-300 p-3 text-sm outline-none focus:border-[#8a5a35]"
            rows={2}
          />
        </div>

        {bulkError && (
          <div className="border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {bulkError}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => processBulkDepreciation("PREVIEW")}
            disabled={bulkLoading || selectedAssetIds.length === 0}
            className="border border-[#8a5a35] px-4 py-2 text-sm font-semibold text-[#8a5a35] hover:bg-[#f5f1eb] disabled:opacity-40"
          >
            {bulkLoading && bulkMode === "PREVIEW"
              ? "Calculating..."
              : "Preview Depreciation"}
          </button>

          <button
            type="button"
            onClick={() => processBulkDepreciation("SAVE")}
            disabled={
              bulkLoading ||
              bulkMode !== "PREVIEW" ||
              !bulkResponse?.results?.some(
                (item) => item.status === "READY"
              )
            }
            className="bg-[#8a5a35] px-4 py-2 text-sm font-semibold text-white hover:bg-[#70472b] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {bulkLoading && bulkMode === "SAVE"
              ? "Saving..."
              : "Confirm & Save"}
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedAssetIds([]);
              setBulkResponse(null);
              setBulkError("");
              setBulkMode(null);
            }}
            disabled={bulkLoading}
            className="border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Clear Selection
          </button>
        </div>

        {bulkResponse && (
          <div className="space-y-4 border-t border-gray-200 pt-4">
            <div>
              <h3 className="font-bold text-[#241812]">
                {bulkMode === "PREVIEW"
                  ? "Depreciation Preview"
                  : "Depreciation Batch Results"}
              </h3>

              {bulkResponse.batch?.batchNumber && (
                <p className="mt-1 text-xs text-gray-500">
                  Batch Number: {bulkResponse.batch.batchNumber}
                </p>
              )}

              {bulkResponse.message && (
                <p className="mt-1 text-sm text-gray-600">
                  {bulkResponse.message}
                </p>
              )}
            </div>

            {bulkResponse.summary && (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <div className="bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">Selected Assets</p>
                  <p className="mt-1 text-xl font-bold">
                    {bulkResponse.summary.selectedAssets}
                  </p>
                </div>

                <div className="bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">Successful</p>
                  <p className="mt-1 text-xl font-bold text-green-700">
                    {bulkResponse.summary.successfulAssets}
                  </p>
                </div>

                <div className="bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">Failed</p>
                  <p className="mt-1 text-xl font-bold text-red-700">
                    {bulkResponse.summary.failedAssets}
                  </p>
                </div>

                <div className="bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">Already Updated</p>
                  <p className="mt-1 text-xl font-bold">
                    {bulkResponse.summary.alreadyUpToDateAssets ?? 0}
                  </p>
                </div>
              </div>
            )}

            {bulkResponse.summary?.currencyTotals?.map((item) => (
              <div
                key={item.currency}
                className="flex justify-between border-b border-gray-100 py-2 text-sm"
              >
                <span className="font-medium text-gray-600">
                  Total Depreciation ({item.currency})
                </span>
                <span className="font-bold text-[#8a5a35]">
                  {formatMoney(item.totalDepreciation, item.currency)}
                </span>
              </div>
            ))}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[750px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="p-3">Asset Code</th>
                    <th className="p-3">Asset Name</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Depreciation</th>
                    <th className="p-3 text-right">Final NBV</th>
                    <th className="p-3">Message</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {bulkResponse.results?.map((item) => (
                    <tr key={item.assetId}>
                      <td className="p-3 font-semibold">
                        {item.assetCode}
                      </td>
                      <td className="p-3">{item.name}</td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-1 text-xs font-semibold ${
                            item.status === "FAILED"
                              ? "bg-red-100 text-red-700"
                              : item.status === "SAVED"
                              ? "bg-green-100 text-green-700"
                              : "bg-blue-100 text-blue-700"
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        {formatMoney(
                          item.totalDepreciation ?? 0,
                          item.currency
                        )}
                      </td>
                      <td className="p-3 text-right">
                        {formatMoney(
                          item.finalBookValue ?? null,
                          item.currency
                        )}
                      </td>
                      <td className="p-3 text-xs text-gray-500">
                        {item.message}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className="overflow-hidden border border-gray-200 bg-white">
        <div className="flex flex-col gap-2 border-b border-gray-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-bold text-[#241812]">
            Registered Financial Assets
          </h2>
          <p className="text-xs text-gray-500">
            Showing {filteredAssets.length} of {assets.length} assets
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1200px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">

<tr>
  <th className="px-4 py-3">
    <input
      type="checkbox"
      checked={
        filteredAssets.length > 0 &&
        filteredAssets.every((asset) =>
          selectedAssetIds.includes(asset.id)
        )
      }
      onChange={toggleSelectAll}
      aria-label="Select all visible assets"
    />
  </th>

  <th className="px-4 py-3">Asset Code</th>
  <th className="px-4 py-3">Asset Name</th>
  <th className="px-4 py-3">Category</th>
  <th className="px-4 py-3">Location</th>
  <th className="px-4 py-3 text-right">Purchase Price</th>
  <th className="px-4 py-3 text-right">Accumulated Dep.</th>
  <th className="px-4 py-3 text-right">Net Book Value</th>
  <th className="px-4 py-3">Depreciation Status</th>
  <th className="px-4 py-3 text-right">Details</th>
</tr>
</thead>


            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-5 py-12 text-center text-gray-500">
                    Loading financial assets...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={10} className="px-5 py-12 text-center text-red-600">
                    Unable to retrieve financial assets.
                  </td>
                </tr>
              ) : filteredAssets.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-5 py-12 text-center text-gray-500">
                    {assets.length === 0
                      ? "No registered assets found."
                      : "No assets match your search or filter."}
                  </td>
                </tr>
              ) : (
                filteredAssets.map((asset) => (
                  <tr key={asset.id} className="hover:bg-gray-50">
  <td className="px-4 py-4">
    <input
      type="checkbox"
      checked={selectedAssetIds.includes(asset.id)}
      onChange={() => toggleAssetSelection(asset.id)}
      aria-label={`Select ${asset.assetCode}`}
    />
  </td>

  <td className="px-4 py-3">
  <input
    type="checkbox"
    checked={selectedAssetIds.includes(asset.id)}
    onChange={() => toggleAssetSelection(asset.id)}
  />
</td>

  <td className="whitespace-nowrap px-4 py-4 font-semibold text-[#8a5a35]">
                      {asset.assetCode}
                    </td>

                    <td className="px-4 py-4 font-medium text-[#241812]">
                      <p>{asset.name}</p>
                      {asset.model && (
                        <p className="mt-1 text-xs text-gray-500">
                          {asset.model}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-4 text-gray-600">
                      {asset.category?.name || "—"}
                    </td>

                    <td className="px-4 py-4 text-gray-600">
                      {asset.location?.name || "—"}
                    </td>

                    <td className="whitespace-nowrap px-4 py-4 text-right text-gray-700">
                      {formatMoney(asset.purchasePrice, asset.currency)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-4 text-right text-gray-700">
                      {formatMoney(
                        asset.financial.accumulatedDepreciation,
                        asset.financial.depreciationCurrency
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-4 text-right font-semibold text-[#241812]">
                      {formatMoney(
                        asset.financial.bookValue,
                        asset.financial.depreciationCurrency
                      )}
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1 text-xs font-semibold ${
                          statusStyles[asset.financial.depreciationStatus] ||
                          "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {statusIcon(asset.financial.depreciationStatus)}
                        {statusLabels[asset.financial.depreciationStatus] ||
                          asset.financial.depreciationStatus}
                      </span>
                    </td>

                    <td className="px-4 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => openAssetDetails(asset)}
                        className="inline-flex items-center gap-2 border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100"
                      >
                        <Eye size={14} />
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto bg-white">
            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-[#241812]">
                  Asset Financial Details
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  {selectedAsset.assetCode}
                </p>
              </div>

              <button
                type="button"
                onClick={closeAssetDetails}
                disabled={savingSettings}
                aria-label="Close details"
                className="p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-6 p-6">
              <section>
                <h3 className="mb-3 font-bold text-[#8a5a35]">
                  General Information
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Detail label="Asset Name" value={selectedAsset.name} />
                  <Detail label="Asset Code" value={selectedAsset.assetCode} />
                  <Detail label="Category" value={selectedAsset.category?.name} />
                  <Detail label="Department" value={selectedAsset.department?.name} />
                  <Detail label="Location" value={selectedAsset.location?.name} />
                  <Detail label="Manufacturer" value={selectedAsset.manufacturer} />
                  <Detail label="Model" value={selectedAsset.model} />
                  <Detail label="Serial Number" value={selectedAsset.serialNumber} />
                  <Detail label="Purchase Date" value={formatDate(selectedAsset.purchaseDate)} />
                  <Detail label="Condition" value={selectedAsset.condition} />
                  <Detail label="Asset Status" value={selectedAsset.status} />
                </div>
              </section>

              <section className="border-t border-gray-200 pt-5">
                <h3 className="mb-3 font-bold text-[#8a5a35]">
                  Financial Information
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Detail
                    label="Purchase Price"
                    value={formatMoney(
                      selectedAsset.purchasePrice,
                      selectedAsset.currency
                    )}
                  />
                  <Detail
                    label="Residual Value"
                    value={formatMoney(
                      selectedAsset.residualValue,
                      selectedAsset.currency
                    )}
                  />
                  <Detail
                    label="Depreciable Amount"
                    value={formatMoney(
                      selectedAsset.financial.depreciableAmount,
                      selectedAsset.currency
                    )}
                  />
                  <Detail
                    label="Accumulated Depreciation"
                    value={formatMoney(
                      selectedAsset.financial.accumulatedDepreciation,
                      selectedAsset.financial.depreciationCurrency
                    )}
                  />
                  <Detail
                    label="Monthly Depreciation"
                    value={formatMoney(
                      selectedAsset.financial.monthlyDepreciation,
                      selectedAsset.financial.depreciationCurrency
                    )}
                  />
                  <Detail
                    label="Net Book Value"
                    value={formatMoney(
                      selectedAsset.financial.bookValue,
                      selectedAsset.financial.depreciationCurrency
                    )}
                  />
                  <Detail
                    label="Latest Depreciation Period"
                    value={formatDate(
                      selectedAsset.financial.latestDepreciationPeriod
                    )}
                  />
                  <Detail
                    label="Depreciation Method"
                    value={selectedAsset.depreciationMethod}
                  />
                  <Detail
                    label="Useful Life"
                    value={
                      selectedAsset.usefulLifeMonths
                        ? `${selectedAsset.usefulLifeMonths} months`
                        : null
                    }
                  />
                  <Detail
                    label="Available for Use"
                    value={formatDate(selectedAsset.availableForUseDate)}
                  />
                  <Detail
                    label="Disposed At"
                    value={formatDate(selectedAsset.disposedAt)}
                  />
                </div>
              </section>

              <section className="border-t border-gray-200 pt-5">
                <h3 className="mb-3 font-bold text-[#8a5a35]">
                  Depreciation Status
                </h3>
                <span
                  className={`inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold ${
                    statusStyles[selectedAsset.financial.depreciationStatus] ||
                    "bg-gray-100 text-gray-700"
                  }`}
                >
                  {statusIcon(selectedAsset.financial.depreciationStatus)}
                  {statusLabels[selectedAsset.financial.depreciationStatus] ||
                    selectedAsset.financial.depreciationStatus}
                </span>
              </section>

              <section className="border-t border-gray-200 pt-5">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="font-bold text-[#8a5a35]">
                      Depreciation Configuration
                    </h3>
                    <p className="mt-1 text-xs text-gray-500">
                      Configure the settings required for depreciation.
                    </p>
                  </div>

                  {!showSettingsForm && (
                    <button
                      type="button"
                      onClick={() => openSettingsForm(selectedAsset)}
                      disabled={
                        selectedAsset.financial.depreciationStatus ===
                          "DISPOSED" ||
                        selectedAsset.financial.depreciationStatus ===
                          "FULLY_DEPRECIATED"
                      }
                      className="inline-flex items-center justify-center gap-2 border border-[#8a5a35] px-4 py-2 text-sm font-semibold text-[#8a5a35] hover:bg-[#f5f1eb] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Settings2 size={16} />
                      Configure Depreciation
                    </button>
                  )}
                </div>

                {settingsError && (
                  <div className="mb-4 flex items-start gap-2 border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    <AlertCircle size={17} className="mt-0.5 shrink-0" />
                    <span>{settingsError}</span>
                  </div>
                )}

                {settingsSuccess && (
                  <div className="mb-4 flex items-start gap-2 border border-green-200 bg-green-50 p-3 text-sm text-green-700">
                    <CheckCircle2 size={17} className="mt-0.5 shrink-0" />
                    <span>{settingsSuccess}</span>
                  </div>
                )}

                {showSettingsForm && (
                  <div className="space-y-4 border border-gray-200 bg-gray-50 p-4">
                    <div className="border-b border-gray-200 pb-3">
                      <p className="text-sm font-semibold text-[#241812]">
                        {selectedAsset.name}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        Purchase price:{" "}
                        {formatMoney(
                          selectedAsset.purchasePrice,
                          selectedAsset.currency
                        )}
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="availableForUseDate"
                        className="mb-1 block text-sm font-semibold text-gray-700"
                      >
                        Available for Use Date
                      </label>
                      <input
                        id="availableForUseDate"
                        type="date"
                        value={settings.availableForUseDate}
                        onChange={(event) =>
                          setSettings((current) => ({
                            ...current,
                            availableForUseDate: event.target.value,
                          }))
                        }
                        className="w-full border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#8a5a35]"
                        required
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="usefulLifeMonths"
                        className="mb-1 block text-sm font-semibold text-gray-700"
                      >
                        Useful Life (Months)
                      </label>
                      <input
                        id="usefulLifeMonths"
                        type="number"
                        min="1"
                        step="1"
                        value={settings.usefulLifeMonths || ""}
                        onChange={(event) =>
                          setSettings((current) => ({
                            ...current,
                            usefulLifeMonths:
                              event.target.value === ""
                                ? 0
                                : Number(event.target.value),
                          }))
                        }
                        placeholder="Enter useful life in months"
                        className="w-full border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#8a5a35]"
                        required
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="residualValue"
                        className="mb-1 block text-sm font-semibold text-gray-700"
                      >
                        Residual Value ({selectedAsset.currency})
                      </label>
                      <input
                        id="residualValue"
                        type="number"
                        min="0"
                        max={selectedAsset.purchasePrice ?? undefined}
                        step="0.01"
                        value={settings.residualValue}
                        onChange={(event) =>
                          setSettings((current) => ({
                            ...current,
                            residualValue:
                              event.target.value === ""
                                ? 0
                                : Number(event.target.value),
                          }))
                        }
                        className="w-full border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#8a5a35]"
                        required
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="depreciationMethod"
                        className="mb-1 block text-sm font-semibold text-gray-700"
                      >
                        Depreciation Method
                      </label>
                      <input
                        id="depreciationMethod"
                        type="text"
                        value="Straight Line"
                        readOnly
                        className="w-full border border-gray-300 bg-gray-100 px-3 py-2 text-sm text-gray-700"
                      />
                      <p className="mt-1 text-xs text-gray-500">
                        Straight Line is the currently supported method.
                      </p>
                    </div>

                    <div className="flex flex-col-reverse gap-2 border-t border-gray-200 pt-4 sm:flex-row sm:justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setShowSettingsForm(false);
                          setSettingsError("");
                        }}
                        disabled={savingSettings}
                        className="border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                      >
                        Cancel
                      </button>

                      <button
                        type="button"
                        onClick={saveSettings}
                        disabled={savingSettings}
                        className="inline-flex items-center justify-center gap-2 bg-[#8a5a35] px-4 py-2 text-sm font-semibold text-white hover:bg-[#70472b] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {savingSettings ? (
                          <RefreshCw size={16} className="animate-spin" />
                        ) : (
                          <Save size={16} />
                        )}
                        {savingSettings ? "Saving..." : "Save Settings"}
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </div>

            <div className="flex justify-end border-t border-gray-200 px-6 py-4">
              <button
                type="button"
                onClick={closeAssetDetails}
                disabled={savingSettings}
                className="border border-gray-300 px-5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Detail({
  label,
  value,
}: {
  label: string;
  value: string | number | null | undefined;
}) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
        {label}
      </p>
      <p className="mt-1 break-words text-sm font-medium text-[#241812]">
        {value === null || value === undefined || value === ""
          ? "—"
          : value}
      </p>
    </div>
  );
}
