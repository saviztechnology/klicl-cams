
"use client";

import { useCallback, useEffect, useState } from "react";

type MaintenanceRequest = {
  id: string;
  title: string;
  description: string | null;
  type: string;
  status: string;
  reportedAt: string;
  asset: {
    id: string;
    assetCode: string;
    name: string;
    manufacturer: string | null;
    model: string | null;
    serialNumber: string | null;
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
  };
  submittedBy: {
    id: string;
    username: string;
    fullName: string;
  };
};

export default function MaintenanceApprovalsPage() {
  const [requests, setRequests] = useState<MaintenanceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [selectedRequest, setSelectedRequest] =
    useState<MaintenanceRequest | null>(null);
  const [rejectNotes, setRejectNotes] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/maintenance/pending", {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Imeshindikana kupata maombi.");
      }

      const list = Array.isArray(data)
        ? data
        : data.requests ?? data.data ?? [];

      setRequests(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Kumetokea hitilafu wakati wa kupata maombi."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const reviewRequest = async (
    request: MaintenanceRequest,
    action: "APPROVE" | "REJECT"
  ) => {
    if (action === "REJECT" && !rejectNotes.trim()) {
      setError("Tafadhali andika sababu ya kukataa ombi.");
      return;
    }

    const confirmed = window.confirm(
      action === "APPROVE"
        ? `Una uhakika unataka kuidhinisha ombi la ${request.asset.assetCode}?`
        : `Una uhakika unataka kukataa ombi la ${request.asset.assetCode}?`
    );

    if (!confirmed) return;

    setProcessingId(request.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `/api/maintenance/${request.id}/review`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action,
            ...(action === "REJECT"
              ? { reviewNotes: rejectNotes.trim() }
              : {}),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Imeshindikana kufanya review.");
      }

      setMessage(
        action === "APPROVE"
          ? "Ombi limeidhinishwa. Asset imewekwa UNDER_MAINTENANCE."
          : "Ombi limekataliwa kikamilifu."
      );

      setSelectedRequest(null);
      setRejectNotes("");

      await loadRequests();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Kumetokea hitilafu wakati wa kufanya review."
      );
    } finally {
      setProcessingId(null);
    }
  };

  const formatDate = (value: string) =>
    new Date(value).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  const typeLabel = (value: string) =>
    value.replaceAll("_", " ").toLowerCase();

  return (
    <main className="min-h-screen bg-[#f5f1eb] text-[#241812]">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-center">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#8a5a35]">
              KLICL • ASSET MANAGEMENT SYSTEM
            </p>

            <h1 className="text-3xl font-bold tracking-tight">
              Maintenance Approvals
            </h1>

            <p className="mt-2 text-sm text-[#766b62]">
              Review and manage maintenance requests submitted by employees.
            </p>
          </div>

          <button
            onClick={loadRequests}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 border border-[#8a5a35] bg-white px-5 py-3 text-sm font-semibold text-[#8a5a35] transition hover:bg-[#8a5a35] hover:text-white disabled:opacity-50"
          >
            <span>↻</span>
            {loading ? "Refreshing..." : "Refresh Requests"}
          </button>
        </div>

        {/* Alerts */}
        {message && (
          <div className="mb-5 border border-green-200 bg-green-50 px-5 py-4 text-sm text-green-800">
            {message}
          </div>
        )}

        {error && (
          <div className="mb-5 border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Summary */}
        <section className="mb-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="border border-[#e5ddd4] bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#766b62]">
              Pending Requests
            </p>
            <p className="mt-3 text-3xl font-bold">{requests.length}</p>
            <p className="mt-1 text-xs text-[#766b62]">
              Awaiting your review
            </p>
          </div>

          <div className="border border-[#e5ddd4] bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#766b62]">
              Review Status
            </p>
            <p className="mt-3 text-xl font-bold text-[#8a5a35]">
              {requests.length > 0 ? "Action Required" : "Up to Date"}
            </p>
            <p className="mt-1 text-xs text-[#766b62]">
              Maintenance request queue
            </p>
          </div>

          <div className="border border-[#e5ddd4] bg-[#241812] p-5 text-white sm:col-span-2 lg:col-span-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#d7b99f]">
              KLICL
            </p>
            <p className="mt-3 text-xl font-bold">Asset Maintenance</p>
            <p className="mt-1 text-xs text-[#d7b99f]">
              Responsible Head Custodian Review
            </p>
          </div>
        </section>

        {/* Requests */}
        <section className="border border-[#e5ddd4] bg-white">
          <div className="flex flex-col justify-between gap-2 border-b border-[#eee7df] px-5 py-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-bold">Maintenance Requests</h2>
              <p className="mt-1 text-xs text-[#766b62]">
                Requests assigned to your custodian responsibilities
              </p>
            </div>

            <span className="w-fit bg-[#f5f1eb] px-3 py-2 text-xs font-bold text-[#8a5a35]">
              {requests.length} PENDING
            </span>
          </div>

          {loading ? (
            <div className="px-5 py-16 text-center">
              <div className="mx-auto mb-3 h-8 w-8 animate-spin border-4 border-[#e5ddd4] border-t-[#8a5a35]" />
              <p className="text-sm text-[#766b62]">
                Loading maintenance requests...
              </p>
            </div>
          ) : requests.length === 0 ? (
            <div className="px-5 py-16 text-center">
              <div className="mb-3 text-4xl">✓</div>
              <h3 className="font-bold">No Pending Requests</h3>
              <p className="mt-2 text-sm text-[#766b62]">
                There are currently no maintenance requests awaiting your
                approval.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#eee7df]">
              {requests.map((request) => (
                <article key={request.id} className="p-5 sm:p-6">
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                    <div className="min-w-0 flex-1">
                      <div className="mb-3 flex flex-wrap items-center gap-2">
                        <span className="bg-[#fff4e8] px-3 py-1 text-xs font-bold uppercase text-[#8a5a35]">
                          {request.status.replaceAll("_", " ")}
                        </span>

                        <span className="text-xs text-[#766b62]">
                          Reported {formatDate(request.reportedAt)}
                        </span>
                      </div>

                      <h3 className="text-lg font-bold">
                        {request.asset.name}
                      </h3>

                      <p className="mt-1 text-sm font-semibold text-[#8a5a35]">
                        {request.asset.assetCode}
                      </p>

                      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#94877d]">
                            Category
                          </p>
                          <p className="mt-1 text-sm font-medium">
                            {request.asset.category.name}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#94877d]">
                            Department
                          </p>
                          <p className="mt-1 text-sm font-medium">
                            {request.asset.department?.name ?? "Not specified"}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#94877d]">
                            Location
                          </p>
                          <p className="mt-1 text-sm font-medium">
                            {request.asset.location?.name ?? "Not specified"}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#94877d]">
                            Maintenance Type
                          </p>
                          <p className="mt-1 text-sm font-medium capitalize">
                            {typeLabel(request.type)}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#94877d]">
                            Submitted By
                          </p>
                          <p className="mt-1 text-sm font-medium">
                            {request.submittedBy.fullName}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#94877d]">
                            Asset Condition
                          </p>
                          <p className="mt-1 text-sm font-medium">
                            {request.asset.condition.replaceAll("_", " ")}
                          </p>
                        </div>
                      </div>

                      <div className="mt-5 border-l-2 border-[#c9a27f] bg-[#faf8f5] px-4 py-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#8a5a35]">
                          Problem / Request Description
                        </p>
                        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#51453c]">
                          {request.description || request.title}
                        </p>
                      </div>

                      {(request.asset.manufacturer ||
                        request.asset.model ||
                        request.asset.serialNumber) && (
                        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#766b62]">
                          {request.asset.manufacturer && (
                            <span>
                              Manufacturer: {request.asset.manufacturer}
                            </span>
                          )}
                          {request.asset.model && (
                            <span>Model: {request.asset.model}</span>
                          )}
                          {request.asset.serialNumber && (
                            <span>
                              Serial No: {request.asset.serialNumber}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex shrink-0 flex-row gap-2 lg:w-36 lg:flex-col">
                      <button
                        onClick={() => reviewRequest(request, "APPROVE")}
                        disabled={processingId === request.id}
                        className="flex-1 bg-[#8a5a35] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#704629] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {processingId === request.id
                          ? "Processing..."
                          : "Approve"}
                      </button>

                      <button
                        onClick={() => {
                          setSelectedRequest(request);
                          setRejectNotes("");
                          setError("");
                        }}
                        disabled={processingId === request.id}
                        className="flex-1 border border-red-200 bg-white px-4 py-3 text-sm font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer className="mt-8 flex flex-col justify-between gap-2 border-t border-[#ded3c8] pt-5 text-xs text-[#8b7e73] sm:flex-row">
          <p>KILIMANJARO INTERNATIONAL LEATHER INDUSTRIES CO. LTD</p>
          <p>Ngozi Zetu, Bidhaa Zetu.</p>
        </footer>
      </div>

      {/* Reject Modal */}
      {selectedRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg border border-[#e5ddd4] bg-white p-6 shadow-2xl">
            <div className="mb-5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#8a5a35]">
                Maintenance Review
              </p>
              <h2 className="mt-2 text-xl font-bold">Reject Request</h2>
              <p className="mt-2 text-sm text-[#766b62]">
                You are rejecting the maintenance request for{" "}
                <strong>{selectedRequest.asset.assetCode}</strong>.
              </p>
            </div>

            <label className="mb-2 block text-sm font-semibold">
              Reason for rejection <span className="text-red-600">*</span>
            </label>

            <textarea
              value={rejectNotes}
              onChange={(event) => setRejectNotes(event.target.value)}
              rows={4}
              maxLength={1000}
              placeholder="Explain why this maintenance request is being rejected..."
              className="w-full resize-y border border-[#d9cec3] px-4 py-3 text-sm outline-none focus:border-[#8a5a35]"
            />

            <p className="mt-1 text-right text-xs text-[#94877d]">
              {rejectNotes.length}/1000
            </p>

            <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                onClick={() => {
                  setSelectedRequest(null);
                  setRejectNotes("");
                }}
                disabled={processingId === selectedRequest.id}
                className="border border-[#d9cec3] px-5 py-3 text-sm font-semibold text-[#51453c] hover:bg-[#f5f1eb]"
              >
                Cancel
              </button>

              <button
                onClick={() =>
                  reviewRequest(selectedRequest, "REJECT")
                }
                disabled={
                  !rejectNotes.trim() ||
                  processingId === selectedRequest.id
                }
                className="bg-red-700 px-5 py-3 text-sm font-bold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {processingId === selectedRequest.id
                  ? "Processing..."
                  : "Confirm Rejection"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
