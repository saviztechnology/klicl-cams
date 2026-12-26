"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  Package,
  FileText,
  MapPin,
  Building2,
  User,
  AlertTriangle,
  X,
  ShieldCheck,
  CalendarDays,
  ClipboardCheck,
} from "lucide-react";

type DisposalRequest = {
  id: string;
  assetId: string;
  reason: string;
  approvalStatus: string;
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
      assignedAt: string;
      assignedTo: {
        id: string;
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
  reviewedBy: {
    id: string;
    username: string;
    fullName: string;
  } | null;
};

type Decision = "APPROVE" | "REJECT";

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

export default function ManagingDirectorDisposalPage() {
  const [requests, setRequests] = useState<DisposalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [selectedRequest, setSelectedRequest] =
    useState<DisposalRequest | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadRequests = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);
      else setRefreshing(true);

      setError("");

      const response = await fetch(
        "/api/disposal/final-approval/pending",
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to load disposal requests.");
      }

      setRequests(data.disposalRequests ?? []);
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
    const term = search.toLowerCase().trim();

    if (!term) return requests;

    return requests.filter((item) =>
      [
        item.asset.assetCode,
        item.asset.name,
        item.asset.serialNumber,
        item.asset.category.name,
        item.asset.department?.name,
        item.submittedBy.fullName,
        item.reviewedBy?.fullName,
        item.reason,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term))
    );
  }, [requests, search]);

  const openDecision = (item: DisposalRequest, value: Decision) => {
    setSelectedRequest(item);
    setDecision(value);
    setNotes("");
    setError("");
    setSuccess("");
  };

  const closeDecision = () => {
    if (submitting) return;
    setSelectedRequest(null);
    setDecision(null);
    setNotes("");
  };

  const submitDecision = async () => {
    if (!selectedRequest || !decision || submitting) return;

    if (decision === "REJECT" && !notes.trim()) {
      setError("Please provide a reason for rejecting this disposal request.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/disposal/${selectedRequest.id}/final-approval`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            decision,
            notes: notes.trim(),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Failed to process the final decision."
        );
      }

      setSuccess(data.message || "Decision completed successfully.");
      setSelectedRequest(null);
      setDecision(null);
      setNotes("");

      await loadRequests(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f5f1eb] text-[#241812]">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">

        {/* Header */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link
              href="/managing-director"
              className="mb-3 inline-flex text-sm font-medium text-[#8a5a35] hover:underline"
            >
              ← Back to Dashboard
            </Link>

            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-[#4b2e20] p-3 text-white">
                <ShieldCheck size={25} />
              </div>

              <div>
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  Final Disposal Approval
                </h1>
                <p className="mt-1 text-sm text-gray-600">
                  Managing Director • Final decision on asset disposal
                </p>
              </div>
            </div>
          </div>

          <button
            onClick={() => void loadRequests(false)}
            disabled={refreshing || loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#d8c8b9] bg-white px-4 py-2.5 text-sm font-semibold text-[#4b2e20] shadow-sm hover:bg-[#faf7f3] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              size={16}
              className={refreshing ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        {/* Messages */}
        {error && !selectedRequest && (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <AlertTriangle size={19} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {/* Summary */}
        <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-amber-800">
                  Awaiting Final Approval
                </p>
                <p className="mt-2 text-3xl font-bold text-amber-950">
                  {requests.length}
                </p>
              </div>
              <div className="rounded-xl bg-amber-100 p-3 text-amber-800">
                <Clock size={25} />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#dfd4c9] bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">
                  Displayed Requests
                </p>
                <p className="mt-2 text-3xl font-bold text-[#4b2e20]">
                  {filteredRequests.length}
                </p>
              </div>
              <div className="rounded-xl bg-[#f2e9df] p-3 text-[#8a5a35]">
                <ClipboardCheck size={25} />
              </div>
            </div>
          </div>
        </div>

        {/* Search */}
        <div className="mb-5 rounded-xl border border-[#e4d9ce] bg-white p-4 shadow-sm">
          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search asset code, asset name, category, department..."
              className="w-full rounded-lg border border-gray-200 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-[#9a6a43] focus:ring-2 focus:ring-[#9a6a43]/15"
            />
          </div>
        </div>

        {/* Requests */}
        <div className="overflow-hidden rounded-xl border border-[#e4d9ce] bg-white shadow-sm">
          <div className="flex flex-col gap-2 border-b border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-bold text-[#3b261a]">
                Head Custodian Approved Requests
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                These requests are waiting for the Managing Director&apos;s final decision.
              </p>
            </div>
            <span className="w-fit rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
              HEAD APPROVED
            </span>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-gray-500">
              <RefreshCw size={28} className="mb-3 animate-spin" />
              <p className="text-sm">Loading disposal requests...</p>
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-16 text-center">
              <div className="mb-3 rounded-full bg-gray-100 p-4 text-gray-400">
                <Package size={30} />
              </div>
              <h3 className="font-semibold text-gray-700">
                No pending final approvals
              </h3>
              <p className="mt-1 max-w-md text-sm text-gray-500">
                {search
                  ? "No requests match your search."
                  : "There are currently no disposal requests awaiting your decision."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {filteredRequests.map((item) => (
                <div
                  key={item.id}
                  className="p-5 transition hover:bg-[#fdfbf9]"
                >
                  <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="mb-3 flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[#f2e9df] px-2.5 py-1 text-xs font-bold text-[#70452b]">
                          {item.asset.assetCode}
                        </span>
                        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                          Awaiting MD Decision
                        </span>
                      </div>

                      <h3 className="text-lg font-bold text-[#352319]">
                        {item.asset.name}
                      </h3>

                      <p className="mt-1 text-sm text-gray-500">
                        {item.asset.category.name} ({item.asset.category.code})
                      </p>

                      <div className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                        <div className="flex items-start gap-2 text-gray-600">
                          <Building2 size={16} className="mt-0.5 shrink-0 text-gray-400" />
                          <span>
                            {item.asset.department?.name || "No department"}
                          </span>
                        </div>

                        <div className="flex items-start gap-2 text-gray-600">
                          <MapPin size={16} className="mt-0.5 shrink-0 text-gray-400" />
                          <span>
                            {item.asset.location?.name || "No location"}
                          </span>
                        </div>

                        <div className="flex items-start gap-2 text-gray-600">
                          <User size={16} className="mt-0.5 shrink-0 text-gray-400" />
                          <span>
                            {item.submittedBy.fullName}
                          </span>
                        </div>

                        <div className="flex items-start gap-2 text-gray-600">
                          <CalendarDays size={16} className="mt-0.5 shrink-0 text-gray-400" />
                          <span>
                            Submitted: {formatDate(item.submittedAt)}
                          </span>
                        </div>

                        <div className="flex items-start gap-2 text-gray-600">
                          <ClipboardCheck size={16} className="mt-0.5 shrink-0 text-gray-400" />
                          <span>
                            Head reviewed: {formatDate(item.reviewedAt)}
                          </span>
                        </div>

                        <div className="flex items-start gap-2 text-gray-600">
                          <Package size={16} className="mt-0.5 shrink-0 text-gray-400" />
                          <span>
                            Condition: {item.asset.condition}
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 rounded-lg border border-gray-100 bg-gray-50 p-3">
                        <p className="mb-1 text-xs font-bold uppercase tracking-wide text-gray-500">
                          Disposal Reason
                        </p>
                        <p className="whitespace-pre-wrap text-sm text-gray-700">
                          {item.reason}
                        </p>
                      </div>

                      {item.reviewNotes && (
                        <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50 p-3">
                          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-blue-700">
                            Head Custodian Review Notes
                          </p>
                          <p className="whitespace-pre-wrap text-sm text-blue-900">
                            {item.reviewNotes}
                          </p>
                        </div>
                      )}

                      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-gray-500">
                        <span>
                          Purchase price:{" "}
                          <strong className="text-gray-700">
                            {formatMoney(
                              item.asset.purchasePrice,
                              item.asset.currency
                            )}
                          </strong>
                        </span>
                        <span>
                          Model:{" "}
                          <strong className="text-gray-700">
                            {item.asset.model || "—"}
                          </strong>
                        </span>
                        <span>
                          Serial:{" "}
                          <strong className="text-gray-700">
                            {item.asset.serialNumber || "—"}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-row gap-2 xl:w-52 xl:flex-col">
                      <button
                        onClick={() => openDecision(item, "APPROVE")}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-800"
                      >
                        <CheckCircle2 size={17} />
                        Approve
                      </button>

                      <button
                        onClick={() => openDecision(item, "REJECT")}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-50"
                      >
                        <XCircle size={17} />
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <p className="mt-5 text-center text-xs text-gray-500">
          KLICL CAMS • Disposal Governance • Managing Director Final Approval
        </p>
      </div>

      {/* Decision Modal */}
      {selectedRequest && decision && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-8 w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div
              className={`flex items-center justify-between px-6 py-5 ${
                decision === "APPROVE"
                  ? "bg-green-50"
                  : "bg-red-50"
              }`}
            >
              <div className="flex items-center gap-3">
                {decision === "APPROVE" ? (
                  <CheckCircle2 className="text-green-700" size={25} />
                ) : (
                  <XCircle className="text-red-700" size={25} />
                )}

                <div>
                  <h2 className="font-bold text-gray-900">
                    {decision === "APPROVE"
                      ? "Approve Asset Disposal"
                      : "Reject Asset Disposal"}
                  </h2>
                  <p className="mt-0.5 text-xs text-gray-600">
                    Final Managing Director decision
                  </p>
                </div>
              </div>

              <button
                onClick={closeDecision}
                disabled={submitting}
                className="rounded-lg p-2 text-gray-500 hover:bg-white disabled:opacity-50"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4 p-6">
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Asset Details
                </p>
                <p className="mt-2 font-bold text-gray-900">
                  {selectedRequest.asset.name}
                </p>
                <p className="mt-1 text-sm text-gray-600">
                  Asset Code: {selectedRequest.asset.assetCode}
                </p>
                <p className="mt-1 text-sm text-gray-600">
                  Category: {selectedRequest.asset.category.name}
                </p>
                <p className="mt-1 text-sm text-gray-600">
                  Purchase Price:{" "}
                  {formatMoney(
                    selectedRequest.asset.purchasePrice,
                    selectedRequest.asset.currency
                  )}
                </p>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-gray-700">
                  {decision === "APPROVE"
                    ? "Approval Notes (Optional)"
                    : "Reason for Rejection (Required)"}
                </label>

                <textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  rows={4}
                  placeholder={
                    decision === "APPROVE"
                      ? "Enter any additional approval notes..."
                      : "Explain why this disposal request is being rejected..."
                  }
                  className="w-full rounded-lg border border-gray-300 px-3 py-3 text-sm outline-none focus:border-[#9a6a43] focus:ring-2 focus:ring-[#9a6a43]/15"
                />
              </div>

              {decision === "APPROVE" ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  <div className="flex items-start gap-2">
                    <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                    <p>
                      Confirming this decision will mark this asset as
                      <strong> DISPOSED</strong> in the official asset register.
                      This action will be recorded in the audit history.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                  The request will be rejected. The asset will not be marked
                  as disposed.
                </div>
              )}

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  onClick={closeDecision}
                  disabled={submitting}
                  className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  onClick={() => void submitDecision()}
                  disabled={submitting}
                  className={`inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 ${
                    decision === "APPROVE"
                      ? "bg-green-700 hover:bg-green-800"
                      : "bg-red-700 hover:bg-red-800"
                  }`}
                >
                  {submitting ? (
                    <>
                      <RefreshCw size={16} className="animate-spin" />
                      Processing...
                    </>
                  ) : decision === "APPROVE" ? (
                    <>
                      <CheckCircle2 size={16} />
                      Confirm Approval
                    </>
                  ) : (
                    <>
                      <XCircle size={16} />
                      Confirm Rejection
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
