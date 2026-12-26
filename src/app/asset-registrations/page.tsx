
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  RefreshCw,
  ClipboardList,
  CheckCircle2,
  Clock,
  XCircle,
  RotateCcw,
  Eye,
} from "lucide-react";

type Registration = {
  id: string;
  proposedAssetCode: string | null;
  name: string;
  manufacturer: string | null;
  model: string | null;
  serialNumber: string | null;
  condition: string;
  purchasePrice: string | number | null;
  currency: string;
  purchaseDate: string | null;
  warrantyUntil: string | null;
  approvalStatus: string;
  reviewNotes: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  category: {
    id: string;
    name: string;
    code: string;
    isActive: boolean;
    headCustodianId: string | null;
  };
  department: {
    id: string;
    name: string;
  } | null;
  location: {
    id: string;
    name: string;
    code: string;
  } | null;
  submittedBy: {
    id: string;
    username: string;
    fullName: string;
    employee: {
      employeeNo: string;
      jobTitle: string | null;
    } | null;
  };
  reviewedBy: {
    id: string;
    username: string;
    fullName: string;
  } | null;
  approvedAsset: {
    id: string;
    assetCode: string;
    name: string;
  } | null;
};

type ApiResponse = {
  success: boolean;
  message?: string;
  total?: number;
  requests?: Registration[];
};

const statusOptions = [
  "ALL",
  "PENDING",
  "APPROVED",
  "REJECTED",
  "RETURNED",
];

function dateLabel(value: string | null) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function statusStyle(status: string) {
  switch (status) {
    case "APPROVED":
      return "bg-green-50 text-green-700 border-green-200";
    case "REJECTED":
      return "bg-red-50 text-red-700 border-red-200";
    case "RETURNED":
      return "bg-orange-50 text-orange-700 border-orange-200";
    default:
      return "bg-amber-50 text-amber-700 border-amber-200";
  }
}

function statusLabel(status: string) {
  switch (status) {
    case "APPROVED":
      return "Approved";
    case "REJECTED":
      return "Rejected";
    case "RETURNED":
      return "Returned";
    case "PENDING":
      return "Pending Review";
    default:
      return status;
  }
}

export default function AllAssetRegistrationsPage() {
  const [requests, setRequests] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selected, setSelected] = useState<Registration | null>(null);

  const loadRequests = useCallback(async (showRefresh = false) => {
    try {
      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await fetch("/api/asset-registration/all", {
        method: "GET",
        cache: "no-store",
      });

      const data = (await response.json()) as ApiResponse;

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to load registrations.");
      }

      setRequests(data.requests || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const filteredRequests = useMemo(() => {
    const term = search.trim().toLowerCase();

    return requests.filter((item) => {
      const matchesStatus =
        statusFilter === "ALL" ||
        item.approvalStatus === statusFilter;

      const matchesSearch =
        !term ||
        item.name.toLowerCase().includes(term) ||
        (item.proposedAssetCode || "").toLowerCase().includes(term) ||
        (item.serialNumber || "").toLowerCase().includes(term) ||
        item.category.name.toLowerCase().includes(term) ||
        item.submittedBy.fullName.toLowerCase().includes(term) ||
        (item.manufacturer || "").toLowerCase().includes(term) ||
        (item.model || "").toLowerCase().includes(term);

      return matchesStatus && matchesSearch;
    });
  }, [requests, search, statusFilter]);

  const stats = useMemo(() => ({
    total: requests.length,
    pending: requests.filter((item) => item.approvalStatus === "PENDING").length,
    approved: requests.filter((item) => item.approvalStatus === "APPROVED").length,
    rejected: requests.filter((item) => item.approvalStatus === "REJECTED").length,
    returned: requests.filter((item) => item.approvalStatus === "RETURNED").length,
  }), [requests]);

  return (
    <main className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-gray-500">
              KLICL CAMS / ASSET MANAGEMENT
            </p>
            <h1 className="mt-2 text-2xl font-bold text-gray-900">
              All Asset Registrations
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              View and monitor all asset registration requests.
            </p>
          </div>

          <button
            onClick={() => void loadRequests(true)}
            disabled={loading || refreshing}
            className="flex items-center gap-2 border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={refreshing ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        {error && (
          <div className="border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <p className="font-semibold">Unable to load registrations</p>
            <p className="mt-1">{error}</p>
            <button
              onClick={() => void loadRequests()}
              className="mt-3 font-semibold underline"
            >
              Try again
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            label="Total Requests"
            value={stats.total}
            icon={<ClipboardList size={21} />}
            color="text-gray-700"
          />
          <StatCard
            label="Pending Review"
            value={stats.pending}
            icon={<Clock size={21} />}
            color="text-amber-700"
          />
          <StatCard
            label="Approved"
            value={stats.approved}
            icon={<CheckCircle2 size={21} />}
            color="text-green-700"
          />
          <StatCard
            label="Rejected"
            value={stats.rejected}
            icon={<XCircle size={21} />}
            color="text-red-700"
          />
          <StatCard
            label="Returned"
            value={stats.returned}
            icon={<RotateCcw size={21} />}
            color="text-orange-700"
          />
        </div>

        <section className="border border-gray-200 bg-white">
          <div className="flex flex-col gap-4 border-b border-gray-200 p-5 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="font-bold text-gray-900">
                Registration Records
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Showing {filteredRequests.length} of {requests.length} requests
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search asset, code, serial..."
                  className="w-full border border-gray-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-gray-600 sm:w-72"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-gray-600"
              >
                {statusOptions.map((status) => (
                  <option key={status} value={status}>
                    {status === "ALL" ? "All statuses" : statusLabel(status)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-gray-500">
              Loading asset registrations...
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="p-12 text-center">
              <ClipboardList
                size={36}
                className="mx-auto text-gray-300"
              />
              <h3 className="mt-3 font-semibold text-gray-800">
                No registration records found
              </h3>
              <p className="mt-1 text-sm text-gray-500">
                Try changing your search or status filter.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-5 py-4">Asset</th>
                    <th className="px-5 py-4">Category</th>
                    <th className="px-5 py-4">Submitted By</th>
                    <th className="px-5 py-4">Department / Location</th>
                    <th className="px-5 py-4">Submitted Date</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4 text-right">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {filteredRequests.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-gray-50"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-900">
                          {item.name}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {item.proposedAssetCode || "No asset code"}
                        </p>
                        <p className="mt-1 text-xs text-gray-400">
                          S/N: {item.serialNumber || "—"}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-800">
                          {item.category.name}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {item.category.code}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-800">
                          {item.submittedBy.fullName}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {item.submittedBy.employee?.employeeNo || item.submittedBy.username}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="text-gray-800">
                          {item.department?.name || "—"}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {item.location?.name || "—"}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-gray-600">
                        {dateLabel(item.submittedAt)}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex border px-2.5 py-1 text-xs font-semibold ${statusStyle(item.approvalStatus)}`}
                        >
                          {statusLabel(item.approvalStatus)}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <button
                          onClick={() => setSelected(item)}
                          className="inline-flex items-center gap-2 border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100"
                        >
                          <Eye size={15} />
                          View Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {selected && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setSelected(null)}
          >
            <section
              className="max-h-[90vh] w-full max-w-3xl overflow-y-auto bg-white shadow-xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between border-b border-gray-200 p-5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Registration Details
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-gray-900">
                    {selected.name}
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    {selected.proposedAssetCode || "No Asset Code"}
                  </p>
                </div>

                <button
                  onClick={() => setSelected(null)}
                  className="border border-gray-300 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100"
                >
                  Close
                </button>
              </div>

              <div className="grid grid-cols-1 gap-5 p-6 sm:grid-cols-2">
                <Detail label="Approval Status" value={statusLabel(selected.approvalStatus)} />
                <Detail label="Category" value={`${selected.category.name} (${selected.category.code})`} />
                <Detail label="Manufacturer" value={selected.manufacturer} />
                <Detail label="Model" value={selected.model} />
                <Detail label="Serial Number" value={selected.serialNumber} />
                <Detail label="Condition" value={selected.condition} />
                <Detail
                  label="Purchase Price"
                  value={
                    selected.purchasePrice !== null
                      ? `${selected.currency} ${Number(selected.purchasePrice).toLocaleString()}`
                      : null
                  }
                />
                <Detail label="Purchase Date" value={dateLabel(selected.purchaseDate)} />
                <Detail label="Warranty Until" value={dateLabel(selected.warrantyUntil)} />
                <Detail label="Department" value={selected.department?.name} />
                <Detail label="Location" value={selected.location?.name} />
                <Detail label="Submitted Date" value={dateLabel(selected.submittedAt)} />
                <Detail label="Submitted By" value={selected.submittedBy.fullName} />
                <Detail label="Employee Number" value={selected.submittedBy.employee?.employeeNo} />
                <Detail label="Job Title" value={selected.submittedBy.employee?.jobTitle} />
                <Detail label="Reviewed By" value={selected.reviewedBy?.fullName} />
                <Detail label="Reviewed Date" value={dateLabel(selected.reviewedAt)} />
                <Detail
                  label="Official Asset Code"
                  value={selected.approvedAsset?.assetCode}
                />
              </div>

              {selected.reviewNotes && (
                <div className="mx-6 mb-6 border border-orange-200 bg-orange-50 p-4">
                  <p className="text-xs font-bold uppercase text-orange-800">
                    Review Notes
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-orange-900">
                    {selected.reviewNotes}
                  </p>
                </div>
              )}

              <div className="flex justify-end border-t border-gray-200 p-5">
                <button
                  onClick={() => setSelected(null)}
                  className="bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-gray-700"
                >
                  Close Details
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

function StatCard({
  label,
  value,
  icon,
  color,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  color: string;
}) {
  return (
    <div className="border border-gray-200 bg-white p-5">
      <div className={`flex items-center justify-between ${color}`}>
        <span className="text-sm font-medium text-gray-500">{label}</span>
        {icon}
      </div>
      <p className="mt-3 text-3xl font-bold text-gray-900">{value}</p>
    </div>
  );
}

function Detail({
  label,
  value,
}: {
  label: string;
  value?: string | null;
}) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
        {label}
      </p>
      <p className="mt-1 break-words text-sm font-medium text-gray-800">
        {value || "—"}
      </p>
    </div>
  );
}
