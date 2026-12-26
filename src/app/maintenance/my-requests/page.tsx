"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type MaintenanceRequest = {
  id: string;
  title: string;
  description: string | null;
  type: string;
  status: string;
  reportedAt: string;
  reviewedAt: string | null;
  reviewNotes: string | null;
  completionDescription: string | null;
  completionSubmittedAt: string | null;
  providerType: string | null;
  technicianName: string | null;
  serviceCompany: string | null;
  cost: string | number | null;
  currency: string;
  completedAt: string | null;
  returnToServiceNotes: string | null;
  asset: {
    id: string;
    name: string;
    assetCode: string;
    category: { name: string };
    department: { name: string } | null;
    location: { name: string } | null;
  };
  reviewedBy: { fullName: string } | null;
};

const statusLabels: Record<string, string> = {
  REPORTED: "Submitted – Awaiting Review",
  REJECTED: "Rejected",
  IN_PROGRESS: "Maintenance In Progress",
  COMPLETION_SUBMITTED: "Completion Awaiting Approval",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export default function MyMaintenanceRequestsPage() {
  const [requests, setRequests] = useState<MaintenanceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadRequests() {
      try {
        const response = await fetch("/api/maintenance/my-requests");
        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Failed to load requests.");
        }

        setRequests(data.requests);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Something went wrong."
        );
      } finally {
        setLoading(false);
      }
    }

    loadRequests();
  }, []);

  function formatDate(date: string | null) {
    if (!date) return "—";
    return new Date(date).toLocaleString();
  }

  function statusColor(status: string) {
    switch (status) {
      case "COMPLETED":
        return "bg-green-100 text-green-800";
      case "REJECTED":
      case "CANCELLED":
        return "bg-red-100 text-red-800";
      case "IN_PROGRESS":
        return "bg-blue-100 text-blue-800";
      case "COMPLETION_SUBMITTED":
        return "bg-purple-100 text-purple-800";
      default:
        return "bg-amber-100 text-amber-800";
    }
  }

  if (loading) {
    return <main className="p-8">Loading maintenance requests...</main>;
  }

  return (
    <main className="min-h-screen bg-gray-50 p-6 md:p-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              My Maintenance Requests
            </h1>
            <p className="mt-1 text-sm text-gray-600">
              Track the maintenance requests you have submitted.
            </p>
          </div>

          <Link
            href="/my-assets"
            className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white"
          >
            Back to My Assets
          </Link>
        </div>

        {error && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
            {error}
          </div>
        )}

        {!error && requests.length === 0 && (
          <div className="rounded-xl border bg-white p-8 text-center">
            <h2 className="font-semibold text-gray-800">
              No maintenance requests yet
            </h2>
            <p className="mt-2 text-sm text-gray-500">
              Your submitted maintenance requests will appear here.
            </p>
          </div>
        )}

        <div className="space-y-5">
          {requests.map((request) => (
            <section
              key={request.id}
              className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    {request.title}
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    {request.asset.assetCode} — {request.asset.name}
                  </p>
                </div>

                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${statusColor(
                    request.status
                  )}`}
                >
                  {statusLabels[request.status] || request.status}
                </span>
              </div>

              <div className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-gray-500">Maintenance Type</p>
                  <p className="font-medium text-gray-900">
                    {request.type}
                  </p>
                </div>

                <div>
                  <p className="text-gray-500">Category</p>
                  <p className="font-medium text-gray-900">
                    {request.asset.category.name}
                  </p>
                </div>

                <div>
                  <p className="text-gray-500">Department</p>
                  <p className="font-medium text-gray-900">
                    {request.asset.department?.name || "—"}
                  </p>
                </div>

                <div>
                  <p className="text-gray-500">Location</p>
                  <p className="font-medium text-gray-900">
                    {request.asset.location?.name || "—"}
                  </p>
                </div>

                <div>
                  <p className="text-gray-500">Reported At</p>
                  <p className="font-medium text-gray-900">
                    {formatDate(request.reportedAt)}
                  </p>
                </div>

                <div>
                  <p className="text-gray-500">Reviewed By</p>
                  <p className="font-medium text-gray-900">
                    {request.reviewedBy?.fullName || "Not reviewed"}
                  </p>
                </div>
              </div>

              {request.description && (
                <div className="mt-4 border-t pt-4">
                  <p className="text-sm font-medium text-gray-700">
                    Problem Description
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-gray-600">
                    {request.description}
                  </p>
                </div>
              )}

              {request.reviewNotes && (
                <div className="mt-4 rounded-lg bg-amber-50 p-4">
                  <p className="text-sm font-semibold text-amber-900">
                    Review Notes
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-amber-800">
                    {request.reviewNotes}
                  </p>
                </div>
              )}

              {request.completionDescription && (
                <div className="mt-4 border-t pt-4">
                  <p className="text-sm font-semibold text-gray-800">
                    Completion Details
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-gray-600">
                    {request.completionDescription}
                  </p>

                  <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                    <p>
                      <span className="text-gray-500">Provider: </span>
                      {request.providerType || "—"}
                    </p>
                    <p>
                      <span className="text-gray-500">Technician: </span>
                      {request.technicianName ||
                        request.serviceCompany ||
                        "—"}
                    </p>
                    <p>
                      <span className="text-gray-500">Cost: </span>
                      {request.cost !== null
                        ? `${request.currency} ${request.cost}`
                        : "—"}
                    </p>
                    <p>
                      <span className="text-gray-500">
                        Completion Submitted:{" "}
                      </span>
                      {formatDate(request.completionSubmittedAt)}
                    </p>
                  </div>
                </div>
              )}

              {request.returnToServiceNotes && (
                <div className="mt-4 rounded-lg bg-green-50 p-4">
                  <p className="text-sm font-semibold text-green-900">
                    Return to Service Notes
                  </p>
                  <p className="mt-1 text-sm text-green-800">
                    {request.returnToServiceNotes}
                  </p>
                </div>
              )}

              {request.completedAt && (
                <p className="mt-4 text-xs text-gray-500">
                  Completed: {formatDate(request.completedAt)}
                </p>
              )}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
