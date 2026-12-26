
"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Package,
  Building2,
  User,
  History,
  RefreshCw,
  AlertCircle,
  CalendarDays,
  ShieldCheck,
  Globe,
} from "lucide-react";

type PublicAsset = {
  id: string;
  assetCode: string;
  name: string;
  manufacturer: string | null;
  model: string | null;
  status: string;
  condition: string;
  category: { name: string } | null;
};

type Movement = {
  id: string;
  status: string;
  requestNotes: string | null;
  reviewNotes: string | null;
  requestedAt: string;
  reviewedAt: string | null;
  fromDepartment: { name: string } | null;
  toDepartment: { name: string } | null;
  fromLocation: { name: string } | null;
  toLocation: { name: string } | null;
  requestedBy: { fullName: string } | null;
  reviewedBy: { fullName: string } | null;
};

type FullAsset = PublicAsset & {
  description: string | null;
  serialNumber: string | null;
  purchaseDate: string | null;
  purchasePrice: string | number | null;
  currency: string | null;
  warrantyUntil: string | null;
  createdAt: string;
  category: { name: string; code: string } | null;
  department: { name: string } | null;
  location: { name: string } | null;
  assignments: {
    id: string;
    assignedAt: string;
    status: string;
    assignedTo: {
      employeeNo: string;
      fullName: string;
      jobTitle: string | null;
      department: { name: string } | null;
    } | null;
  }[];
  movements: Movement[];
};

function formatDate(value: string | null | undefined) {
  if (!value) return "N/A";
  return new Date(value).toLocaleString();
}

function statusStyle(status: string) {
  switch (status) {
    case "APPROVED":
      return "bg-green-100 text-green-800";
    case "REJECTED":
      return "bg-red-100 text-red-800";
    case "PENDING":
      return "bg-amber-100 text-amber-800";
    default:
      return "bg-gray-100 text-gray-700";
  }
}

function Info({
  label,
  value,
}: {
  label: string;
  value?: string | null;
}) {
  return (
    <div>
      <p className="text-xs text-[#8a8179]">{label}</p>
      <p className="mt-1 break-words text-sm font-medium">
        {value || "N/A"}
      </p>
    </div>
  );
}

function AssetDetailsContent() {
  const params = useParams<{ id: string }>();
  const assetId = params.id;

  const [publicAsset, setPublicAsset] = useState<PublicAsset | null>(null);
  const [fullAsset, setFullAsset] = useState<FullAsset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadAsset() {
      setLoading(true);
      setError("");
      setPublicAsset(null);
      setFullAsset(null);

      try {
        // First: load only public information.
        const publicResponse = await fetch(
          `/api/public/assets/${encodeURIComponent(assetId)}`,
          { cache: "no-store" }
        );

        const publicData = await publicResponse.json();

        if (!publicResponse.ok || !publicData.success) {
          throw new Error(
            publicData.message || "Failed to load asset."
          );
        }

        if (!active) return;

        setPublicAsset(publicData.asset);

        // Second: try to load private information.
        // The API itself checks login and role permissions.
        try {
          const privateResponse = await fetch(
            `/api/assets/${encodeURIComponent(assetId)}`,
            { cache: "no-store" }
          );

          if (privateResponse.ok) {
            const privateData = await privateResponse.json();

            if (active && privateData.success && privateData.asset) {
              setFullAsset(privateData.asset);
            }
          }

          // 401 or 403: remain in public view.
        } catch (privateError) {
          console.error("PRIVATE_ASSET_DETAILS_ERROR:", privateError);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Something went wrong."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    if (assetId) {
      void loadAsset();
    }

    return () => {
      active = false;
    };
  }, [assetId]);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5f1eb] text-[#241812]">
        <div className="text-center">
          <RefreshCw
            className="mx-auto animate-spin text-[#8a5a35]"
            size={32}
          />
          <p className="mt-3 text-sm">Loading asset details...</p>
        </div>
      </main>
    );
  }

  if (error || !publicAsset) {
    return (
      <main className="min-h-screen bg-[#f5f1eb] px-4 py-10 text-[#241812]">
        <div className="mx-auto max-w-3xl border border-red-200 bg-white p-6">
          <div className="flex items-center gap-2 font-semibold text-red-700">
            <AlertCircle size={20} />
            Unable to load asset
          </div>

          <p className="mt-2 text-sm text-gray-600">
            {error || "Asset not found."}
          </p>

          <Link
            href="/"
            className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#8a5a35] hover:underline"
          >
            <ArrowLeft size={16} />
            Back to Dashboard
          </Link>
        </div>
      </main>
    );
  }

  const asset = fullAsset;
  const activeAssignment = asset?.assignments.find(
    (assignment) => assignment.status === "ACTIVE"
  );

  return (
    <main className="min-h-screen bg-[#f5f1eb] px-4 py-8 text-[#241812] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[#8a5a35] hover:underline"
        >
          <ArrowLeft size={17} />
          Back to Dashboard
        </Link>

        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#8a5a35]">
              Asset Details
            </p>

            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
              {publicAsset.name}
            </h1>

            <p className="mt-2 text-sm text-[#6b625b]">
              Asset Code: {publicAsset.assetCode}
            </p>
          </div>

          <span className="bg-[#8a5a35] px-4 py-2 text-sm font-semibold text-white">
            {publicAsset.status.replaceAll("_", " ")}
          </span>
        </div>

        {asset ? (
          <div className="mb-7 flex items-center gap-3 border border-green-200 bg-green-50 p-4 text-green-800">
            <ShieldCheck size={22} />
            <div>
              <p className="text-sm font-bold">
                Authorized Full Access
              </p>
              <p className="text-xs">
                You are viewing the complete asset information available to your account.
              </p>
            </div>
          </div>
        ) : (
          <div className="mb-7 flex items-center gap-3 border border-[#e1d7cb] bg-white p-4 text-[#6b625b]">
            <Globe size={22} className="text-[#8a5a35]" />
            <div>
              <p className="text-sm font-bold text-[#241812]">
                Public Asset Information
              </p>
              <p className="text-xs">
                Only basic asset information is displayed. Sign in with an authorized account to access more details.
              </p>
            </div>
          </div>
        )}

        <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="border border-[#e1d7cb] bg-white p-6">
            <div className="mb-5 flex items-center gap-3">
              <Package className="text-[#8a5a35]" size={22} />
              <h2 className="text-lg font-bold">Asset Information</h2>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Info label="Asset Name" value={publicAsset.name} />
              <Info label="Asset Code" value={publicAsset.assetCode} />
              <Info label="Category" value={publicAsset.category?.name} />
              <Info label="Manufacturer" value={publicAsset.manufacturer} />
              <Info label="Model" value={publicAsset.model} />
              <Info
                label="Status"
                value={publicAsset.status.replaceAll("_", " ")}
              />
              <Info
                label="Condition"
                value={publicAsset.condition.replaceAll("_", " ")}
              />
            </div>

            {asset && (
              <>
                <div className="mt-5 grid grid-cols-1 gap-5 border-t border-[#eee6de] pt-5 sm:grid-cols-2">
                  <Info
                    label="Category Code"
                    value={asset.category?.code}
                  />
                  <Info
                    label="Serial Number"
                    value={asset.serialNumber}
                  />
                  <Info
                    label="Purchase Date"
                    value={formatDate(asset.purchaseDate)}
                  />
                  <Info
                    label="Purchase Price"
                    value={
                      asset.purchasePrice == null
                        ? "N/A"
                        : `${asset.currency || ""} ${asset.purchasePrice}`
                    }
                  />
                  <Info
                    label="Warranty Until"
                    value={formatDate(asset.warrantyUntil)}
                  />
                  <Info
                    label="Date Registered"
                    value={formatDate(asset.createdAt)}
                  />
                </div>

                {asset.description && (
                  <div className="mt-5 border-t border-[#eee6de] pt-4">
                    <p className="text-xs text-[#8a8179]">Description</p>
                    <p className="mt-1 text-sm">{asset.description}</p>
                  </div>
                )}
              </>
            )}
          </div>

          {asset && (
            <div className="space-y-5">
              <div className="border border-[#e1d7cb] bg-white p-6">
                <div className="mb-5 flex items-center gap-3">
                  <Building2 className="text-[#8a5a35]" size={22} />
                  <h2 className="text-lg font-bold">Current Location</h2>
                </div>

                <Info label="Department" value={asset.department?.name} />

                <div className="mt-4">
                  <Info label="Location" value={asset.location?.name} />
                </div>
              </div>

              <div className="border border-[#e1d7cb] bg-white p-6">
                <div className="mb-5 flex items-center gap-3">
                  <User className="text-[#8a5a35]" size={22} />
                  <h2 className="text-lg font-bold">Current Assignment</h2>
                </div>

                {activeAssignment?.assignedTo ? (
                  <div className="space-y-3">
                    <Info
                      label="Assigned Employee"
                      value={activeAssignment.assignedTo.fullName}
                    />
                    <Info
                      label="Employee Number"
                      value={activeAssignment.assignedTo.employeeNo}
                    />
                    <Info
                      label="Job Title"
                      value={activeAssignment.assignedTo.jobTitle}
                    />
                    <Info
                      label="Employee Department"
                      value={activeAssignment.assignedTo.department?.name}
                    />
                    <Info
                      label="Assigned Date"
                      value={formatDate(activeAssignment.assignedAt)}
                    />
                  </div>
                ) : (
                  <p className="text-sm text-[#6b625b]">
                    This asset has no active assignment.
                  </p>
                )}
              </div>
            </div>
          )}
        </section>

        {asset && (
          <section className="mt-7 border border-[#e1d7cb] bg-white p-5 sm:p-7">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <History className="text-[#8a5a35]" size={24} />
                <div>
                  <h2 className="text-xl font-bold">Movement History</h2>
                  <p className="text-sm text-[#6b625b]">
                    Permanent record of all movement requests for this asset.
                  </p>
                </div>
              </div>

              <span className="bg-[#f5f1eb] px-3 py-2 text-sm font-semibold">
                {asset.movements.length} Records
              </span>
            </div>

            {asset.movements.length === 0 ? (
              <div className="border border-dashed border-[#d8cabb] p-8 text-center">
                <History
                  className="mx-auto text-[#8a5a35]"
                  size={32}
                />
                <p className="mt-3 font-semibold">
                  No Movement History
                </p>
                <p className="mt-1 text-sm text-[#6b625b]">
                  No movement requests have been recorded for this asset.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {asset.movements.map((movement, index) => (
                  <article
                    key={movement.id}
                    className="border border-[#eee6de] p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#8a5a35]">
                          Movement Record #{asset.movements.length - index}
                        </p>

                        <p className="mt-1 flex items-center gap-2 text-sm text-[#6b625b]">
                          <CalendarDays size={15} />
                          Requested: {formatDate(movement.requestedAt)}
                        </p>
                      </div>

                      <span
                        className={`px-3 py-1.5 text-xs font-bold ${statusStyle(movement.status)}`}
                      >
                        {movement.status}
                      </span>
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="bg-[#f5f1eb] p-4">
                        <p className="mb-3 text-xs font-bold uppercase text-[#8a5a35]">
                          From
                        </p>
                        <Info
                          label="Department"
                          value={movement.fromDepartment?.name}
                        />
                        <div className="mt-3">
                          <Info
                            label="Location"
                            value={movement.fromLocation?.name}
                          />
                        </div>
                      </div>

                      <div className="bg-[#f5f1eb] p-4">
                        <p className="mb-3 text-xs font-bold uppercase text-[#8a5a35]">
                          To
                        </p>
                        <Info
                          label="Department"
                          value={movement.toDepartment?.name}
                        />
                        <div className="mt-3">
                          <Info
                            label="Location"
                            value={movement.toLocation?.name}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Info
                        label="Requested By"
                        value={movement.requestedBy?.fullName}
                      />
                      <Info
                        label="Reviewed By"
                        value={movement.reviewedBy?.fullName}
                      />
                      <Info
                        label="Reviewed At"
                        value={formatDate(movement.reviewedAt)}
                      />
                    </div>

                    {movement.requestNotes && (
                      <div className="mt-4 border-t border-[#eee6de] pt-4">
                        <p className="text-xs font-semibold text-[#8a8179]">
                          Request Notes
                        </p>
                        <p className="mt-1 text-sm">
                          {movement.requestNotes}
                        </p>
                      </div>
                    )}

                    {movement.reviewNotes && (
                      <div className="mt-4 border-t border-[#eee6de] pt-4">
                        <p className="text-xs font-semibold text-[#8a8179]">
                          Review Notes
                        </p>
                        <p className="mt-1 text-sm">
                          {movement.reviewNotes}
                        </p>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
export default function AssetDetailsPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#f5f1eb]">
          <p className="text-sm font-semibold text-[#8a5a35]">
            Loading asset details...
          </p>
        </main>
      }
    >
      <AssetDetailsContent />
    </Suspense>
  );
}
