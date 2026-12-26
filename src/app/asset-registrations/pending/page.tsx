
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type ReviewAction = "APPROVE" | "REJECT" | "RETURN";

type Registration = {
  id: string;
  batchId: string | null;
  proposedAssetCode: string | null;
  name: string;
  description: string | null;
  manufacturer: string | null;
  model: string | null;
  serialNumber: string | null;
  purchaseDate: string | null;
  purchasePrice: string | number | null;
  currency: string;
  warrantyUntil: string | null;
  condition: string;
  submittedAt: string;
  batch: {
    id: string;
    submittedAt: string;
  } | null;
  category: {
    id: string;
    name: string;
    code: string;
  };
  department: {
    id: string;
    name: string;
  } | null;
  location: {
    id: string;
    name: string;
    code: string | null;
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
};

function dateLabel(value: string | null) {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function PendingRegistrationsPage() {
  const router = useRouter();

  const [requests, setRequests] = useState<Registration[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/asset-registration/pending", {
        cache: "no-store",
      });

      if (response.status === 401) {
        router.replace("/login");
        return;
      }

      if (response.status === 403) {
        setError("Huna ruhusa ya kuona maombi haya.");
        return;
      }

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to load requests.");
      }

      setRequests(result.requests || []);
      setSelectedIds([]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load requests."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const approvableRequests = requests.filter(
    (item) => Boolean(item.proposedAssetCode?.trim())
  );

  const allSelected =
    approvableRequests.length > 0 &&
    approvableRequests.every((item) => selectedIds.includes(item.id));

  function toggleSelection(id: string) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((selectedId) => selectedId !== id)
        : [...current, id]
    );
  }

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(approvableRequests.map((item) => item.id));
    }
  }

  async function reviewRequest(
    requestId: string,
    action: ReviewAction
  ) {
    let promptMessage = "";

    if (action === "REJECT") {
      promptMessage = "Enter the reason for rejecting this request:";
    } else if (action === "RETURN") {
      promptMessage =
        "Explain what the subordinate must correct before resubmitting:";
    } else {
      promptMessage = "Optional approval notes:";
    }

    const notes = window.prompt(promptMessage);

    if (notes === null) return;

    if (
      (action === "REJECT" || action === "RETURN") &&
      !notes.trim()
    ) {
      window.alert(
        action === "RETURN"
          ? "Please explain what needs to be corrected."
          : "Rejection reason is required."
      );
      return;
    }

    if (notes.trim().length > 2000) {
      window.alert("Notes cannot exceed 2000 characters.");
      return;
    }

    const confirmationMessage =
      action === "APPROVE"
        ? "Are you sure you want to approve this asset registration?"
        : action === "REJECT"
          ? "Are you sure you want to reject this asset registration?"
          : "Return this request to the subordinate for correction?";

    if (!window.confirm(confirmationMessage)) return;

    setProcessingId(requestId);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `/api/asset-registration/${requestId}/review`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action,
            reviewNotes: notes.trim() || undefined,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Review failed.");
      }

      setMessage(
        result.message ||
          (action === "RETURN"
            ? "Request returned for correction."
            : "Request reviewed successfully.")
      );

      await loadRequests();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to review request."
      );
    } finally {
      setProcessingId(null);
    }
  }

  async function approveSelected() {
    const selected = requests.filter(
      (item) =>
        selectedIds.includes(item.id) &&
        Boolean(item.proposedAssetCode?.trim())
    );

    if (selected.length === 0) {
      setError("Select at least one request with an asset code.");
      return;
    }

    const confirmed = window.confirm(
      `You are about to approve ${selected.length} asset registration request(s). Continue?`
    );

    if (!confirmed) return;

    setBulkProcessing(true);
    setError("");
    setMessage("");

    let approved = 0;
    const failures: string[] = [];

    try {
      for (const item of selected) {
        try {
          const response = await fetch(
            `/api/asset-registration/${item.id}/review`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                action: "APPROVE",
              }),
            }
          );

          const result = await response.json();

          if (!response.ok || !result.success) {
            throw new Error(result.message || "Approval failed.");
          }

          approved++;
        } catch (err) {
          failures.push(
            `${item.name}: ${
              err instanceof Error ? err.message : "Approval failed."
            }`
          );
        }
      }

      await loadRequests();

      if (failures.length === 0) {
        setMessage(`Successfully approved ${approved} asset(s).`);
      } else {
        setMessage(
          `Approved ${approved} asset(s). ${failures.length} request(s) could not be approved.`
        );
        setError(failures.join("\n"));
      }
    } finally {
      setBulkProcessing(false);
    }
  }

  const groupedRequests = Array.from(
    requests.reduce((groups, item) => {
      const key = item.batchId || `single-${item.id}`;
      const current = groups.get(key) || [];
      current.push(item);
      groups.set(key, current);
      return groups;
    }, new Map<string, Registration[]>())
  );

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              KLICL ASSET MANAGEMENT SYSTEM
            </p>
            <h1 className="mt-2 text-2xl font-bold text-gray-900">
              Asset Registration Approvals
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Review individual requests or approve multiple assets together.
            </p>
          </div>

          <button
            onClick={() => router.push("/")}
            className="border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
          >
            Back to Dashboard
          </button>
        </div>

        {message && (
          <div className="mb-5 border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            {message}
          </div>
        )}

        {error && (
          <div className="mb-5 whitespace-pre-wrap border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="mb-5 grid gap-4 sm:grid-cols-2">
          <div className="border border-gray-200 bg-white p-5">
            <p className="text-sm text-gray-500">Pending Requests</p>
            <p className="mt-1 text-3xl font-bold text-gray-900">
              {requests.length}
            </p>
          </div>

          <div className="border border-gray-200 bg-white p-5">
            <p className="text-sm text-gray-500">Selected for Approval</p>
            <p className="mt-1 text-3xl font-bold text-gray-900">
              {selectedIds.length}
            </p>
          </div>
        </div>

        {requests.length > 0 && !loading && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border border-gray-200 bg-white p-4">
            <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleSelectAll}
                disabled={
                  approvableRequests.length === 0 ||
                  bulkProcessing ||
                  Boolean(processingId)
                }
                className="h-4 w-4"
              />
              Select all requests with asset codes
            </label>

            <button
              onClick={approveSelected}
              disabled={
                selectedIds.length === 0 ||
                bulkProcessing ||
                Boolean(processingId)
              }
              className="bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {bulkProcessing
                ? "Approving..."
                : `Approve Selected (${selectedIds.length})`}
            </button>
          </div>
        )}

        {loading ? (
          <div className="border border-gray-200 bg-white p-10 text-center text-gray-500">
            Loading registration requests...
          </div>
        ) : requests.length === 0 ? (
          <div className="border border-gray-200 bg-white p-10 text-center">
            <h2 className="font-semibold text-gray-800">
              No pending registration requests
            </h2>
            <p className="mt-2 text-sm text-gray-500">
              New requests assigned to your categories will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {groupedRequests.map(([groupKey, items]) => {
              const isBatch = !groupKey.startsWith("single-");

              return (
                <section key={groupKey}>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-semibold text-gray-900">
                        {isBatch ? "Registration Batch" : "Individual Request"}
                      </h2>
                      <p className="text-xs text-gray-500">
                        {items.length} asset request(s)
                      </p>
                    </div>

                    {isBatch && (
                      <span className="bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
                        Batch submission
                      </span>
                    )}
                  </div>

                  <div className="space-y-4">
                    {items.map((item) => {
                      const isProcessing = processingId === item.id;
                      const hasCode = Boolean(
                        item.proposedAssetCode?.trim()
                      );

                      const actionsDisabled =
                        isProcessing ||
                        bulkProcessing ||
                        Boolean(processingId);

                      return (
                        <article
                          key={item.id}
                          className="border border-gray-200 bg-white p-5 shadow-sm"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-4">
                            <div className="flex items-start gap-3">
                              <input
                                type="checkbox"
                                checked={selectedIds.includes(item.id)}
                                onChange={() => toggleSelection(item.id)}
                                disabled={
                                  !hasCode ||
                                  bulkProcessing ||
                                  Boolean(processingId)
                                }
                                className="mt-2 h-4 w-4"
                                title={
                                  hasCode
                                    ? "Select this request"
                                    : "Asset code is required"
                                }
                              />

                              <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                                  {item.proposedAssetCode ||
                                    "Asset code not provided"}
                                </p>
                                <h3 className="mt-1 text-xl font-bold text-gray-900">
                                  {item.name}
                                </h3>
                                <p className="mt-1 text-sm text-gray-500">
                                  Submitted {dateLabel(item.submittedAt)}
                                </p>
                              </div>
                            </div>

                            <span className="bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                              Pending Review
                            </span>
                          </div>

                          <div className="grid grid-cols-1 gap-5 py-5 sm:grid-cols-2 lg:grid-cols-3">
                            <div>
                              <p className="text-xs text-gray-500">Category</p>
                              <p className="mt-1 font-medium text-gray-800">
                                {item.category.name} ({item.category.code})
                              </p>
                            </div>

                            <div>
                              <p className="text-xs text-gray-500">Manufacturer</p>
                              <p className="mt-1 font-medium text-gray-800">
                                {item.manufacturer || "—"}
                              </p>
                            </div>

                            <div>
                              <p className="text-xs text-gray-500">Model</p>
                              <p className="mt-1 font-medium text-gray-800">
                                {item.model || "—"}
                              </p>
                            </div>

                            <div>
                              <p className="text-xs text-gray-500">Serial Number</p>
                              <p className="mt-1 font-medium text-gray-800">
                                {item.serialNumber || "—"}
                              </p>
                            </div>

                            <div>
                              <p className="text-xs text-gray-500">Condition</p>
                              <p className="mt-1 font-medium text-gray-800">
                                {item.condition}
                              </p>
                            </div>

                            <div>
                              <p className="text-xs text-gray-500">Purchase Price</p>
                              <p className="mt-1 font-medium text-gray-800">
                                {item.purchasePrice !== null
                                  ? `${item.currency} ${Number(
                                      item.purchasePrice
                                    ).toLocaleString()}`
                                  : "—"}
                              </p>
                            </div>

                            <div>
                              <p className="text-xs text-gray-500">Purchase Date</p>
                              <p className="mt-1 font-medium text-gray-800">
                                {dateLabel(item.purchaseDate)}
                              </p>
                            </div>

                            <div>
                              <p className="text-xs text-gray-500">Warranty Until</p>
                              <p className="mt-1 font-medium text-gray-800">
                                {dateLabel(item.warrantyUntil)}
                              </p>
                            </div>

                            <div>
                              <p className="text-xs text-gray-500">Department</p>
                              <p className="mt-1 font-medium text-gray-800">
                                {item.department?.name || "—"}
                              </p>
                            </div>

                            <div>
                              <p className="text-xs text-gray-500">Location</p>
                              <p className="mt-1 font-medium text-gray-800">
                                {item.location?.name || "—"}
                              </p>
                            </div>

                            <div>
                              <p className="text-xs text-gray-500">Submitted By</p>
                              <p className="mt-1 font-medium text-gray-800">
                                {item.submittedBy.fullName}
                              </p>
                              <p className="text-xs text-gray-500">
                                {item.submittedBy.employee?.employeeNo ||
                                  "No employee number"}
                                {item.submittedBy.employee?.jobTitle
                                  ? ` · ${item.submittedBy.employee.jobTitle}`
                                  : ""}
                              </p>
                            </div>
                          </div>

                          {item.description && (
                            <div className="mb-5 bg-gray-50 p-4">
                              <p className="text-xs font-semibold text-gray-500">
                                Description
                              </p>
                              <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">
                                {item.description}
                              </p>
                            </div>
                          )}

                          {!hasCode && (
                            <p className="mb-4 text-sm text-amber-700">
                              This request has no proposed asset code. It cannot be approved until a code is provided.
                            </p>
                          )}

                          <div className="flex flex-wrap justify-end gap-3 border-t border-gray-100 pt-4">
                            <button
                              disabled={actionsDisabled}
                              onClick={() =>
                                reviewRequest(item.id, "RETURN")
                              }
                              className="border border-amber-400 px-5 py-2.5 text-sm font-semibold text-amber-800 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {isProcessing
                                ? "Processing..."
                                : "Return for Correction"}
                            </button>

                            <button
                              disabled={actionsDisabled}
                              onClick={() =>
                                reviewRequest(item.id, "REJECT")
                              }
                              className="border border-red-300 px-5 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {isProcessing ? "Processing..." : "Reject"}
                            </button>

                            <button
                              disabled={actionsDisabled || !hasCode}
                              onClick={() =>
                                reviewRequest(item.id, "APPROVE")
                              }
                              className="bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {isProcessing
                                ? "Processing..."
                                : "Approve Registration"}
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
