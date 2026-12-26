
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type DepreciationStatus =
  | "DISPOSED"
  | "MISSING_SETTINGS"
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "FULLY_DEPRECIATED";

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
  category: { id: string; name: string; code: string } | null;
  department: { id: string; name: string; code: string } | null;
  location: { id: string; name: string; code: string } | null;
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

type ResultStatus =
  | "READY"
  | "SAVED"
  | "ALREADY_UP_TO_DATE"
  | "FAILED";

type AssetResult = {
  assetId: string;
  assetCode: string;
  name: string;
  currency: string;
  success: boolean;
  status: ResultStatus;
  message: string;
  records?: {
    period: string;
    depreciationAmount: number;
    accumulatedDepreciation: number;
    bookValue: number;
  }[];
  totalDepreciation?: number;
  finalBookValue?: number;
};

type CurrencyTotal = {
  currency: string;
  totalDepreciation: number;
};

type BulkResponse = {
  success: boolean;
  mode?: "PREVIEW" | "SAVE";
  message?: string;
  summary?: {
    selectedAssets: number;
    successfulAssets: number;
    failedAssets: number;
    alreadyUpToDateAssets?: number;
    savedAssets?: number;
    currencyTotals?: CurrencyTotal[];
  };
  batch?: {
    id: string;
    batchNumber: string;
    status: string;
    totalAssets: number;
    successfulAssets: number;
    failedAssets: number;
  };
  currencyTotals?: CurrencyTotal[];
  results?: AssetResult[];
};

const formatMoney = (
  value: number | null | undefined,
  currency = "TZS"
) => {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(value ?? 0));
  } catch {
    return `${currency} ${Number(value ?? 0).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
};

const formatDate = (value: string | null | undefined) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const statusLabel = (status: DepreciationStatus) => {
  const labels: Record<DepreciationStatus, string> = {
    DISPOSED: "Disposed",
    MISSING_SETTINGS: "Missing settings",
    NOT_STARTED: "Not started",
    IN_PROGRESS: "In progress",
    FULLY_DEPRECIATED: "Fully depreciated",
  };

  return labels[status] ?? status;
};

const statusColor = (status: DepreciationStatus) => {
  switch (status) {
    case "DISPOSED":
      return "bg-red-100 text-red-700";
    case "MISSING_SETTINGS":
      return "bg-orange-100 text-orange-700";
    case "NOT_STARTED":
      return "bg-blue-100 text-blue-700";
    case "IN_PROGRESS":
      return "bg-green-100 text-green-700";
    case "FULLY_DEPRECIATED":
      return "bg-gray-200 text-gray-700";
    default:
      return "bg-gray-100 text-gray-700";
  }
};

const resultStatusLabel = (status: ResultStatus) => {
  switch (status) {
    case "READY":
      return "READY";
    case "SAVED":
      return "SAVED";
    case "ALREADY_UP_TO_DATE":
      return "ALREADY UP TO DATE";
    case "FAILED":
      return "FAILED";
    default:
      return status;
  }
};

const resultStatusColor = (status: ResultStatus) => {
  switch (status) {
    case "READY":
      return "bg-blue-100 text-blue-700";
    case "SAVED":
      return "bg-green-100 text-green-700";
    case "ALREADY_UP_TO_DATE":
      return "bg-gray-200 text-gray-700";
    case "FAILED":
      return "bg-red-100 text-red-700";
    default:
      return "bg-gray-100 text-gray-700";
  }
};

export default function BulkDepreciationPage() {
  const [assets, setAssets] = useState<FinancialAsset[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [notes, setNotes] = useState("");

  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");

  const [preview, setPreview] = useState<BulkResponse | null>(null);
  const [saveResult, setSaveResult] = useState<BulkResponse | null>(null);
  const [previewSelectionKey, setPreviewSelectionKey] = useState("");

  const loadAssets = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/finance/assets", {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Failed to load financial assets."
        );
      }

      setAssets(data.assets ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load assets."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  const filteredAssets = useMemo(() => {
    const term = search.trim().toLowerCase();

    return assets.filter((asset) => {
      const matchesSearch =
        !term ||
        asset.assetCode.toLowerCase().includes(term) ||
        asset.name.toLowerCase().includes(term) ||
        (asset.model ?? "").toLowerCase().includes(term) ||
        (asset.serialNumber ?? "").toLowerCase().includes(term) ||
        (asset.category?.name ?? "").toLowerCase().includes(term) ||
        (asset.location?.name ?? "").toLowerCase().includes(term);

      const matchesStatus =
        statusFilter === "ALL" ||
        asset.financial.depreciationStatus === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [assets, search, statusFilter]);

  // Disposed assets are eligible if their settings are complete.
  // The backend calculator limits their depreciation to the disposal month.
  const eligibleAssets = useMemo(
    () =>
      filteredAssets.filter(
        (asset) =>
          asset.financial.depreciationStatus !== "MISSING_SETTINGS" &&
          asset.financial.depreciationStatus !== "FULLY_DEPRECIATED"
      ),
    [filteredAssets]
  );

  const selectedCount = selectedIds.length;

  const selectedAssets = useMemo(
    () => assets.filter((asset) => selectedIds.includes(asset.id)),
    [assets, selectedIds]
  );

  const allVisibleSelected =
    eligibleAssets.length > 0 &&
    eligibleAssets.every((asset) => selectedIds.includes(asset.id));

  const readyCount =
    preview?.results?.filter((item) => item.status === "READY").length ?? 0;

  const previewAlreadyUpToDateCount =
    preview?.results?.filter(
      (item) => item.status === "ALREADY_UP_TO_DATE"
    ).length ?? 0;

  const previewFailedCount =
    preview?.results?.filter((item) => item.status === "FAILED").length ?? 0;

  const savedCount =
    saveResult?.results?.filter((item) => item.status === "SAVED").length ?? 0;

  const saveAlreadyUpToDateCount =
    saveResult?.results?.filter(
      (item) => item.status === "ALREADY_UP_TO_DATE"
    ).length ?? 0;

  const saveFailedCount =
    saveResult?.results?.filter((item) => item.status === "FAILED").length ?? 0;

  // The preview is valid only for the exact selected asset list and notes.
  const currentSelectionKey = useMemo(
    () =>
      JSON.stringify({
        ids: [...selectedIds].sort(),
        notes,
      }),
    [selectedIds, notes]
  );

  const previewIsCurrent =
    Boolean(preview) && previewSelectionKey === currentSelectionKey;

  function invalidateResults() {
    setPreview(null);
    setSaveResult(null);
    setPreviewSelectionKey("");
  }

  function toggleAsset(assetId: string) {
    setSelectedIds((current) =>
      current.includes(assetId)
        ? current.filter((id) => id !== assetId)
        : [...current, assetId]
    );

    invalidateResults();
    setError("");
  }

  function toggleVisibleAssets() {
    const visibleIds = eligibleAssets.map((asset) => asset.id);

    if (allVisibleSelected) {
      setSelectedIds((current) =>
        current.filter((id) => !visibleIds.includes(id))
      );
    } else {
      setSelectedIds((current) =>
        Array.from(new Set([...current, ...visibleIds]))
      );
    }

    invalidateResults();
    setError("");
  }

  function clearSelection() {
    setSelectedIds([]);
    invalidateResults();
    setError("");
  }

  async function processBulk(mode: "PREVIEW" | "SAVE") {
    if (selectedIds.length === 0) {
      setError("Please select at least one asset.");
      return;
    }

    if (mode === "SAVE" && (!preview || !previewIsCurrent)) {
      setError("Please run a new preview for the current selection before saving.");
      return;
    }

    if (
      mode === "SAVE" &&
      !window.confirm(
        `Are you sure you want to save depreciation for ${selectedIds.length} selected assets?`
      )
    ) {
      return;
    }

    try {
      setProcessing(true);
      setError("");

      if (mode === "PREVIEW") {
        setSaveResult(null);
      }

      const response = await fetch("/api/finance/depreciation/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          mode,
          assetIds: selectedIds,
          notes,
        }),
      });

      const data: BulkResponse = await response.json();

      if (!response.ok || !data.success) {
        if (mode === "PREVIEW") {
          setPreview(data);
          setPreviewSelectionKey(currentSelectionKey);
        }

        throw new Error(data.message || "Bulk depreciation failed.");
      }

      if (mode === "PREVIEW") {
        setPreview(data);
        setPreviewSelectionKey(currentSelectionKey);
      } else {
        setSaveResult(data);
        setPreview(null);
        setPreviewSelectionKey("");
        await loadAssets();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred."
      );
    } finally {
      setProcessing(false);
    }
  }

  function startNewBatch() {
    setSelectedIds([]);
    setNotes("");
    setPreview(null);
    setSaveResult(null);
    setPreviewSelectionKey("");
    setError("");
    loadAssets();
  }

  const previewResults = preview?.results ?? [];
  const saveResults = saveResult?.results ?? [];

  return (
    <div className="min-h-screen bg-[#f5f1eb] p-4 text-[#241812] md:p-7">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* HEADER */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#8a5a35]">
              Finance Management
            </p>

            <h1 className="mt-2 text-2xl font-bold md:text-3xl">
              Bulk Depreciation
            </h1>

            <p className="mt-2 text-sm text-gray-600">
              Select multiple assets, preview depreciation and save them
              together in one batch.
            </p>
          </div>

          <button
            onClick={loadAssets}
            disabled={loading || processing}
            className="border border-[#8a5a35] px-5 py-3 text-sm font-semibold text-[#8a5a35] hover:bg-[#8a5a35] hover:text-white disabled:opacity-50"
          >
            ↻ Refresh Assets
          </button>
        </div>

        {/* SUMMARY CARDS */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="border border-[#e3d8cb] bg-white p-5">
            <p className="text-sm text-gray-500">Total Assets</p>
            <p className="mt-2 text-3xl font-bold">{assets.length}</p>
          </div>

          <div className="border border-[#e3d8cb] bg-white p-5">
            <p className="text-sm text-gray-500">Eligible in Current View</p>
            <p className="mt-2 text-3xl font-bold">
              {eligibleAssets.length}
            </p>
          </div>

          <div className="border border-[#e3d8cb] bg-white p-5">
            <p className="text-sm text-gray-500">Selected Assets</p>
            <p className="mt-2 text-3xl font-bold text-[#8a5a35]">
              {selectedCount}
            </p>
          </div>

          <div className="border border-[#e3d8cb] bg-white p-5">
            <p className="text-sm text-gray-500">Ready in Preview</p>
            <p className="mt-2 text-3xl font-bold text-green-700">
              {readyCount}
            </p>
          </div>
        </div>

        {/* ERROR */}
        {error && (
          <div className="border border-red-300 bg-red-50 p-4 text-sm text-red-700">
            <div className="flex items-start justify-between gap-3">
              <p>{error}</p>
              <button
                onClick={() => setError("")}
                className="font-bold"
                aria-label="Dismiss error"
              >
                ×
              </button>
            </div>
          </div>
        )}

        {/* SELECTION AND FILTERS */}
        <section className="border border-[#e3d8cb] bg-white">
          <div className="flex flex-col gap-4 border-b border-[#eee5dc] p-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-bold">Select Assets</h2>
              <p className="mt-1 text-sm text-gray-500">
                Disposed assets can be selected if depreciation settings are
                complete. Depreciation will stop at the disposal month.
                Missing-settings and fully depreciated assets cannot be selected.
              </p>
            </div>

            <button
              onClick={clearSelection}
              disabled={selectedCount === 0 || processing}
              className="border border-gray-300 px-4 py-2 text-sm font-semibold hover:bg-gray-100 disabled:opacity-40"
            >
              Clear Selection
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 p-5 md:grid-cols-3">
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                invalidateResults();
              }}
              placeholder="Search code, name, model, serial..."
              className="w-full border border-gray-300 px-4 py-3 text-sm outline-none focus:border-[#8a5a35]"
            />

            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                invalidateResults();
              }}
              className="w-full border border-gray-300 px-4 py-3 text-sm outline-none focus:border-[#8a5a35]"
            >
              <option value="ALL">All Depreciation Statuses</option>
              <option value="NOT_STARTED">Not Started</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="MISSING_SETTINGS">Missing Settings</option>
              <option value="FULLY_DEPRECIATED">Fully Depreciated</option>
              <option value="DISPOSED">Disposed</option>
            </select>

            <div className="flex items-center border border-gray-200 px-4 py-3 text-sm">
              <span className="text-gray-500">Visible assets:</span>
              <strong className="ml-2">{filteredAssets.length}</strong>
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-gray-500">
              Loading financial assets...
            </div>
          ) : assets.length === 0 ? (
            <div className="p-12 text-center">
              <p className="font-semibold">No financial assets found.</p>
              <p className="mt-2 text-sm text-gray-500">
                Assets will appear here once they are available in the
                financial register.
              </p>
            </div>
          ) : filteredAssets.length === 0 ? (
            <div className="p-10 text-center text-sm text-gray-500">
              No assets match your search or filter.
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-3 border-y border-gray-200 bg-gray-50 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleVisibleAssets}
                    disabled={processing || eligibleAssets.length === 0}
                    className="h-4 w-4 accent-[#8a5a35]"
                  />
                  Select all eligible assets in this view
                </label>

                <span className="text-xs text-gray-500">
                  {eligibleAssets.length} eligible assets
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[1150px] text-left text-sm">
                  <thead className="bg-[#f8f5f1] text-xs uppercase text-gray-600">
                    <tr>
                      <th className="px-5 py-4">Select</th>
                      <th className="px-5 py-4">Asset Code</th>
                      <th className="px-5 py-4">Asset Name</th>
                      <th className="px-5 py-4">Category</th>
                      <th className="px-5 py-4">Location</th>
                      <th className="px-5 py-4">Purchase Price</th>
                      <th className="px-5 py-4">Book Value</th>
                      <th className="px-5 py-4">Disposal Date</th>
                      <th className="px-5 py-4">Status</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredAssets.map((asset) => {
                      const status = asset.financial.depreciationStatus;

                      const disabled =
                        status === "MISSING_SETTINGS" ||
                        status === "FULLY_DEPRECIATED";

                      return (
                        <tr
                          key={asset.id}
                          className="border-t border-gray-100 hover:bg-[#fcfaf8]"
                        >
                          <td className="px-5 py-4">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(asset.id)}
                              disabled={disabled || processing}
                              onChange={() => toggleAsset(asset.id)}
                              className="h-4 w-4 accent-[#8a5a35] disabled:opacity-30"
                            />
                          </td>

                          <td className="px-5 py-4 font-semibold">
                            {asset.assetCode}
                          </td>

                          <td className="px-5 py-4">
                            <p className="font-medium">{asset.name}</p>
                            <p className="mt-1 text-xs text-gray-500">
                              {asset.model || asset.serialNumber || "—"}
                            </p>
                          </td>

                          <td className="px-5 py-4">
                            {asset.category?.name ?? "—"}
                          </td>

                          <td className="px-5 py-4">
                            {asset.location?.name ?? "—"}
                          </td>

                          <td className="px-5 py-4">
                            {formatMoney(asset.purchasePrice, asset.currency)}
                          </td>

                          <td className="px-5 py-4">
                            {formatMoney(
                              asset.financial.bookValue ??
                                asset.purchasePrice,
                              asset.currency
                            )}
                          </td>

                          <td className="px-5 py-4">
                            {asset.disposedAt ? (
                              <span className="font-medium text-red-700">
                                {formatDate(asset.disposedAt)}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>

                          <td className="px-5 py-4">
                            <span
                              className={`inline-block whitespace-nowrap px-3 py-1 text-xs font-semibold ${statusColor(status)}`}
                            >
                              {statusLabel(status)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        {/* BATCH INFORMATION */}
        <section className="border border-[#e3d8cb] bg-white p-5">
          <div>
            <h2 className="text-lg font-bold">Batch Information</h2>
            <p className="mt-1 text-sm text-gray-500">
              Selected assets: {selectedCount}
            </p>
          </div>

          <div className="mt-5">
            <label
              htmlFor="batchNotes"
              className="mb-2 block text-sm font-semibold"
            >
              Batch Notes (Optional)
            </label>

            <textarea
              id="batchNotes"
              rows={3}
              value={notes}
              onChange={(event) => {
                setNotes(event.target.value);
                invalidateResults();
              }}
              maxLength={1000}
              placeholder="Enter notes about this depreciation batch..."
              className="w-full border border-gray-300 p-3 text-sm outline-none focus:border-[#8a5a35]"
            />

            <p className="mt-1 text-right text-xs text-gray-400">
              {notes.length}/1000
            </p>
          </div>

          {selectedAssets.length > 0 && (
            <div className="mt-4 border border-gray-200">
              <div className="border-b border-gray-200 bg-gray-50 px-4 py-3 text-sm font-semibold">
                Selected Assets
              </div>

              <div className="max-h-52 divide-y divide-gray-100 overflow-y-auto">
                {selectedAssets.map((asset) => (
                  <div
                    key={asset.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold">{asset.assetCode}</p>
                      <p className="text-xs text-gray-500">{asset.name}</p>
                      {asset.disposedAt && (
                        <p className="mt-1 text-xs font-medium text-red-700">
                          Disposed: {formatDate(asset.disposedAt)}
                        </p>
                      )}
                    </div>

                    <button
                      onClick={() => toggleAsset(asset.id)}
                      disabled={processing}
                      className="text-xs font-semibold text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button
              onClick={() => processBulk("PREVIEW")}
              disabled={processing || loading || selectedCount === 0}
              className="bg-[#8a5a35] px-6 py-3 text-sm font-bold text-white hover:bg-[#704629] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {processing ? "Processing..." : "Preview Depreciation"}
            </button>

            <button
              onClick={() => processBulk("SAVE")}
              disabled={
                processing ||
                !preview ||
                !previewIsCurrent ||
                readyCount === 0
              }
              className="bg-green-700 px-6 py-3 text-sm font-bold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {processing ? "Processing..." : "Save Bulk Depreciation"}
            </button>
          </div>

          <p className="mt-3 text-xs text-gray-500">
            Preview does not save any records. Saving is performed by the
            server after checking your Finance permissions.
          </p>

          {selectedAssets.some((asset) => asset.disposedAt) && (
            <p className="mt-3 border-l-4 border-red-500 bg-red-50 p-3 text-sm text-red-800">
              Disposed assets are included only up to their disposal month.
              No depreciation is calculated for months after disposal.
            </p>
          )}
        </section>

        {/* PREVIEW RESULTS */}
        {preview && (
          <section className="border border-[#e3d8cb] bg-white p-5">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#8a5a35]">
                  Review Before Saving
                </p>
                <h2 className="mt-1 text-xl font-bold">
                  Depreciation Preview
                </h2>
                {!previewIsCurrent && (
                  <p className="mt-2 text-sm font-semibold text-red-700">
                    Selection or batch notes have changed. Run preview again.
                  </p>
                )}
              </div>

              <span className="bg-blue-100 px-3 py-2 text-xs font-bold text-blue-700">
                PREVIEW ONLY
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="bg-gray-50 p-4">
                <p className="text-sm text-gray-500">Selected</p>
                <p className="mt-2 text-2xl font-bold">
                  {preview.summary?.selectedAssets ?? 0}
                </p>
              </div>

              <div className="bg-blue-50 p-4">
                <p className="text-sm text-blue-700">Ready</p>
                <p className="mt-2 text-2xl font-bold text-blue-800">
                  {readyCount}
                </p>
              </div>

              <div className="bg-gray-100 p-4">
                <p className="text-sm text-gray-700">Already Up to Date</p>
                <p className="mt-2 text-2xl font-bold text-gray-800">
                  {previewAlreadyUpToDateCount}
                </p>
              </div>

              <div className="bg-red-50 p-4">
                <p className="text-sm text-red-700">Failed</p>
                <p className="mt-2 text-2xl font-bold text-red-800">
                  {previewFailedCount}
                </p>
              </div>
            </div>

            <h3 className="mt-6 font-bold">
              Depreciation Totals by Currency
            </h3>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(preview.summary?.currencyTotals ?? []).map((item) => (
                <div
                  key={item.currency}
                  className="border border-gray-200 p-4"
                >
                  <p className="text-xs font-semibold text-gray-500">
                    {item.currency}
                  </p>
                  <p className="mt-2 text-xl font-bold">
                    {formatMoney(item.totalDepreciation, item.currency)}
                  </p>
                </div>
              ))}
            </div>

            <h3 className="mt-6 font-bold">Asset Results</h3>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-3">Asset</th>
                    <th className="px-4 py-3">Result</th>
                    <th className="px-4 py-3">Periods</th>
                    <th className="px-4 py-3">Depreciation</th>
                    <th className="px-4 py-3">Final Book Value</th>
                    <th className="px-4 py-3">Message</th>
                  </tr>
                </thead>

                <tbody>
                  {previewResults.map((item) => (
                    <tr
                      key={item.assetId}
                      className="border-t border-gray-100"
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold">{item.assetCode}</p>
                        <p className="text-xs text-gray-500">{item.name}</p>
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`whitespace-nowrap px-2 py-1 text-xs font-bold ${resultStatusColor(item.status)}`}
                        >
                          {resultStatusLabel(item.status)}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        {item.records?.length ?? 0}
                      </td>

                      <td className="px-4 py-3">
                        {item.status === "FAILED"
                          ? "—"
                          : formatMoney(
                              item.totalDepreciation,
                              item.currency
                            )}
                      </td>

                      <td className="px-4 py-3">
                        {item.finalBookValue !== undefined
                          ? formatMoney(
                              item.finalBookValue,
                              item.currency
                            )
                          : "—"}
                      </td>

                      <td className="max-w-xs px-4 py-3 text-xs text-gray-600">
                        {item.message}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {readyCount > 0 && previewIsCurrent && (
              <p className="mt-4 border-l-4 border-green-600 bg-green-50 p-3 text-sm text-green-800">
                {readyCount} asset(s) are ready. Review the results, then use
                Save Bulk Depreciation to continue.
              </p>
            )}

            {previewAlreadyUpToDateCount > 0 && (
              <p className="mt-3 text-sm text-gray-600">
                {previewAlreadyUpToDateCount} asset(s) already have all
                available depreciation periods recorded.
              </p>
            )}
          </section>
        )}

        {/* SAVE RESULTS */}
        {saveResult && (
          <section className="border border-green-300 bg-white p-5">
            <div className="border-b border-gray-200 pb-4">
              <p className="text-xs font-bold uppercase tracking-wider text-green-700">
                Batch Processing Complete
              </p>

              <h2 className="mt-1 text-xl font-bold">
                Bulk Depreciation Results
              </h2>

              <p className="mt-2 text-sm text-gray-600">
                {saveResult.message}
              </p>
            </div>

            {saveResult.batch && (
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="bg-gray-50 p-4">
                  <p className="text-xs text-gray-500">Batch Number</p>
                  <p className="mt-2 break-all font-bold">
                    {saveResult.batch.batchNumber}
                  </p>
                </div>

                <div className="bg-gray-50 p-4">
                  <p className="text-xs text-gray-500">Batch Status</p>
                  <p className="mt-2 font-bold">
                    {saveResult.batch.status}
                  </p>
                </div>

                <div className="bg-green-50 p-4">
                  <p className="text-xs text-green-700">Saved Assets</p>
                  <p className="mt-2 text-2xl font-bold text-green-800">
                    {savedCount}
                  </p>
                </div>

                <div className="bg-red-50 p-4">
                  <p className="text-xs text-red-700">Failed Assets</p>
                  <p className="mt-2 text-2xl font-bold text-red-800">
                    {saveFailedCount}
                  </p>
                </div>
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="bg-gray-100 p-4">
                <p className="text-sm text-gray-600">Already Up to Date</p>
                <p className="mt-2 text-2xl font-bold">
                  {saveAlreadyUpToDateCount}
                </p>
              </div>

              <div className="bg-gray-50 p-4">
                <p className="text-sm text-gray-600">Successful Assets</p>
                <p className="mt-2 text-2xl font-bold">
                  {saveResult.summary?.successfulAssets ?? 0}
                </p>
              </div>
            </div>

            <h3 className="mt-6 font-bold">
              Saved Depreciation Totals by Currency
            </h3>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(saveResult.currencyTotals ?? []).map((item) => (
                <div
                  key={item.currency}
                  className="border border-gray-200 p-4"
                >
                  <p className="text-xs font-semibold text-gray-500">
                    {item.currency}
                  </p>
                  <p className="mt-2 text-xl font-bold">
                    {formatMoney(item.totalDepreciation, item.currency)}
                  </p>
                </div>
              ))}
            </div>

            <h3 className="mt-6 font-bold">Individual Asset Results</h3>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[750px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-3">Asset</th>
                    <th className="px-4 py-3">Result</th>
                    <th className="px-4 py-3">Periods</th>
                    <th className="px-4 py-3">Depreciation</th>
                    <th className="px-4 py-3">Message</th>
                  </tr>
                </thead>

                <tbody>
                  {saveResults.map((item) => (
                    <tr
                      key={item.assetId}
                      className="border-t border-gray-100"
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold">{item.assetCode}</p>
                        <p className="text-xs text-gray-500">{item.name}</p>
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`whitespace-nowrap px-2 py-1 text-xs font-bold ${resultStatusColor(item.status)}`}
                        >
                          {resultStatusLabel(item.status)}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        {item.records?.length ?? 0}
                      </td>

                      <td className="px-4 py-3">
                        {item.status === "FAILED"
                          ? "—"
                          : formatMoney(
                              item.totalDepreciation,
                              item.currency
                            )}
                      </td>

                      <td className="px-4 py-3 text-xs text-gray-600">
                        {item.message}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              onClick={startNewBatch}
              className="mt-6 bg-[#8a5a35] px-6 py-3 text-sm font-bold text-white hover:bg-[#704629]"
            >
              Start New Batch
            </button>
          </section>
        )}
      </div>
    </div>
  );
}
