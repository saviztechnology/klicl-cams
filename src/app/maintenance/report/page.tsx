
"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Wrench,
  Send,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from "lucide-react";

type Asset = {
  id: string;
  assetCode: string;
  name: string;
  status: string;
  category?: {
    name: string;
  } | null;
};

type Assignment = {
  assignmentId: string;
  asset: Asset;
};

function ReportMaintenanceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const selectedAssetId = searchParams.get("assetId") || "";

  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assetId, setAssetId] = useState(selectedAssetId);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState("CORRECTIVE");

  const [loadingAssets, setLoadingAssets] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    async function loadAssets() {
      try {
        const response = await fetch("/api/my-assets", {
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Failed to load assets.");
        }

        const availableAssignments: Assignment[] = data.assets || [];

        setAssignments(availableAssignments);

        if (
          selectedAssetId &&
          availableAssignments.some(
            (item) => item.asset.id === selectedAssetId
          )
        ) {
          setAssetId(selectedAssetId);
        } else if (!selectedAssetId && availableAssignments.length > 0) {
          setAssetId(availableAssignments[0].asset.id);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load your assigned assets."
        );
      } finally {
        setLoadingAssets(false);
      }
    }

    void loadAssets();
  }, [selectedAssetId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!assetId || !title.trim() || !description.trim()) {
      setError("Please complete all required fields.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/maintenance", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          assetId,
          title: title.trim(),
          description: description.trim(),
          type,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Failed to submit maintenance request."
        );
      }

      setSuccess("Maintenance request submitted successfully.");
      setTitle("");
      setDescription("");
      setType("CORRECTIVE");

      setTimeout(() => {
        router.push("/my-assets");
      }, 1800);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f1eb] px-4 py-8 text-[#241812] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/my-assets"
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-[#8a5a35] hover:underline"
        >
          <ArrowLeft size={17} />
          Back to My Assets
        </Link>

        <div className="mb-7">
          <div className="mb-4 flex h-14 w-14 items-center justify-center bg-[#8a5a35] text-white">
            <Wrench size={27} />
          </div>

          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#8a5a35]">
            Employee Portal
          </p>

          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
            Report Maintenance
          </h1>

          <p className="mt-2 text-sm text-[#6b625b]">
            Submit a maintenance request for a company asset assigned to you.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-6 border border-[#e1d7cb] bg-white p-5 sm:p-8"
        >
          {error && (
            <div className="flex items-start gap-3 border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <AlertCircle size={19} className="mt-0.5 shrink-0" />
              <p>{error}</p>
            </div>
          )}

          {success && (
            <div className="flex items-start gap-3 border border-green-200 bg-green-50 p-4 text-sm text-green-800">
              <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
              <p>{success}</p>
            </div>
          )}

          <div>
            <label
              htmlFor="assetId"
              className="mb-2 block text-sm font-semibold"
            >
              Select Asset <span className="text-red-600">*</span>
            </label>

            {loadingAssets ? (
              <div className="flex items-center gap-2 border border-[#e1d7cb] p-3 text-sm text-[#6b625b]">
                <Loader2 size={17} className="animate-spin" />
                Loading your assets...
              </div>
            ) : assignments.length === 0 ? (
              <div className="border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                You have no active assigned assets.
              </div>
            ) : (
              <select
                id="assetId"
                value={assetId}
                onChange={(event) => setAssetId(event.target.value)}
                required
                className="w-full border border-[#d8cec3] bg-white px-4 py-3 text-sm outline-none focus:border-[#8a5a35]"
              >
                <option value="">Choose an asset</option>

                {assignments.map((item) => (
                  <option
                    key={item.assignmentId}
                    value={item.asset.id}
                  >
                    {item.asset.assetCode} - {item.asset.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label
              htmlFor="type"
              className="mb-2 block text-sm font-semibold"
            >
              Maintenance Type <span className="text-red-600">*</span>
            </label>

            <select
              id="type"
              value={type}
              onChange={(event) => setType(event.target.value)}
              required
              className="w-full border border-[#d8cec3] bg-white px-4 py-3 text-sm outline-none focus:border-[#8a5a35]"
            >
              <option value="CORRECTIVE">
                Corrective - Repair existing fault
              </option>
              <option value="PREVENTIVE">
                Preventive - Routine maintenance
              </option>
              <option value="EMERGENCY">
                Emergency - Urgent breakdown
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="title"
              className="mb-2 block text-sm font-semibold"
            >
              Problem Title <span className="text-red-600">*</span>
            </label>

            <input
              id="title"
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={150}
              required
              placeholder="e.g. Laptop not powering on"
              className="w-full border border-[#d8cec3] px-4 py-3 text-sm outline-none focus:border-[#8a5a35]"
            />
          </div>

          <div>
            <label
              htmlFor="description"
              className="mb-2 block text-sm font-semibold"
            >
              Problem Description <span className="text-red-600">*</span>
            </label>

            <textarea
              id="description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={3000}
              rows={6}
              required
              placeholder="Describe the problem, when it started, and any error messages..."
              className="w-full resize-y border border-[#d8cec3] px-4 py-3 text-sm outline-none focus:border-[#8a5a35]"
            />

            <p className="mt-1 text-right text-xs text-[#8a8179]">
              {description.length}/3000 characters
            </p>
          </div>

          <div className="border-l-4 border-[#8a5a35] bg-[#f5f1eb] p-4">
            <p className="text-sm font-semibold">
              Approval Process
            </p>
            <p className="mt-1 text-xs leading-5 text-[#6b625b]">
              Your request will be sent to the responsible Head Custodian
              for review. The asset will only enter maintenance after
              approval.
            </p>
          </div>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Link
              href="/my-assets"
              className="border border-[#d8cec3] px-5 py-3 text-center text-sm font-semibold transition hover:bg-[#f5f1eb]"
            >
              Cancel
            </Link>

            <button
              type="submit"
              disabled={
                submitting ||
                loadingAssets ||
                assignments.length === 0 ||
                !assetId
              }
              className="inline-flex items-center justify-center gap-2 bg-[#8a5a35] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#241812] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <Send size={17} />
                  Submit Maintenance Request
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}

export default function ReportMaintenancePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#f5f1eb] px-4 py-8 text-[#241812]">
          <div className="mx-auto max-w-3xl">
            Loading maintenance report...
          </div>
        </main>
      }
    >
      <ReportMaintenanceContent />
    </Suspense>
  );
}
