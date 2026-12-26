
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Laptop,
  Monitor,
  Printer,
  Smartphone,
  Package,
  MapPin,
  Building2,
  RefreshCw,
  Wrench,
  AlertCircle,
  ArrowLeft,
} from "lucide-react";

type Asset = {
  id: string;
  assetCode: string;
  name: string;
  description?: string | null;
  manufacturer?: string | null;
  model?: string | null;
  serialNumber?: string | null;
  status: string;
  condition: string;
  category?: { name: string } | null;
  department?: { name: string } | null;
  location?: { name: string } | null;
};

type Assignment = {
  assignmentId: string;
  assignedAt: string;
  notes?: string | null;
  asset: Asset;
};

function getAssetIcon(name: string) {
  const value = name.toLowerCase();

  if (value.includes("laptop")) return Laptop;
  if (value.includes("monitor")) return Monitor;
  if (value.includes("printer")) return Printer;
  if (value.includes("phone")) return Smartphone;

  return Package;
}

export default function MyAssetsPage() {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAssets = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/my-assets", {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to load your assets.");
      }

      setAssignments(data.assets || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading assets."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  return (
    <main className="min-h-screen bg-[#f5f1eb] px-4 py-8 text-[#241812] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/"
              className="mb-4 inline-flex items-center gap-2 text-sm text-[#8a5a35] hover:underline"
            >
              <ArrowLeft size={16} />
              Back to Dashboard
            </Link>

            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#8a5a35]">
              Employee Portal
            </p>

            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
              My Assets
            </h1>

            <p className="mt-2 text-sm text-[#6b625b]">
              View and manage company assets assigned to you.
            </p>
          </div>

          <button
            onClick={loadAssets}
            disabled={loading}
            className="inline-flex items-center gap-2 border border-[#8a5a35] px-4 py-2.5 text-sm font-semibold text-[#8a5a35] transition hover:bg-[#8a5a35] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="border border-[#e1d7cb] bg-white p-5">
            <p className="text-sm text-[#6b625b]">
              Total Assigned Assets
            </p>
            <p className="mt-2 text-3xl font-bold">
              {loading ? "..." : assignments.length}
            </p>
          </div>

          <div className="border border-[#e1d7cb] bg-white p-5">
            <p className="text-sm text-[#6b625b]">
              Assets Under Maintenance
            </p>
            <p className="mt-2 text-3xl font-bold">
              {loading
                ? "..."
                : assignments.filter(
                    (item) =>
                      item.asset.status === "UNDER_MAINTENANCE"
                  ).length}
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-6 flex items-start gap-3 border border-red-200 bg-red-50 p-4 text-red-800">
            <AlertCircle size={20} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Unable to load assets</p>
              <p className="mt-1 text-sm">{error}</p>
            </div>
          </div>
        )}

        {loading ? (
          <div className="border border-[#e1d7cb] bg-white p-12 text-center">
            <RefreshCw
              size={28}
              className="mx-auto animate-spin text-[#8a5a35]"
            />
            <p className="mt-4 text-sm text-[#6b625b]">
              Loading your assigned assets...
            </p>
          </div>
        ) : !error && assignments.length === 0 ? (
          <div className="border border-[#e1d7cb] bg-white p-12 text-center">
            <Package
              size={42}
              className="mx-auto text-[#8a5a35]"
            />
            <h2 className="mt-4 text-xl font-bold">
              No Assets Assigned
            </h2>
            <p className="mt-2 text-sm text-[#6b625b]">
              You currently have no active company asset assignments.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {assignments.map((assignment) => {
              const asset = assignment.asset;
              const AssetIcon = getAssetIcon(asset.name);

              return (
                <article
                  key={assignment.assignmentId}
                  className="flex flex-col border border-[#e1d7cb] bg-white p-5 transition hover:border-[#8a5a35]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center bg-[#f5f1eb] text-[#8a5a35]">
                        <AssetIcon size={24} />
                      </div>

                      <div>
                        <h2 className="font-bold">{asset.name}</h2>
                        <p className="text-xs text-[#8a5a35]">
                          {asset.assetCode}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`whitespace-nowrap px-2 py-1 text-xs font-semibold ${
                        asset.status === "UNDER_MAINTENANCE"
                          ? "bg-amber-100 text-amber-800"
                          : asset.status === "ASSIGNED"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-green-100 text-green-800"
                      }`}
                    >
                      {asset.status.replaceAll("_", " ")}
                    </span>
                  </div>

                  <div className="my-5 space-y-3 text-sm">
                    <div className="flex items-center gap-2 text-[#6b625b]">
                      <Package size={16} />
                      <span>
                        Category: {asset.category?.name || "N/A"}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[#6b625b]">
                      <Building2 size={16} />
                      <span>
                        Department: {asset.department?.name || "N/A"}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[#6b625b]">
                      <MapPin size={16} />
                      <span>
                        Location: {asset.location?.name || "N/A"}
                      </span>
                    </div>

                    <div className="border-t border-[#eee6de] pt-3">
                      <p className="text-xs text-[#8a8179]">
                        Manufacturer / Model
                      </p>
                      <p className="mt-1 font-medium">
                        {[asset.manufacturer, asset.model]
                          .filter(Boolean)
                          .join(" / ") || "N/A"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-[#8a8179]">
                        Serial Number
                      </p>
                      <p className="mt-1 font-medium">
                        {asset.serialNumber || "N/A"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-[#8a8179]">
                        Condition
                      </p>
                      <p className="mt-1 font-medium">
                        {asset.condition.replaceAll("_", " ")}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-[#8a8179]">
                        Assigned Date
                      </p>
                      <p className="mt-1 font-medium">
                        {new Date(
                          assignment.assignedAt
                        ).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <div className="mt-auto space-y-3 border-t border-[#eee6de] pt-4">
  <Link
    href={`/assets/${encodeURIComponent(asset.id)}`}
    className="flex w-full items-center justify-center gap-2 border border-[#8a5a35] px-4 py-3 text-sm font-semibold text-[#8a5a35] transition hover:bg-[#f5f1eb]"
  >
    <Package size={17} />
    View Asset Details
  </Link>

  <Link
    href={`/maintenance/report?assetId=${encodeURIComponent(asset.id)}`}
    className="flex w-full items-center justify-center gap-2 bg-[#8a5a35] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#241812]"
  >
    <Wrench size={17} />
    Report Maintenance
  </Link>
</div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
