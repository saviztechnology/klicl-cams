
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type CompletionReview = {
  id: string;
  title: string;
  description: string | null;
  type: string;
  status: string;
  reportedAt: string;
  startedAt: string | null;
  completionDescription: string | null;
  completionSubmittedAt: string | null;
  providerType: string | null;
  technicianName: string | null;
  serviceCompany: string | null;
  serviceProvider: string | null;
  cost: string | number | null;
  currency: string;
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
      code: string;
    } | null;
    location: {
      name: string;
      code: string;
    } | null;
  };
  submittedBy: {
    id: string;
    username: string;
    fullName: string;
  };
  completionSubmittedBy: {
    id: string;
    username: string;
    fullName: string;
  } | null;
  reviewedBy: {
    id: string;
    fullName: string;
  } | null;
};

type ApiResponse = {
  success: boolean;
  message?: string;
  count?: number;
  completionReviews?: CompletionReview[];
  headCustodian?: {
    fullName: string;
    role: string;
  };
};

function formatDate(value: string | null) {
  if (!value) return "—";

  return new Date(value).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCost(value: string | number | null, currency: string) {
  if (value === null || value === undefined) return "Not provided";

  return `${currency} ${Number(value).toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function CompletionReviewsPage() {
  const [reviews, setReviews] = useState<CompletionReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedReview, setSelectedReview] =
    useState<CompletionReview | null>(null);

  const [decision, setDecision] = useState<"APPROVE" | "REJECT" | null>(
    null
  );
  const [reviewNotes, setReviewNotes] = useState("");
  const [processing, setProcessing] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");

  const loadReviews = useCallback(async () => {
    try {
      setError("");

      const response = await fetch(
        "/api/maintenance/completion-reviews",
        {
          method: "GET",
          cache: "no-store",
        }
      );

      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }

      const result: ApiResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Failed to load completion reviews."
        );
      }

      setReviews(result.completionReviews || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load completion reviews."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  function closeModal() {
    if (processing) return;

    setSelectedReview(null);
    setDecision(null);
    setReviewNotes("");
    setActionMessage("");
    setActionError("");
  }

  async function submitReview() {
    if (!selectedReview || !decision || processing) return;

    if (decision === "REJECT" && !reviewNotes.trim()) {
      setActionError("Please provide a reason for rejecting this report.");
      return;
    }

    setProcessing(true);
    setActionError("");
    setActionMessage("");

    try {
      const response = await fetch(
        `/api/maintenance/${selectedReview.id}/completion-review`,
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

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Failed to process completion review."
        );
      }

      setActionMessage(result.message || "Review processed successfully.");

      // Remove the reviewed record from the pending list.
      setReviews((current) =>
        current.filter((review) => review.id !== selectedReview.id)
      );

      // Refresh the list from the server.
      await loadReviews();

      setSelectedReview(null);
      setDecision(null);
      setReviewNotes("");
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Failed to process completion review."
      );
    } finally {
      setProcessing(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f1eb]">
      <header className="border-b border-[#e8dfd6] bg-white px-5 py-5 sm:px-8">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#96775f]">
              KLICL CAMS / MAINTENANCE
            </p>
            <h1 className="mt-2 text-2xl font-bold text-[#241812]">
              Completion Reviews
            </h1>
            <p className="mt-1 text-sm text-[#81766d]">
              Review maintenance work completed and submitted for approval.
            </p>
          </div>

          <Link
            href="/"
            className="rounded-lg border border-[#ded2c7] px-4 py-2.5 text-sm font-semibold text-[#493326] hover:bg-[#faf7f3]"
          >
            Back to Dashboard
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-[1400px] px-5 py-8 sm:px-8">
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-[#e9e3dc] bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-[#766d65]">
              Pending Completion Reviews
            </p>
            <p className="mt-2 text-3xl font-bold text-[#241812]">
              {loading ? "—" : reviews.length.toLocaleString()}
            </p>
          </div>

          <div className="rounded-xl border border-[#e9e3dc] bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-[#766d65]">
              Review Status
            </p>
            <p className="mt-2 text-sm font-semibold text-[#8a5a35]">
              Awaiting Head Custodian review
            </p>
          </div>
        </div>

        {actionMessage && (
          <div className="mb-5 rounded-lg border border-green-200 bg-green-50 p-4 text-sm font-medium text-green-800">
            {actionMessage}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-[#e9e3dc] bg-white p-12 text-center">
            <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-[#e2d5c8] border-t-[#8a5a35]" />
            <p className="mt-4 text-sm text-[#81766d]">
              Loading completion reviews...
            </p>
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-white p-6">
            <h2 className="font-bold text-red-700">
              Unable to load completion reviews
            </h2>
            <p className="mt-2 text-sm text-red-600">{error}</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                loadReviews();
              }}
              className="mt-4 rounded-lg bg-[#8a5a35] px-4 py-2 text-sm font-semibold text-white"
            >
              Try Again
            </button>
          </div>
        ) : reviews.length === 0 ? (
          <div className="rounded-xl border border-[#e9e3dc] bg-white px-6 py-16 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#f5f1eb] text-2xl text-[#8a5a35]">
              ✓
            </div>
            <h2 className="mt-4 text-lg font-bold text-[#241812]">
              No Completion Reviews
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#81766d]">
              There are currently no completed maintenance requests awaiting
              your review. New submissions will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-[#e9e3dc] bg-white shadow-sm">
            <div className="border-b border-[#eee6de] px-5 py-4">
              <h2 className="font-bold text-[#241812]">
                Submitted Maintenance Work
              </h2>
              <p className="mt-1 text-xs text-[#81766d]">
                Select a record to view its completion details.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-[#faf7f3] text-[10px] uppercase tracking-wider text-[#8b8178]">
                  <tr>
                    <th className="px-5 py-4">Asset Code</th>
                    <th className="px-5 py-4">Asset</th>
                    <th className="px-5 py-4">Category</th>
                    <th className="px-5 py-4">Submitted By</th>
                    <th className="px-5 py-4">Submitted At</th>
                    <th className="px-5 py-4">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {reviews.map((review) => (
                    <tr
                      key={review.id}
                      className="border-t border-[#f0ebe6]"
                    >
                      <td className="px-5 py-4 font-bold text-[#8a5a35]">
                        {review.asset.assetCode}
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-semibold text-[#493326]">
                          {review.asset.name}
                        </p>
                        <p className="mt-1 text-xs text-[#8b8178]">
                          {review.asset.model || "Model not provided"}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-[#6f6258]">
                        {review.asset.category.name}
                      </td>
                      <td className="px-5 py-4 text-[#6f6258]">
                        {review.completionSubmittedBy?.fullName ||
                          review.submittedBy.fullName}
                      </td>
                      <td className="px-5 py-4 text-[#6f6258]">
                        {formatDate(review.completionSubmittedAt)}
                      </td>
                      <td className="px-5 py-4">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedReview(review);
                            setDecision(null);
                            setReviewNotes("");
                            setActionError("");
                          }}
                          className="rounded-lg bg-[#8a5a35] px-3 py-2 text-xs font-semibold text-white hover:bg-[#704426]"
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {selectedReview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-8 w-full max-w-2xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#eee6de] p-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#96775f]">
                  MAINTENANCE COMPLETION
                </p>
                <h2 className="mt-2 text-xl font-bold text-[#241812]">
                  {selectedReview.asset.assetCode} —{" "}
                  {selectedReview.asset.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={processing}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-[#6f6258] hover:bg-[#f5f1eb] disabled:opacity-50"
              >
                Close
              </button>
            </div>

            <div className="max-h-[70vh] space-y-6 overflow-y-auto p-6">
              <section>
                <h3 className="mb-3 font-bold text-[#493326]">
                  Asset Information
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Info label="Category" value={selectedReview.asset.category.name} />
                  <Info label="Department" value={selectedReview.asset.department?.name || "—"} />
                  <Info label="Location" value={selectedReview.asset.location?.name || "—"} />
                  <Info label="Serial Number" value={selectedReview.asset.serialNumber || "—"} />
                  <Info label="Asset Condition" value={selectedReview.asset.condition} />
                  <Info label="Asset Status" value={selectedReview.asset.status} />
                </div>
              </section>

              <section>
                <h3 className="mb-3 font-bold text-[#493326]">
                  Original Maintenance Request
                </h3>
                <Info label="Title" value={selectedReview.title} />
                <Info label="Problem Type" value={selectedReview.type} />
                <Info
                  label="Reported Problem"
                  value={selectedReview.description || "No description provided"}
                />
                <Info label="Reported By" value={selectedReview.submittedBy.fullName} />
                <Info label="Reported At" value={formatDate(selectedReview.reportedAt)} />
                <Info label="Maintenance Started" value={formatDate(selectedReview.startedAt)} />
              </section>

              <section>
                <h3 className="mb-3 font-bold text-[#493326]">
                  Completion Information
                </h3>
                <Info label="Work Done" value={selectedReview.completionDescription || "No completion description provided"} />
                <Info
                  label="Submitted By"
                  value={selectedReview.completionSubmittedBy?.fullName || "Not recorded"}
                />
                <Info
                  label="Submitted At"
                  value={formatDate(selectedReview.completionSubmittedAt)}
                />
                <Info
                  label="Provider Type"
                  value={selectedReview.providerType || "Not provided"}
                />
                <Info
                  label="Technician"
                  value={selectedReview.technicianName || "—"}
                />
                <Info
                  label="Service Company"
                  value={selectedReview.serviceCompany || "—"}
                />
                <Info
                  label="Maintenance Cost"
                  value={formatCost(selectedReview.cost, selectedReview.currency)}
                />
              </section>

              <section className="rounded-xl border border-[#e9e3dc] p-5">
                <h3 className="font-bold text-[#241812]">
                  Head Custodian Decision
                </h3>
                <p className="mt-1 text-sm text-[#81766d]">
                  Approving confirms the work is complete. The asset will still
                  require a separate Return to Service approval.
                </p>

                {decision === "REJECT" && (
                  <div className="mt-4">
                    <label
                      htmlFor="completion-review-notes"
                      className="mb-2 block text-sm font-semibold text-[#493326]"
                    >
                      Reason for rejection <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      id="completion-review-notes"
                      value={reviewNotes}
                      onChange={(event) => setReviewNotes(event.target.value)}
                      rows={4}
                      maxLength={2000}
                      disabled={processing}
                      placeholder="Explain what needs to be corrected..."
                      className="w-full rounded-lg border border-[#ded2c7] p-3 text-sm text-[#493326] outline-none focus:border-[#8a5a35] disabled:bg-[#f5f1eb]"
                    />
                    <p className="mt-1 text-right text-xs text-[#968a80]">
                      {reviewNotes.length}/2000
                    </p>
                  </div>
                )}

                {actionError && (
                  <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {actionError}
                  </p>
                )}

                <div className="mt-5 flex flex-wrap justify-end gap-3">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => {
                      setDecision("REJECT");
                      setReviewNotes("");
                      setActionError("");
                    }}
                    className={`rounded-lg border px-4 py-2.5 text-sm font-semibold disabled:opacity-50 ${
                      decision === "REJECT"
                        ? "border-red-700 bg-red-700 text-white"
                        : "border-red-200 text-red-700 hover:bg-red-50"
                    }`}
                  >
                    Reject Completion
                  </button>

                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => {
                      setDecision("APPROVE");
                      setReviewNotes("");
                      setActionError("");
                    }}
                    className={`rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-50 ${
                      decision === "APPROVE"
                        ? "bg-green-700 text-white"
                        : "bg-[#8a5a35] text-white hover:bg-[#704426]"
                    }`}
                  >
                    Approve Completion
                  </button>
                </div>

                {decision && (
                  <div className="mt-4 border-t border-[#eee6de] pt-4">
                    <p className="mb-3 text-sm text-[#6f6258]">
                      {decision === "APPROVE"
                        ? "Confirm approval of this completion report?"
                        : "Confirm rejection? The subordinate will need to correct and resubmit the report."}
                    </p>
                    <div className="flex justify-end gap-3">
                      <button
                        type="button"
                        disabled={processing}
                        onClick={() => {
                          setDecision(null);
                          setReviewNotes("");
                          setActionError("");
                        }}
                        className="rounded-lg border border-[#ded2c7] px-4 py-2.5 text-sm font-semibold text-[#493326] disabled:opacity-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={
                          processing ||
                          (decision === "REJECT" && !reviewNotes.trim())
                        }
                        onClick={submitReview}
                        className="rounded-lg bg-[#241812] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#493326] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {processing
                          ? "Processing..."
                          : decision === "APPROVE"
                            ? "Confirm Approval"
                            : "Confirm Rejection"}
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      <footer className="pb-6 text-center text-xs text-[#9a8d82]">
        KLICL CAMS · Ngozi Zetu, Bidhaa Zetu
      </footer>
    </main>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="mb-3 rounded-lg bg-[#faf7f3] p-3">
      <p className="text-[10px] font-bold uppercase tracking-wider text-[#968a80]">
        {label}
      </p>
      <p className="mt-1 whitespace-pre-wrap text-sm text-[#493326]">
        {value}
      </p>
    </div>
  );
}
