
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  Eye,
  X,
  Download,
  FileSpreadsheet,
  Settings2,
  User,
  Calendar,
  Package,
} from "lucide-react";

type AuditRecord = {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  description: string | null;
  metadata: unknown;
  createdAt: string;

  asset?: {
    id: string;
    assetCode: string;
    name: string;
  } | null;

  performedByUser?: {
    id: string;
    fullName: string;
    username: string;
    role: string;
  } | null;

  performedBy?: {
    id: string;
    fullName: string;
    employeeNo: string | null;
  } | null;
};

type AuditResponse = {
  success: boolean;
  pagination: {
    page: number;
    limit: number;
    totalRecords: number;
    totalPages: number;
  };
  records: AuditRecord[];
  error?: string;
};

type MetadataObject = Record<string, unknown>;

const PAGE_SIZE = 25;

function asObject(value: unknown): MetadataObject | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  return value as MetadataObject;
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "Not specified";
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (typeof value === "number") {
    return value.toLocaleString();
  }

  if (typeof value === "string") {
    return value.replaceAll("_", " ");
  }

  return String(value);
}

function formatDateValue(value: unknown): string {
  if (!value) return "Not specified";

  const date = new Date(String(value));

  if (Number.isNaN(date.getTime())) {
    return formatValue(value);
  }

  return date.toLocaleDateString();
}

function formatCurrency(value: unknown, currency: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "Not specified";
  }

  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return formatValue(value);
  }

  return `${amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency ? String(currency) : ""}`.trim();
}

function getSettingLabel(key: string): string {
  const labels: Record<string, string> = {
    availableForUseDate: "Available for Use Date",
    usefulLifeMonths: "Useful Life",
    residualValue: "Residual Value",
    depreciationMethod: "Depreciation Method",
  };

  return labels[key] || key.replaceAll(/([A-Z])/g, " $1");
}

function formatSettingValue(key: string, value: unknown): string {
  if (key === "availableForUseDate") {
    return formatDateValue(value);
  }

  if (key === "usefulLifeMonths") {
    return value === null || value === undefined
      ? "Not specified"
      : `${formatValue(value)} months`;
  }

  if (key === "residualValue") {
    return formatCurrency(value, null);
  }

  return formatValue(value);
}

function getSettingChanges(metadata: unknown) {
  const data = asObject(metadata);

  if (!data) return [];

  const previous = asObject(data.previousSettings);
  const next = asObject(data.newSettings);

  if (!previous || !next) return [];

  const keys = [
    "availableForUseDate",
    "usefulLifeMonths",
    "residualValue",
    "depreciationMethod",
  ];

  return keys.map((key) => ({
    key,
    label: getSettingLabel(key),
    previous: formatSettingValue(key, previous[key]),
    next: formatSettingValue(key, next[key]),
  }));
}

function getDepreciationDetails(metadata: unknown) {
  const data = asObject(metadata);

  if (!data) return [];

  const fields = [
    {
      key: "batchNumber",
      label: "Batch Number",
      value: data.batchNumber,
    },
    {
      key: "periodsSaved",
      label: "Periods Saved",
      value: data.periodsSaved,
    },
    {
      key: "monthsSaved",
      label: "Months Saved",
      value: data.monthsSaved,
    },
    {
      key: "totalDepreciation",
      label: "Total Depreciation",
      value: data.totalDepreciation,
      money: true,
    },
    {
      key: "bookValue",
      label: "Book Value",
      value: data.bookValue,
      money: true,
    },
    {
      key: "currency",
      label: "Currency",
      value: data.currency,
    },
    {
      key: "source",
      label: "Source",
      value: data.source,
    },
  ];

  return fields.filter(
    (field) => field.value !== null && field.value !== undefined
  );
}

export default function FinanceAuditHistoryPage() {
  const [records, setRecords] = useState<AuditRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);

  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const [selectedRecord, setSelectedRecord] =
    useState<AuditRecord | null>(null);

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
      });

      if (search.trim()) {
        params.set("entityId", search.trim());
      }

      if (action) {
        params.set("action", action);
      }

      const response = await fetch(
        `/api/finance/audit-history?${params.toString()}`,
        { cache: "no-store" }
      );

      const data: AuditResponse = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to load audit history.");
      }

      setRecords(data.records || []);
      setTotalRecords(data.pagination.totalRecords);
      setTotalPages(data.pagination.totalPages);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load audit history."
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, action]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  async function handleExport() {
    setExporting(true);
    setError("");

    try {
      const params = new URLSearchParams();

      if (search.trim()) {
        params.set("entityId", search.trim());
      }

      if (action) {
        params.set("action", action);
      }

      const response = await fetch(
        `/api/finance/audit-history/export?${params.toString()}`,
        { cache: "no-store" }
      );

      if (!response.ok) {
        let message = "Excel export failed.";

        try {
          const data = await response.json();
          message = data.error || message;
        } catch {
          // Keep default error message.
        }

        throw new Error(message);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = `KLICL-Finance-Audit-History-${new Date()
        .toISOString()
        .slice(0, 10)}.xlsx`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Excel export failed."
      );
    } finally {
      setExporting(false);
    }
  }

  function formatDate(value: string) {
    return new Date(value).toLocaleString();
  }

  function getUserName(record: AuditRecord) {
    return (
      record.performedByUser?.fullName ||
      record.performedBy?.fullName ||
      record.performedByUser?.username ||
      "Unknown user"
    );
  }

  function getUserRole(record: AuditRecord) {
    return record.performedByUser?.role || "Employee";
  }

  function formatAction(value: string) {
    return value === "DEPRECIATION_SAVED"
      ? "Depreciation Saved"
      : value === "DEPRECIATION_SETTINGS_UPDATED"
        ? "Depreciation Settings Updated"
        : value.replaceAll("_", " ");
  }

  const selectedMetadata = selectedRecord
    ? asObject(selectedRecord.metadata)
    : null;

  const settingChanges = selectedRecord
    ? getSettingChanges(selectedRecord.metadata)
    : [];

  const depreciationDetails = selectedRecord
    ? getDepreciationDetails(selectedRecord.metadata)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#241812]">
            Finance Audit History
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Review and monitor financial asset depreciation activities.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={fetchRecords}
            disabled={loading}
            className="inline-flex items-center gap-2 border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>

          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="inline-flex items-center gap-2 bg-[#241812] px-4 py-2 text-sm font-medium text-white hover:bg-[#493225] disabled:opacity-50"
          >
            {exporting ? (
              <RefreshCw size={16} className="animate-spin" />
            ) : (
              <FileSpreadsheet size={16} />
            )}
            {exporting ? "Exporting..." : "Export Excel"}
            {!exporting && <Download size={15} />}
          </button>
        </div>
      </div>

      {error && (
        <div className="border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Total Audit Records</p>
          <p className="mt-2 text-2xl font-bold text-[#241812]">
            {totalRecords.toLocaleString()}
          </p>
        </div>

        <div className="border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Current Page</p>
          <p className="mt-2 text-2xl font-bold text-[#241812]">
            {totalPages === 0 ? 0 : page} / {totalPages}
          </p>
        </div>

        <div className="border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Records Displayed</p>
          <p className="mt-2 text-2xl font-bold text-[#241812]">
            {records.length}
          </p>
        </div>
      </div>

      <div className="border border-gray-200 bg-white p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <label
              htmlFor="asset-search"
              className="mb-2 block text-sm font-medium text-gray-700"
            >
              Search by Asset ID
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
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Enter asset ID..."
                className="w-full border border-gray-300 py-2 pl-10 pr-3 text-sm outline-none focus:border-[#8a5a35]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="action-filter"
              className="mb-2 block text-sm font-medium text-gray-700"
            >
              Filter by Action
            </label>

            <select
              id="action-filter"
              value={action}
              onChange={(event) => {
                setAction(event.target.value);
                setPage(1);
              }}
              className="w-full border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#8a5a35]"
            >
              <option value="">All Actions</option>
              <option value="DEPRECIATION_SAVED">
                Depreciation Saved
              </option>
              <option value="DEPRECIATION_SETTINGS_UPDATED">
                Depreciation Settings Updated
              </option>
            </select>
          </div>
        </div>
      </div>

      <div className="overflow-hidden border border-gray-200 bg-white">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
          <h2 className="font-semibold text-[#241812]">
            Audit Records
          </h2>
          <span className="text-xs text-gray-500">
            Latest activities first
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-5 py-3">Date & Time</th>
                <th className="px-5 py-3">Action</th>
                <th className="px-5 py-3">Asset Information</th>
                <th className="px-5 py-3">Performed By</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3 text-right">Details</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-gray-500"
                  >
                    Loading audit records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-gray-500"
                  >
                    No audit records found.
                  </td>
                </tr>
              ) : (
                records.map((record) => (
                  <tr key={record.id} className="hover:bg-gray-50">
                    <td className="whitespace-nowrap px-5 py-4 text-gray-600">
                      {formatDate(record.createdAt)}
                    </td>

                    <td className="px-5 py-4 font-medium text-[#241812]">
                      {formatAction(record.action)}
                    </td>

                    <td className="px-5 py-4">
                      <p className="font-medium text-[#241812]">
                        {record.asset?.assetCode || record.entityId || "—"}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        {record.asset?.name || "Asset details unavailable"}
                      </p>
                    </td>

                    <td className="px-5 py-4 text-gray-600">
                      {getUserName(record)}
                    </td>

                    <td className="px-5 py-4 text-gray-600">
                      {getUserRole(record).replaceAll("_", " ")}
                    </td>

                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedRecord(record)}
                        className="inline-flex items-center gap-2 border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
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

        <div className="flex flex-col gap-3 border-t border-gray-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-gray-500">
            Showing {records.length} of {totalRecords} records
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1 || loading}
              className="inline-flex items-center gap-1 border border-gray-300 px-3 py-2 text-sm disabled:opacity-40"
            >
              <ChevronLeft size={16} />
              Previous
            </button>

            <span className="px-2 text-sm text-gray-600">
              Page {totalPages === 0 ? 0 : page} of {totalPages}
            </span>

            <button
              type="button"
              onClick={() =>
                setPage((current) => Math.min(totalPages, current + 1))
              }
              disabled={page >= totalPages || loading}
              className="inline-flex items-center gap-1 border border-gray-300 px-3 py-2 text-sm disabled:opacity-40"
            >
              Next
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto border border-gray-200 bg-white">
            <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
              <div>
                <h2 className="font-semibold text-[#241812]">
                  Audit Record Details
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Record ID: {selectedRecord.id}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="p-2 text-gray-500 hover:bg-gray-100"
                aria-label="Close details"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-6 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="border border-gray-200 p-4">
                  <div className="flex items-center gap-2 text-xs font-medium uppercase text-gray-500">
                    <Settings2 size={15} />
                    Action
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#241812]">
                    {formatAction(selectedRecord.action)}
                  </p>
                </div>

                <div className="border border-gray-200 p-4">
                  <div className="flex items-center gap-2 text-xs font-medium uppercase text-gray-500">
                    <Package size={15} />
                    Asset Information
                  </div>
                  <p className="mt-2 break-all text-sm font-semibold text-[#241812]">
                    {selectedRecord.asset?.assetCode ||
                      selectedRecord.entityId ||
                      "—"}
                  </p>
                  <p className="mt-1 text-sm text-gray-600">
                    {selectedRecord.asset?.name ||
                      "Asset details unavailable"}
                  </p>
                </div>

                <div className="border border-gray-200 p-4">
                  <div className="flex items-center gap-2 text-xs font-medium uppercase text-gray-500">
                    <User size={15} />
                    Performed By
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#241812]">
                    {getUserName(selectedRecord)}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    {getUserRole(selectedRecord).replaceAll("_", " ")}
                  </p>
                </div>

                <div className="border border-gray-200 p-4">
                  <div className="flex items-center gap-2 text-xs font-medium uppercase text-gray-500">
                    <Calendar size={15} />
                    Date & Time
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#241812]">
                    {formatDate(selectedRecord.createdAt)}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium uppercase text-gray-500">
                  Description
                </p>
                <p className="mt-2 border border-gray-200 bg-gray-50 p-4 text-sm text-gray-800">
                  {selectedRecord.description || "No description available."}
                </p>
              </div>

              {selectedRecord.action === "DEPRECIATION_SETTINGS_UPDATED" && (
                <section className="space-y-3">
                  <div>
                    <h3 className="font-semibold text-[#241812]">
                      Depreciation Settings Changes
                    </h3>
                    <p className="mt-1 text-xs text-gray-500">
                      Comparison of the previous and updated settings.
                    </p>
                  </div>

                  {settingChanges.length > 0 ? (
                    <div className="overflow-x-auto border border-gray-200">
                      <table className="w-full min-w-[520px] text-left text-sm">
                        <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                          <tr>
                            <th className="px-4 py-3">Setting</th>
                            <th className="px-4 py-3">Previous Value</th>
                            <th className="px-4 py-3">New Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {settingChanges.map((change) => (
                            <tr key={change.key}>
                              <td className="px-4 py-3 font-medium text-[#241812]">
                                {change.label}
                              </td>
                              <td className="px-4 py-3 text-gray-600">
                                {change.previous}
                              </td>
                              <td className="px-4 py-3 font-medium text-[#8a5a35]">
                                {change.next}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="border border-gray-200 bg-gray-50 p-4 text-sm text-gray-500">
                      Previous and new settings are not available in this audit record.
                    </p>
                  )}
                </section>
              )}

              {selectedRecord.action === "DEPRECIATION_SAVED" && (
                <section className="space-y-3">
                  <div>
                    <h3 className="font-semibold text-[#241812]">
                      Depreciation Transaction Details
                    </h3>
                    <p className="mt-1 text-xs text-gray-500">
                      Information recorded when depreciation was saved.
                    </p>
                  </div>

                  {depreciationDetails.length > 0 ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {depreciationDetails.map((item) => {
                        const currency = selectedMetadata?.currency;

                        return (
                          <div
                            key={item.key}
                            className="border border-gray-200 p-4"
                          >
                            <p className="text-xs text-gray-500">
                              {item.label}
                            </p>
                            <p className="mt-2 break-words text-sm font-semibold text-[#241812]">
                              {item.money
                                ? formatCurrency(item.value, currency)
                                : formatValue(item.value)}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="border border-gray-200 bg-gray-50 p-4 text-sm text-gray-500">
                      Depreciation transaction details are not available.
                    </p>
                  )}
                </section>
              )}

              <details className="border border-gray-200">
                <summary className="cursor-pointer bg-gray-50 px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-100">
                  Technical Metadata (JSON)
                </summary>
                <pre className="max-h-64 overflow-auto p-4 text-xs text-gray-700">
                  {selectedRecord.metadata
                    ? JSON.stringify(selectedRecord.metadata, null, 2)
                    : "No metadata available."}
                </pre>
              </details>
            </div>

            <div className="flex justify-end border-t border-gray-200 px-5 py-4">
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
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
