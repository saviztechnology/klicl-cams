
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";

type MaintenanceRequest = {
  id: string;
  title: string;
  status: string;
  completionDescription: string | null;
  providerType: "INTERNAL" | "EXTERNAL" | null;
  technicianName: string | null;
  serviceCompany: string | null;
  serviceProvider: string | null;
  cost: string | number | null;
  currency: string;
  completionReviewNotes: string | null;
  completionReviewedAt: string | null;
  completionReviewedBy: {
    fullName: string;
  } | null;
  asset: {
    assetCode: string;
    name: string;
  };
};

function MaintenanceCompletionContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRequestId = searchParams.get("requestId") || "";

  const [requests, setRequests] = useState<MaintenanceRequest[]>([]);
  const [requestId, setRequestId] = useState(initialRequestId);

  const [completionDescription, setCompletionDescription] = useState("");
  const [providerType, setProviderType] = useState<"INTERNAL" | "EXTERNAL">(
    "INTERNAL"
  );
  const [technicianName, setTechnicianName] = useState("");
  const [serviceCompany, setServiceCompany] = useState("");
  const [cost, setCost] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const selectedRequest = requests.find(
    (request) => request.id === requestId
  );

  const isResubmission =
    Boolean(selectedRequest?.completionReviewedAt) &&
    selectedRequest?.status === "IN_PROGRESS";

  useEffect(() => {
    async function loadRequests() {
      try {
        setError("");

        const response = await fetch("/api/maintenance/my-requests");
        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Failed to load requests.");
        }

        const eligible: MaintenanceRequest[] = data.requests.filter(
          (request: MaintenanceRequest) =>
            request.status === "IN_PROGRESS"
        );

        setRequests(eligible);

        if (
          initialRequestId &&
          eligible.some((request) => request.id === initialRequestId)
        ) {
          setRequestId(initialRequestId);
        } else if (eligible.length === 1) {
          setRequestId(eligible[0].id);
        } else if (
          !eligible.some((request) => request.id === requestId)
        ) {
          setRequestId("");
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to load requests."
        );
      } finally {
        setLoading(false);
      }
    }

    loadRequests();
  }, [initialRequestId]);

  // Populate the form when a maintenance request is selected.
  // This also restores the previous report after a rejection.
  useEffect(() => {
    if (!selectedRequest) {
      setCompletionDescription("");
      setProviderType("INTERNAL");
      setTechnicianName("");
      setServiceCompany("");
      setCost("");
      return;
    }

    setCompletionDescription(
      selectedRequest.completionDescription || ""
    );

    setProviderType(selectedRequest.providerType || "INTERNAL");

    setTechnicianName(selectedRequest.technicianName || "");

    setServiceCompany(selectedRequest.serviceCompany || "");

    setCost(
      selectedRequest.cost !== null
        ? String(selectedRequest.cost)
        : ""
    );
  }, [requestId, requests]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!requestId) {
      setError("Please select a maintenance request.");
      return;
    }

    if (!completionDescription.trim()) {
      setError("Please enter the completion details.");
      return;
    }

    if (providerType === "INTERNAL" && !technicianName.trim()) {
      setError("Please enter the technician's name.");
      return;
    }

    if (providerType === "EXTERNAL" && !serviceCompany.trim()) {
      setError("Please enter the service company's name.");
      return;
    }

    if (
      cost.trim() &&
      (!Number.isFinite(Number(cost)) || Number(cost) < 0)
    ) {
      setError("Please enter a valid non-negative cost.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch(
        `/api/maintenance/${requestId}/completion`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            completionDescription: completionDescription.trim(),
            providerType,
            technicianName:
              providerType === "INTERNAL"
                ? technicianName.trim()
                : null,
            serviceCompany:
              providerType === "EXTERNAL"
                ? serviceCompany.trim()
                : null,
            cost: cost.trim() ? Number(cost) : null,
            currency: "TZS",
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to submit completion.");
      }

      setSuccess(
        isResubmission
          ? "Corrected completion report resubmitted successfully."
          : "Completion report submitted successfully."
      );

      setTimeout(() => {
        router.push("/maintenance/my-requests");
        router.refresh();
      }, 1200);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#f5f1eb] p-8">
        <p className="text-sm text-[#241812]">
          Loading maintenance requests...
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f5f1eb] p-6 md:p-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#8a5a35]">
            KLICL Asset Management
          </p>

          <h1 className="mt-2 text-2xl font-bold text-[#241812]">
            Submit Maintenance Completion
          </h1>

          <p className="mt-1 text-sm text-gray-600">
            Submit or correct the maintenance work completion report.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-5 border border-[#e3d8cc] bg-white p-6 shadow-sm"
        >
          {error && (
            <div className="border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {success && (
            <div className="border border-green-200 bg-green-50 p-3 text-sm text-green-700">
              {success}
            </div>
          )}

          <div>
            <label className="mb-2 block text-sm font-semibold text-[#241812]">
              Maintenance Request
            </label>

            <select
              value={requestId}
              onChange={(event) => setRequestId(event.target.value)}
              required
              className="w-full border border-gray-300 bg-white p-3 text-sm"
            >
              <option value="">Select maintenance request</option>

              {requests.map((request) => (
                <option key={request.id} value={request.id}>
                  {request.asset.assetCode} - {request.asset.name} -{" "}
                  {request.title}
                  {request.completionReviewedAt
                    ? " (Rejected - Correction Required)"
                    : ""}
                </option>
              ))}
            </select>

            {requests.length === 0 && (
              <p className="mt-2 text-sm text-amber-700">
                You have no approved maintenance requests awaiting
                completion or correction.
              </p>
            )}
          </div>

          {selectedRequest?.completionReviewNotes && (
            <div className="border border-red-200 bg-red-50 p-4">
              <h2 className="text-sm font-bold text-red-800">
                Completion Report Rejected
              </h2>

              <p className="mt-2 whitespace-pre-wrap text-sm text-red-700">
                {selectedRequest.completionReviewNotes}
              </p>

              {selectedRequest.completionReviewedBy?.fullName && (
                <p className="mt-3 text-xs text-red-700">
                  Reviewed by:{" "}
                  {selectedRequest.completionReviewedBy.fullName}
                </p>
              )}

              {selectedRequest.completionReviewedAt && (
                <p className="mt-1 text-xs text-red-700">
                  Reviewed on:{" "}
                  {new Date(
                    selectedRequest.completionReviewedAt
                  ).toLocaleString()}
                </p>
              )}

              <p className="mt-3 text-sm font-semibold text-red-800">
                Please correct the report below and submit it again.
              </p>
            </div>
          )}

          {isResubmission && (
            <div className="border border-[#d7c2ae] bg-[#f8f2ec] p-3 text-sm text-[#704a30]">
              You are correcting a previously rejected completion report.
              Your previous rejection reason is shown above.
            </div>
          )}

          <div>
            <label className="mb-2 block text-sm font-semibold text-[#241812]">
              Completion Description
            </label>

            <textarea
              value={completionDescription}
              onChange={(event) =>
                setCompletionDescription(event.target.value)
              }
              rows={5}
              required
              placeholder="Describe the maintenance work performed..."
              className="w-full border border-gray-300 p-3 text-sm"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-[#241812]">
              Service Provider Type
            </label>

            <select
              value={providerType}
              onChange={(event) =>
                setProviderType(
                  event.target.value as "INTERNAL" | "EXTERNAL"
                )
              }
              className="w-full border border-gray-300 bg-white p-3 text-sm"
            >
              <option value="INTERNAL">Internal Technician</option>
              <option value="EXTERNAL">External Company</option>
            </select>
          </div>

          {providerType === "INTERNAL" ? (
            <div>
              <label className="mb-2 block text-sm font-semibold text-[#241812]">
                Technician Name
              </label>

              <input
                value={technicianName}
                onChange={(event) =>
                  setTechnicianName(event.target.value)
                }
                required
                placeholder="Enter technician name"
                className="w-full border border-gray-300 p-3 text-sm"
              />
            </div>
          ) : (
            <div>
              <label className="mb-2 block text-sm font-semibold text-[#241812]">
                Service Company
              </label>

              <input
                value={serviceCompany}
                onChange={(event) =>
                  setServiceCompany(event.target.value)
                }
                required
                placeholder="Enter company name"
                className="w-full border border-gray-300 p-3 text-sm"
              />
            </div>
          )}

          <div>
            <label className="mb-2 block text-sm font-semibold text-[#241812]">
              Maintenance Cost (TZS)
            </label>

            <input
              type="number"
              min="0"
              step="0.01"
              value={cost}
              onChange={(event) => setCost(event.target.value)}
              placeholder="Enter cost (optional)"
              className="w-full border border-gray-300 p-3 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="submit"
              disabled={submitting || requests.length === 0}
              className="bg-[#8a5a35] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#704629] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? "Submitting..."
                : isResubmission
                  ? "Resubmit Corrected Report"
                  : "Submit Completion"}
            </button>

            <button
              type="button"
              onClick={() => router.push("/maintenance/my-requests")}
              className="border border-gray-300 px-5 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}

export default function MaintenanceCompletionPage() {
  return (
    <Suspense fallback={<div>Loading completion page...</div>}>
      <MaintenanceCompletionContent />
    </Suspense>
  );
}
