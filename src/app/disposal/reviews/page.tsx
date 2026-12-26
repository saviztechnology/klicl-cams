
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

type DisposalRequest = {
  id: string;
  assetId: string;
  reason: string;
  approvalStatus: "PENDING" | "APPROVED" | "REJECTED";
  reviewNotes: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  asset: {
    id: string;
    assetCode: string;
    name: string;
    description: string | null;
    manufacturer: string | null;
    model: string | null;
    serialNumber: string | null;
    purchaseDate: string | null;
    purchasePrice: string | number | null;
    currency: string;
    status: string;
    condition: string;
    category: {
      id: string;
      name: string;
      code: string;
    };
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
    assignments: {
      id: string;
      assignedTo: {
        employeeNo: string;
        fullName: string;
        jobTitle: string | null;
      };
    }[];
  };
  submittedBy: {
    id: string;
    username: string;
    fullName: string;
  };
};

type FilterStatus = "ALL" | "PENDING" | "APPROVED" | "REJECTED";

const formatDate = (value: string | null) => {
  if (!value) return "—";

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
};

const formatMoney = (
  amount: string | number | null,
  currency: string
) => {
  if (amount === null || amount === undefined) return "—";

  return `${currency} ${Number(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const statusStyle: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  APPROVED: "bg-green-100 text-green-800",
  REJECTED: "bg-red-100 text-red-800",
};

export default function DisposalReviewsPage() {
  const [requests, setRequests] = useState<DisposalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] =
    useState<FilterStatus>("PENDING");

  const [selectedRequest, setSelectedRequest] =
    useState<DisposalRequest | null>(null);

  const [decision, setDecision] =
    useState<"APPROVE" | "REJECT" | null>(null);

  const [reviewNotes, setReviewNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadRequests = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);
      else setRefreshing(true);

      setError("");

      const response = await fetch("/api/disposal/pending", {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Imeshindikana kupata disposal requests."
        );
      }

      setRequests(data.disposalRequests ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Imeshindikana kupata taarifa."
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
    return requests.filter((item) => {
      const matchesStatus =
        filterStatus === "ALL" ||
        item.approvalStatus === filterStatus;

      const searchText = search.toLowerCase().trim();

      const matchesSearch =
        !searchText ||
        [
          item.asset.assetCode,
          item.asset.name,
          item.asset.serialNumber,
          item.asset.category.name,
          item.asset.category.code,
          item.asset.department?.name,
          item.submittedBy.fullName,
          item.reason,
        ]
          .filter(Boolean)
          .some((value) =>
            String(value).toLowerCase().includes(searchText)
          );

      return matchesStatus && matchesSearch;
    });
  }, [requests, filterStatus, search]);

  const pendingCount = requests.filter(
    (item) => item.approvalStatus === "PENDING"
  ).length;

  const approvedCount = requests.filter(
    (item) => item.approvalStatus === "APPROVED"
  ).length;

  const rejectedCount = requests.filter(
    (item) => item.approvalStatus === "REJECTED"
  ).length;

  const openReview = (
    item: DisposalRequest,
    selectedDecision: "APPROVE" | "REJECT"
  ) => {
    setSelectedRequest(item);
    setDecision(selectedDecision);
    setReviewNotes("");
    setError("");
    setSuccess("");
  };

  const closeReview = () => {
    if (submitting) return;

    setSelectedRequest(null);
    setDecision(null);
    setReviewNotes("");
  };

  const submitReview = async () => {
    if (!selectedRequest || !decision || submitting) return;

    if (decision === "REJECT" && !reviewNotes.trim()) {
      setError("Andika sababu ya kukataa disposal request.");
      return;
    }

    if (
      decision === "APPROVE" &&
      selectedRequest.asset.assignments.length > 0
    ) {
      setError(
        "Asset bado imekabidhiwa kwa mfanyakazi. Irudishwe kwanza."
      );
      return;
    }

    try {
      setSubmitting(true);
      setError("");

      const response = await fetch(
        `/api/disposal/${selectedRequest.id}/review`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            decision,
            reviewNotes: reviewNotes.trim(),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Imeshindikana kufanya review."
        );
      }

      setSuccess(data.message || "Review imekamilika.");

      setSelectedRequest(null);
      setDecision(null);
      setReviewNotes("");

      await loadRequests(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Kuna hitilafu wakati wa kufanya review."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f5f1eb] text-[#241812]">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">

        {/* Header */}
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <Link
              href="/"
              className="mb-3 inline-flex text-sm font-medium text-[#8a5a35] hover:underline"
            >
              ← Back to Dashboard
            </Link>

            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#8a5a35]">
              KLICL CAMS / DISPOSAL MANAGEMENT
            </p>

            <h1 className="mt-2 text-3xl font-bold tracking-tight">
              Disposal Request Reviews
            </h1>

            <p className="mt-2 max-w-2xl text-sm text-[#6f625a]">
              Review and make decisions on asset disposal requests
              submitted under your managed categories.
            </p>
          </div>

          <button
            onClick={() => void loadRequests(false)}
            disabled={refreshing || loading}
            className="rounded-lg border border-[#8a5a35] bg-white px-5 py-3 text-sm font-semibold text-[#8a5a35] transition hover:bg-[#8a5a35] hover:text-white disabled:opacity-50"
          >
            {refreshing ? "Refreshing..." : "Refresh Requests"}
          </button>
        </div>

        {/* Notifications */}
        {error && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
            {success}
          </div>
        )}

        {/* Statistics */}
        <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Total Requests"
            value={requests.length}
            subtitle="Requests received"
          />

          <StatCard
            title="Pending Reviews"
            value={pendingCount}
            subtitle="Awaiting your decision"
            highlight="amber"
          />

          <StatCard
            title="Approved"
            value={approvedCount}
            subtitle="Approved requests"
            highlight="green"
          />

          <StatCard
            title="Rejected"
            value={rejectedCount}
            subtitle="Rejected requests"
            highlight="red"
          />
        </div>

        {/* Search and filters */}
        <section className="mb-6 rounded-xl border border-[#e7ded5] bg-white p-5 shadow-sm">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#75665d]">
                Search Requests
              </label>

              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search asset code, name, category, employee..."
                className="w-full rounded-lg border border-[#ded3c8] px-4 py-3 text-sm outline-none transition focus:border-[#8a5a35] focus:ring-2 focus:ring-[#8a5a35]/10"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#75665d]">
                Filter by Status
              </label>

              <select
                value={filterStatus}
                onChange={(e) =>
                  setFilterStatus(e.target.value as FilterStatus)
                }
                className="w-full rounded-lg border border-[#ded3c8] bg-white px-4 py-3 text-sm outline-none focus:border-[#8a5a35]"
              >
                <option value="PENDING">Pending Reviews</option>
                <option value="ALL">All Requests</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>
          </div>
        </section>

        {/* Requests */}
        <section className="overflow-hidden rounded-xl border border-[#e7ded5] bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-[#eee6df] px-5 py-4">
            <div>
              <h2 className="font-bold">Disposal Requests</h2>
              <p className="mt-1 text-xs text-[#81736a]">
                {filteredRequests.length} request(s) displayed
              </p>
            </div>

            <span className="rounded-full bg-[#f5f1eb] px-3 py-1 text-xs font-semibold text-[#8a5a35]">
              {filterStatus}
            </span>
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-[#81736a]">
              Loading disposal requests...
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="px-5 py-16 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#f5f1eb] text-2xl">
                ▤
              </div>

              <h3 className="font-bold">No disposal requests found</h3>

              <p className="mt-2 text-sm text-[#81736a]">
                There are no requests matching your current search or filter.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-[#faf8f5] text-xs uppercase tracking-wider text-[#75665d]">
                  <tr>
                    <th className="px-5 py-4">Asset</th>
                    <th className="px-5 py-4">Category</th>
                    <th className="px-5 py-4">Department</th>
                    <th className="px-5 py-4">Submitted By</th>
                    <th className="px-5 py-4">Submitted Date</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4 text-right">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#eee6df]">
                  {filteredRequests.map((item) => (
                    <tr key={item.id} className="hover:bg-[#fcfaf8]">
                      <td className="px-5 py-4">
                        <p className="font-bold text-[#241812]">
                          {item.asset.name}
                        </p>
                        <p className="mt-1 text-xs text-[#81736a]">
                          {item.asset.assetCode}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium">
                          {item.asset.category.name}
                        </p>
                        <p className="mt-1 text-xs text-[#81736a]">
                          {item.asset.category.code}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        {item.asset.department?.name ?? "—"}
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium">
                          {item.submittedBy.fullName}
                        </p>
                        <p className="mt-1 text-xs text-[#81736a]">
                          {item.submittedBy.username}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-xs text-[#75665d]">
                        {formatDate(item.submittedAt)}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold ${
                            statusStyle[item.approvalStatus] ??
                            "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {item.approvalStatus}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => {
                              setSelectedRequest(item);
                              setDecision(null);
                              setReviewNotes("");
                              setError("");
                            }}
                            className="rounded-md border border-[#ded3c8] px-3 py-2 text-xs font-semibold hover:bg-[#f5f1eb]"
                          >
                            View
                          </button>

                          {item.approvalStatus === "PENDING" && (
                            <>
                              <button
                                onClick={() =>
                                  openReview(item, "APPROVE")
                                }
                                className="rounded-md bg-green-700 px-3 py-2 text-xs font-semibold text-white hover:bg-green-800"
                              >
                                Approve
                              </button>

                              <button
                                onClick={() =>
                                  openReview(item, "REJECT")
                                }
                                className="rounded-md bg-red-700 px-3 py-2 text-xs font-semibold text-white hover:bg-red-800"
                              >
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Request details / review modal */}
        {selectedRequest && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) closeReview();
            }}
          >
            <div className="my-8 w-full max-w-3xl rounded-xl bg-white shadow-2xl">
              <div className="flex items-start justify-between border-b border-[#eee6df] px-6 py-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#8a5a35]">
                    DISPOSAL REQUEST DETAILS
                  </p>

                  <h2 className="mt-1 text-xl font-bold">
                    {selectedRequest.asset.name}
                  </h2>

                  <p className="mt-1 text-sm text-[#81736a]">
                    {selectedRequest.asset.assetCode}
                  </p>
                </div>

                <button
                  onClick={closeReview}
                  disabled={submitting}
                  className="rounded-lg px-3 py-1 text-xl text-[#75665d] hover:bg-[#f5f1eb]"
                  aria-label="Close"
                >
                  ×
                </button>
              </div>

              <div className="max-h-[65vh] space-y-6 overflow-y-auto px-6 py-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Detail
                    label="Category"
                    value={`${selectedRequest.asset.category.name} (${selectedRequest.asset.category.code})`}
                  />

                  <Detail
                    label="Asset Status"
                    value={selectedRequest.asset.status}
                  />

                  <Detail
                    label="Condition"
                    value={selectedRequest.asset.condition}
                  />

                  <Detail
                    label="Manufacturer"
                    value={selectedRequest.asset.manufacturer ?? "—"}
                  />

                  <Detail
                    label="Model"
                    value={selectedRequest.asset.model ?? "—"}
                  />

                  <Detail
                    label="Serial Number"
                    value={selectedRequest.asset.serialNumber ?? "—"}
                  />

                  <Detail
                    label="Department"
                    value={selectedRequest.asset.department?.name ?? "—"}
                  />

                  <Detail
                    label="Location"
                    value={selectedRequest.asset.location?.name ?? "—"}
                  />

                  <Detail
                    label="Purchase Date"
                    value={
                      selectedRequest.asset.purchaseDate
                        ? formatDate(selectedRequest.asset.purchaseDate)
                        : "—"
                    }
                  />

                  <Detail
                    label="Purchase Price"
                    value={formatMoney(
                      selectedRequest.asset.purchasePrice,
                      selectedRequest.asset.currency
                    )}
                  />

                  <Detail
                    label="Submitted By"
                    value={selectedRequest.submittedBy.fullName}
                  />

                  <Detail
                    label="Submitted At"
                    value={formatDate(selectedRequest.submittedAt)}
                  />
                </div>

                <div>
                  <h3 className="mb-2 text-sm font-bold">
                    Disposal Reason
                  </h3>

                  <div className="rounded-lg bg-[#f5f1eb] p-4 text-sm leading-6 text-[#4f4037]">
                    {selectedRequest.reason}
                  </div>
                </div>

                {selectedRequest.asset.assignments.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                    <p className="text-sm font-bold text-amber-900">
                      Asset is currently assigned
                    </p>

                    {selectedRequest.asset.assignments.map((assignment) => (
                      <p
                        key={assignment.id}
                        className="mt-2 text-sm text-amber-800"
                      >
                        {assignment.assignedTo.fullName} (
                        {assignment.assignedTo.employeeNo})
                      </p>
                    ))}

                    <p className="mt-2 text-xs text-amber-800">
                      Asset lazima irudishwe kabla ya kuidhinisha disposal.
                    </p>
                  </div>
                )}

                {selectedRequest.approvalStatus !== "PENDING" && (
                  <div className="rounded-lg bg-[#f5f1eb] p-4">
                    <p className="text-xs font-bold uppercase text-[#75665d]">
                      Review Result
                    </p>

                    <p className="mt-2 text-sm font-bold">
                      {selectedRequest.approvalStatus}
                    </p>

                    {selectedRequest.reviewNotes && (
                      <p className="mt-2 text-sm text-[#75665d]">
                        {selectedRequest.reviewNotes}
                      </p>
                    )}

                    <p className="mt-2 text-xs text-[#81736a]">
                      {formatDate(selectedRequest.reviewedAt)}
                    </p>
                  </div>
                )}

                {selectedRequest.approvalStatus === "PENDING" && (
                  <div className="border-t border-[#eee6df] pt-5">
                    <h3 className="mb-3 text-sm font-bold">
                      Review Decision
                    </h3>

                    {!decision ? (
                      <div className="flex flex-wrap gap-3">
                        <button
                          onClick={() => {
                            setDecision("APPROVE");
                            setError("");
                          }}
                          className="rounded-lg bg-green-700 px-5 py-3 text-sm font-bold text-white hover:bg-green-800"
                        >
                          Approve Request
                        </button>

                        <button
                          onClick={() => {
                            setDecision("REJECT");
                            setError("");
                          }}
                          className="rounded-lg bg-red-700 px-5 py-3 text-sm font-bold text-white hover:bg-red-800"
                        >
                          Reject Request
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div
                          className={`rounded-lg p-3 text-sm font-semibold ${
                            decision === "APPROVE"
                              ? "bg-green-50 text-green-800"
                              : "bg-red-50 text-red-800"
                          }`}
                        >
                          {decision === "APPROVE"
                            ? "You are about to approve this disposal request. The asset status will become DISPOSED."
                            : "You are about to reject this disposal request. Please provide a reason."}
                        </div>

                        <div>
                          <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#75665d]">
                            Review Notes{" "}
                            {decision === "REJECT" && (
                              <span className="text-red-600">
                                (Required)
                              </span>
                            )}
                          </label>

                          <textarea
                            value={reviewNotes}
                            onChange={(e) =>
                              setReviewNotes(e.target.value)
                            }
                            rows={4}
                            placeholder={
                              decision === "REJECT"
                                ? "Explain why this request is rejected..."
                                : "Optional approval notes..."
                            }
                            className="w-full rounded-lg border border-[#ded3c8] px-4 py-3 text-sm outline-none focus:border-[#8a5a35] focus:ring-2 focus:ring-[#8a5a35]/10"
                          />
                        </div>

                        <div className="flex flex-wrap justify-end gap-3">
                          <button
                            onClick={() => {
                              setDecision(null);
                              setReviewNotes("");
                              setError("");
                            }}
                            disabled={submitting}
                            className="rounded-lg border border-[#ded3c8] px-5 py-3 text-sm font-semibold hover:bg-[#f5f1eb] disabled:opacity-50"
                          >
                            Back
                          </button>

                          <button
                            onClick={() => void submitReview()}
                            disabled={
                              submitting ||
                              (decision === "REJECT" &&
                                !reviewNotes.trim()) ||
                              (decision === "APPROVE" &&
                                selectedRequest.asset.assignments.length > 0)
                            }
                            className={`rounded-lg px-5 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50 ${
                              decision === "APPROVE"
                                ? "bg-green-700 hover:bg-green-800"
                                : "bg-red-700 hover:bg-red-800"
                            }`}
                          >
                            {submitting
                              ? "Processing..."
                              : `Confirm ${decision}`}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="border-t border-[#eee6df] px-6 py-4 text-right">
                <button
                  onClick={closeReview}
                  disabled={submitting}
                  className="rounded-lg border border-[#ded3c8] px-5 py-2 text-sm font-semibold hover:bg-[#f5f1eb] disabled:opacity-50"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

function StatCard({
  title,
  value,
  subtitle,
  highlight = "brown",
}: {
  title: string;
  value: number;
  subtitle: string;
  highlight?: "brown" | "amber" | "green" | "red";
}) {
  const colors = {
    brown: "border-[#8a5a35]",
    amber: "border-amber-500",
    green: "border-green-600",
    red: "border-red-600",
  };

  return (
    <div
      className={`rounded-xl border border-[#e7ded5] border-l-4 ${colors[highlight]} bg-white p-5 shadow-sm`}
    >
      <p className="text-xs font-bold uppercase tracking-wider text-[#81736a]">
        {title}
      </p>

      <p className="mt-3 text-3xl font-bold tabular-nums">{value}</p>

      <p className="mt-2 text-xs text-[#81736a]">{subtitle}</p>
    </div>
  );
}

function Detail({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="border-b border-[#eee6df] pb-3">
      <p className="text-[11px] font-bold uppercase tracking-wider text-[#81736a]">
        {label}
      </p>
      <p className="mt-1 break-words text-sm font-medium text-[#241812]">
        {value}
      </p>
    </div>
  );
}
