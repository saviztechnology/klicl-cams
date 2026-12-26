
"use client";

import { useCallback, useEffect, useState } from "react";

type MaintenanceRequest = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  reportedAt: string;
  completionDescription: string | null;
  completionSubmittedAt: string | null;
  completionReviewedAt: string | null;
  completionReviewNotes: string | null;
  returnToServiceNotes: string | null;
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
      name: string;
    } | null;
    location: {
      name: string;
    } | null;
    assignments: {
      id: string;
      assignedTo: {
        id: string;
        employeeNo: string;
        fullName: string;
      };
    }[];
  };
  submitter: {
    id: string;
    fullName: string;
    username: string;
  };
  completionSubmittedBy: {
    id: string;
    fullName: string;
    username: string;
  } | null;
  completionReviewedBy: {
    id: string;
    fullName: string;
    username: string;
  } | null;
};

export default function ReturnToServicePage() {
  const [requests, setRequests] = useState<MaintenanceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadRequests = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/maintenance/return-to-service", {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to load return requests.");
      }

      setRequests(data.returnRequests ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load return-to-service requests."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  async function approveReturn(requestId: string) {
    const confirmed = window.confirm(
      "Are you sure you want to return this asset to service?"
    );

    if (!confirmed) return;

    try {
      setProcessingId(requestId);
      setError("");
      setMessage("");

      const response = await fetch(
        `/api/maintenance/${requestId}/return-to-service`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            notes: notes[requestId] ?? "",
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Return approval failed.");
      }

      setMessage(
        `${data.data?.assetCode ?? "Asset"} has successfully been returned to service.`
      );

      setNotes((previous) => {
        const updated = { ...previous };
        delete updated[requestId];
        return updated;
      });

      await loadRequests();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to approve return to service."
      );
    } finally {
      setProcessingId(null);
    }
  }

  function formatDate(value: string | null) {
    if (!value) return "Not available";

    return new Date(value).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return (
    <main className="min-h-screen bg-[#f5f1eb] p-4 text-[#241812] md:p-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#8a5a35]">
              KLICL CAMS / Maintenance
            </p>

            <h1 className="text-2xl font-bold md:text-3xl">
              Return to Service
            </h1>

            <p className="mt-2 text-sm text-[#6b5b50]">
              Review completed maintenance and authorize assets to return to
              operation.
            </p>
          </div>

          <button
            type="button"
            onClick={loadRequests}
            disabled={loading}
            className="border border-[#8a5a35] px-5 py-3 text-sm font-semibold text-[#8a5a35] transition hover:bg-[#8a5a35] hover:text-white disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="border border-[#e4d8cc] bg-white p-5">
            <p className="text-sm text-[#78685d]">
              Awaiting Return Approval
            </p>
            <p className="mt-2 text-3xl font-bold text-[#8a5a35]">
              {requests.length}
            </p>
          </div>

          <div className="border border-[#e4d8cc] bg-white p-5">
            <p className="text-sm text-[#78685d]">
              Assets Under Maintenance
            </p>
            <p className="mt-2 text-3xl font-bold">
              {requests.length}
            </p>
          </div>
        </div>

        {message && (
          <div className="mb-5 border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            {message}
          </div>
        )}

        {error && (
          <div className="mb-5 border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="border border-[#e4d8cc] bg-white p-10 text-center text-sm text-[#78685d]">
            Loading return-to-service requests...
          </div>
        ) : requests.length === 0 ? (
          <div className="border border-[#e4d8cc] bg-white px-6 py-16 text-center">
            <div className="mb-3 text-4xl">✓</div>
            <h2 className="text-lg font-bold">
              No Pending Return Approvals
            </h2>
            <p className="mt-2 text-sm text-[#78685d]">
              There are currently no completed maintenance requests waiting
              for return-to-service approval.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {requests.map((item) => (
              <section
                key={item.id}
                className="border border-[#e4d8cc] bg-white"
              >
                <div className="flex flex-col justify-between gap-3 border-b border-[#eee5dc] p-5 md:flex-row md:items-center">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#8a5a35]">
                      {item.asset.category.code} / {item.asset.category.name}
                    </p>

                    <h2 className="mt-1 text-lg font-bold">
                      {item.asset.name}
                    </h2>

                    <p className="mt-1 text-sm text-[#78685d]">
                      Asset Code: {item.asset.assetCode}
                    </p>
                  </div>

                  <span className="w-fit border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">
                    AWAITING RETURN
                  </span>
                </div>

                <div className="grid gap-6 p-5 md:grid-cols-2">
                  <div>
                    <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-[#8a5a35]">
                      Asset Information
                    </h3>

                    <div className="space-y-2 text-sm">
                      <p>
                        <span className="text-[#78685d]">Manufacturer:</span>{" "}
                        {item.asset.manufacturer || "N/A"}
                      </p>
                      <p>
                        <span className="text-[#78685d]">Model:</span>{" "}
                        {item.asset.model || "N/A"}
                      </p>
                      <p>
                        <span className="text-[#78685d]">Serial Number:</span>{" "}
                        {item.asset.serialNumber || "N/A"}
                      </p>
                      <p>
                        <span className="text-[#78685d]">Department:</span>{" "}
                        {item.asset.department?.name || "N/A"}
                      </p>
                      <p>
                        <span className="text-[#78685d]">Location:</span>{" "}
                        {item.asset.location?.name || "N/A"}
                      </p>
                      <p>
                        <span className="text-[#78685d]">Condition:</span>{" "}
                        {item.asset.condition}
                      </p>
                      <p>
                        <span className="text-[#78685d]">Current Status:</span>{" "}
                        <strong className="text-amber-700">
                          {item.asset.status}
                        </strong>
                      </p>
                    </div>

                    <div className="mt-5 border-t border-[#eee5dc] pt-4">
                      <h3 className="mb-2 text-sm font-bold">
                        Current Assignment
                      </h3>

                      {item.asset.assignments.length > 0 ? (
                        item.asset.assignments.map((assignment) => (
                          <p
                            key={assignment.id}
                            className="text-sm text-[#78685d]"
                          >
                            {assignment.assignedTo.fullName} (
                            {assignment.assignedTo.employeeNo})
                          </p>
                        ))
                      ) : (
                        <p className="text-sm text-[#78685d]">
                          No active assignment.
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-[#8a5a35]">
                      Maintenance Information
                    </h3>

                    <div className="space-y-3 text-sm">
                      <div>
                        <p className="text-[#78685d]">Maintenance Request</p>
                        <p className="font-semibold">{item.title}</p>
                      </div>

                      <div>
                        <p className="text-[#78685d]">Original Description</p>
                        <p>{item.description || "No description provided."}</p>
                      </div>

                      <div>
                        <p className="text-[#78685d]">
                          Completion Report
                        </p>
                        <p>
                          {item.completionDescription ||
                            "No completion description available."}
                        </p>
                      </div>

                      <div>
                        <p className="text-[#78685d]">
                          Submitted By
                        </p>
                        <p>
                          {item.completionSubmittedBy?.fullName ||
                            item.submitter.fullName}
                        </p>
                      </div>

                      <div>
                        <p className="text-[#78685d]">
                          Completion Reviewed By
                        </p>
                        <p>
                          {item.completionReviewedBy?.fullName || "N/A"}
                        </p>
                      </div>

                      <div>
                        <p className="text-[#78685d]">
                          Completion Approved At
                        </p>
                        <p>{formatDate(item.completionReviewedAt)}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="border-t border-[#eee5dc] bg-[#faf8f5] p-5">
                  <label
                    htmlFor={`notes-${item.id}`}
                    className="mb-2 block text-sm font-bold"
                  >
                    Return to Service Notes (Optional)
                  </label>

                  <textarea
                    id={`notes-${item.id}`}
                    value={notes[item.id] ?? ""}
                    onChange={(event) =>
                      setNotes((previous) => ({
                        ...previous,
                        [item.id]: event.target.value,
                      }))
                    }
                    maxLength={2000}
                    rows={3}
                    placeholder="Enter any observations or instructions before returning this asset to service..."
                    className="w-full border border-[#d8c9bb] bg-white p-3 text-sm outline-none focus:border-[#8a5a35]"
                  />

                  <div className="mt-4 flex flex-col justify-between gap-3 md:flex-row md:items-center">
                    <p className="text-xs text-[#78685d]">
                      The system will restore the asset status automatically
                      based on its active assignment.
                    </p>

                    <button
                      type="button"
                      onClick={() => approveReturn(item.id)}
                      disabled={processingId !== null}
                      className="bg-[#8a5a35] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#704629] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {processingId === item.id
                        ? "Processing..."
                        : "Approve Return to Service"}
                    </button>
                  </div>
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
