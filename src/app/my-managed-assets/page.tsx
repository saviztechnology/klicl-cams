"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import QRCode from "qrcode";
import jsPDF from "jspdf";

type Asset = {
  id: string;
  assetCode: string;
  name: string;
  manufacturer: string | null;
  model: string | null;
  serialNumber: string | null;
  purchaseDate: string | null;
  purchasePrice: string | number | null;
  currency: string;
  warrantyUntil: string | null;
  status: string;
  condition: string;
  createdAt: string;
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
    type: string;
  } | null;
  assignments: {
    id: string;
    assignedAt: string;
    notes: string | null;
    assignedTo: {
      id: string;
      employeeNo: string;
      fullName: string;
      jobTitle: string;
      department: {
        name: string;
      } | null;
    };
  }[];
};

type ApiResponse = {
  success: boolean;
  message?: string;
  headCustodian?: {
    fullName: string;
    role: string;
  };
  categories?: {
    id: string;
    name: string;
    code: string;
  }[];
  assets?: Asset[];
  count?: number;
};

const statusLabels: Record<string, string> = {
  AVAILABLE: "Available",
  ASSIGNED: "Assigned",
  UNDER_MAINTENANCE: "Under Maintenance",
  DISPOSED: "Disposed",
  LOST: "Lost",
};

const conditionLabels: Record<string, string> = {
  NEW: "New",
  GOOD: "Good",
  FAIR: "Fair",
  POOR: "Poor",
  DAMAGED: "Damaged",
};

function formatDate(value: string | null) {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatMoney(value: string | number | null, currency: string) {
  if (value === null || value === undefined) return "—";

  return `${currency} ${Number(value).toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function MyManagedAssetsPage() {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [stickerLoading, setStickerLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [conditionFilter, setConditionFilter] = useState("ALL");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");

  useEffect(() => {
    let active = true;

    async function loadAssets() {
      try {
        const response = await fetch("/api/my-managed-assets", {
          method: "GET",
          cache: "no-store",
        });

        const result: ApiResponse = await response.json();

        if (response.status === 401) {
          const returnTo = `${window.location.pathname}${window.location.search}`;
          window.location.href = `/login?callbackUrl=${encodeURIComponent(returnTo)}`;
          return;
        }

        if (!response.ok || !result.success) {
          throw new Error(result.message || "Failed to load managed assets.");
        }

        if (active) setData(result);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Something went wrong."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadAssets();

    return () => {
      active = false;
    };
  }, []);

  const assets = data?.assets ?? [];
  const categories = data?.categories ?? [];

  const departments = useMemo(
    () =>
      Array.from(
        new Map(
          assets
            .filter((asset) => asset.department)
            .map((asset) => [asset.department!.id, asset.department!])
        ).values()
      ),
    [assets]
  );

  const filteredAssets = useMemo(() => {
    const term = search.trim().toLowerCase();

    return assets.filter((asset) => {
      const matchesSearch =
        !term ||
        asset.assetCode.toLowerCase().includes(term) ||
        asset.name.toLowerCase().includes(term) ||
        (asset.serialNumber ?? "").toLowerCase().includes(term) ||
        (asset.manufacturer ?? "").toLowerCase().includes(term) ||
        (asset.model ?? "").toLowerCase().includes(term);

      const matchesCategory =
        categoryFilter === "ALL" || asset.category.id === categoryFilter;

      const matchesStatus =
        statusFilter === "ALL" || asset.status === statusFilter;

      const matchesCondition =
        conditionFilter === "ALL" || asset.condition === conditionFilter;

      const matchesDepartment =
        departmentFilter === "ALL" ||
        asset.department?.id === departmentFilter;

      return (
        matchesSearch &&
        matchesCategory &&
        matchesStatus &&
        matchesCondition &&
        matchesDepartment
      );
    });
  }, [
    assets,
    search,
    categoryFilter,
    statusFilter,
    conditionFilter,
    departmentFilter,
  ]);

  const stats = {
    total: assets.length,
    available: assets.filter((a) => a.status === "AVAILABLE").length,
    assigned: assets.filter((a) => a.status === "ASSIGNED").length,
    maintenance: assets.filter((a) => a.status === "UNDER_MAINTENANCE").length,
  };

  // QR URL is tied to the real database asset ID and current application host.
  function getAssetUrl(asset: Asset) {
    if (typeof window === "undefined") return `/assets/${asset.id}`;
    return `${window.location.origin}/assets/${asset.id}`;
  }

  async function downloadAssetSticker(asset: Asset) {
    setStickerLoading(true);

    try {
      const assetUrl = getAssetUrl(asset);
      const qrDataUrl = await QRCode.toDataURL(assetUrl, {
        errorCorrectionLevel: "H",
        margin: 1,
        width: 700,
        type: "image/png",
      });

      // CR80 standard ID-card dimensions: 85.6 mm x 54 mm.
      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: [85.6, 54],
      });

      // White background and thin KLICL-brown frame.
      pdf.setFillColor(255, 255, 255);
      pdf.rect(0, 0, 85.6, 54, "F");
      pdf.setDrawColor(138, 90, 53);
      pdf.setLineWidth(0.35);
      pdf.rect(1, 1, 83.6, 52);

      // Official logo from public/klicl-logo.png.
      const logoResponse = await fetch("/klicl-logo.png");
      if (!logoResponse.ok) {
        throw new Error("Could not load /klicl-logo.png from the public folder.");
      }
      const logoBlob = await logoResponse.blob();
      const logoDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read KLICL logo."));
        reader.readAsDataURL(logoBlob);
      });

      pdf.addImage(logoDataUrl, "PNG", 3, 2.5, 9, 9);

      // Company name and slogan.
      pdf.setTextColor(36, 24, 18);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(5.7);
      pdf.text(
        "KILIMANJARO INTERNATIONAL LEATHER INDUSTRIES CO. LTD",
        13.5,
        5.8,
        { maxWidth: 68 }
      );
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(5.5);
      pdf.text("Ngozi Zetu, Bidhaa Zetu.", 13.5, 9.2);

      pdf.setDrawColor(220, 210, 200);
      pdf.line(3, 13, 82.5, 13);

      // System-issued Asset Code is taken directly from the database record.
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.3);
      pdf.setTextColor(138, 90, 53);
      const codeLines = pdf.splitTextToSize(`ASSET CODE: ${asset.assetCode}`, 78);
      pdf.text(codeLines, 3, 17);

      // Asset-specific QR code.
      pdf.addImage(qrDataUrl, "PNG", 3, 20, 27, 27);

      // Asset details.
      const detailsX = 33;
      const detailsWidth = 48;
      let y = 22;

      const addDetail = (label: string, value: string) => {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(5.6);
        pdf.setTextColor(73, 51, 38);
        pdf.text(`${label}:`, detailsX, y);

        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(50, 43, 38);
        const lines = pdf.splitTextToSize(value || "—", detailsWidth - 14);
        pdf.text(lines, detailsX + 14, y);
        y += Math.max(4.1, lines.length * 2.8);
      };

      addDetail("Asset", asset.name);
      addDetail("Model", asset.model || "—");
      addDetail("Serial", asset.serialNumber || "—");
      addDetail("Department", asset.department?.name || "—");
      addDetail("Location", asset.location?.name || "—");

      const safeCode = asset.assetCode.replace(/[^a-z0-9-_]/gi, "_");
      pdf.save(`${safeCode}-sticker.pdf`);
    } catch (err) {
      console.error("Sticker generation failed:", err);
      alert(
        err instanceof Error
          ? `Sticker generation failed: ${err.message}`
          : "Sticker generation failed. Please try again."
      );
    } finally {
      setStickerLoading(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5f1eb]">
        <p className="text-sm font-semibold text-[#8a5a35]">
          Loading managed assets...
        </p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen bg-[#f5f1eb] p-6">
        <div className="mx-auto max-w-3xl rounded-xl border border-red-200 bg-white p-6">
          <h1 className="font-bold text-[#241812]">
            Unable to load managed assets
          </h1>
          <p className="mt-2 text-sm text-red-600">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 rounded-lg bg-[#8a5a35] px-4 py-2 text-sm font-semibold text-white"
          >
            Try Again
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f5f1eb]">
      <header className="border-b border-[#e8dfd6] bg-white px-5 py-5 sm:px-8">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/"
              className="text-xs font-semibold text-[#8a5a35] hover:underline"
            >
              Dashboard
            </Link>

            <h1 className="mt-2 text-2xl font-bold text-[#241812]">
              My Managed Assets
            </h1>

            <p className="mt-1 text-sm text-[#81766d]">
              Assets under {data?.headCustodian?.fullName ?? "your"} management.
            </p>
          </div>

          <div className="rounded-lg border border-[#eadfd4] bg-[#faf7f3] px-4 py-2">
            <p className="text-xs font-semibold text-[#493326]">
              {data?.headCustodian?.role?.replaceAll("_", " ")}
            </p>
            <p className="mt-1 text-xs text-[#8b8178]">
              {categories.length} managed categories
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] space-y-7 px-5 py-7 sm:px-8">
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Total Assets", value: stats.total },
            { label: "Available", value: stats.available },
            { label: "Assigned", value: stats.assigned },
            { label: "Under Maintenance", value: stats.maintenance },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-[#e9e3dc] bg-white p-5 shadow-sm"
            >
              <p className="text-sm text-[#81766d]">{item.label}</p>
              <p className="mt-3 text-3xl font-bold text-[#241812]">
                {item.value.toLocaleString()}
              </p>
            </div>
          ))}
        </section>

        <section className="rounded-xl border border-[#e9e3dc] bg-white p-5 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-[#241812]">Managed Categories</h2>
              <p className="mt-1 text-xs text-[#81766d]">
                Categories assigned to your account.
              </p>
            </div>
            <span className="rounded-lg bg-[#f5f1eb] px-3 py-2 text-sm font-bold text-[#8a5a35]">
              {categories.length} Categories
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {categories.map((category) => (
              <span
                key={category.id}
                className="rounded-lg border border-[#eadfd4] bg-[#faf7f3] px-3 py-2 text-xs font-semibold text-[#493326]"
              >
                {category.name} ({category.code})
              </span>
            ))}

            {categories.length === 0 && (
              <p className="text-sm text-[#81766d]">
                No categories are currently assigned to your account.
              </p>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-[#e9e3dc] bg-white p-5 shadow-sm">
          <div className="mb-5">
            <h2 className="font-bold text-[#241812]">Asset Register</h2>
            <p className="mt-1 text-sm text-[#81766d]">
              Search and filter assets under your responsibility.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, name, serial..."
              className="rounded-lg border border-[#ded2c7] px-3 py-2.5 text-sm outline-none focus:border-[#8a5a35] xl:col-span-2"
            />

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-[#ded2c7] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#8a5a35]"
            >
              <option value="ALL">All Categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>

            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="rounded-lg border border-[#ded2c7] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#8a5a35]"
            >
              <option value="ALL">All Departments</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-[#ded2c7] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#8a5a35]"
            >
              <option value="ALL">All Statuses</option>
              {Object.entries(statusLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={conditionFilter}
              onChange={(e) => setConditionFilter(e.target.value)}
              className="rounded-lg border border-[#ded2c7] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#8a5a35]"
            >
              <option value="ALL">All Conditions</option>
              {Object.entries(conditionLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#81766d]">
              Showing {filteredAssets.length} of {assets.length} assets
            </p>

            <button
              type="button"
              onClick={() => {
                setSearch("");
                setCategoryFilter("ALL");
                setDepartmentFilter("ALL");
                setStatusFilter("ALL");
                setConditionFilter("ALL");
              }}
              className="text-xs font-bold text-[#8a5a35] hover:underline"
            >
              Clear Filters
            </button>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#eee6de] text-[10px] uppercase tracking-wider text-[#8b8178]">
                  <th className="py-3 pr-4">Asset Code</th>
                  <th className="py-3 pr-4">Asset Name</th>
                  <th className="py-3 pr-4">Category</th>
                  <th className="py-3 pr-4">Department</th>
                  <th className="py-3 pr-4">Assigned To</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Condition</th>
                  <th className="py-3 pr-4">Location</th>
                  <th className="py-3">Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredAssets.map((asset) => {
                  const assignment = asset.assignments[0];

                  return (
                    <tr
                      key={asset.id}
                      className="border-b border-[#f2ede8] last:border-0 hover:bg-[#faf7f3]"
                    >
                      <td className="py-4 pr-4 font-bold text-[#8a5a35]">
                        {asset.assetCode}
                      </td>

                      <td className="py-4 pr-4">
                        <p className="font-semibold text-[#493326]">
                          {asset.name}
                        </p>
                        <p className="mt-1 text-xs text-[#968a80]">
                          {[asset.manufacturer, asset.model]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </p>
                      </td>

                      <td className="py-4 pr-4 text-[#6f6258]">
                        {asset.category.name}
                      </td>

                      <td className="py-4 pr-4 text-[#6f6258]">
                        {asset.department?.name || "—"}
                      </td>

                      <td className="py-4 pr-4 text-[#6f6258]">
                        {assignment ? (
                          <>
                            <p className="font-medium">
                              {assignment.assignedTo.fullName}
                            </p>
                            <p className="mt-1 text-xs text-[#968a80]">
                              {assignment.assignedTo.employeeNo}
                            </p>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>

                      <td className="py-4 pr-4">
                        <span className="rounded-full bg-[#f5f1eb] px-2.5 py-1 text-xs font-semibold text-[#493326]">
                          {statusLabels[asset.status] || asset.status}
                        </span>
                      </td>

                      <td className="py-4 pr-4 text-[#6f6258]">
                        {conditionLabels[asset.condition] || asset.condition}
                      </td>

                      <td className="py-4 pr-4 text-[#6f6258]">
                        {asset.location?.name || "—"}
                      </td>

                      <td className="py-4">
                        <button
                          type="button"
                          onClick={() => setSelectedAsset(asset)}
                          className="inline-flex items-center bg-[#8a5a35] px-3 py-2 text-xs font-semibold text-white hover:bg-[#704529]"
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  );
                })}

                {filteredAssets.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-12 text-center">
                      <p className="font-semibold text-[#493326]">
                        No assets found
                      </p>
                      <p className="mt-1 text-xs text-[#81766d]">
                        Try changing your search or filters.
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {selectedAsset && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            onClick={() => setSelectedAsset(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="asset-qr-title"
              className="w-full max-w-lg border border-[#e9e3dc] bg-white p-6 shadow-xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2
                    id="asset-qr-title"
                    className="text-xl font-bold text-[#241812]"
                  >
                    Asset QR Code
                  </h2>
                  <p className="mt-1 text-sm text-[#81766d]">
                    {selectedAsset.name}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedAsset(null)}
                  className="text-2xl font-bold leading-none text-[#81766d] hover:text-[#241812]"
                  aria-label="Close QR code"
                >
                  ×
                </button>
              </div>

              <div className="mt-6 flex flex-col items-center">
                <div className="border border-[#e9e3dc] bg-white p-4">
                  <QRCodeSVG
                    value={getAssetUrl(selectedAsset)}
                    size={200}
                    level="H"
                    includeMargin
                  />
                </div>

                <p className="mt-4 break-all text-center text-sm font-bold text-[#8a5a35]">
                  {selectedAsset.assetCode}
                </p>
                <p className="mt-1 text-center text-xs text-[#81766d]">
                  Scan to open this asset in KLICL CAMS.
                </p>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={stickerLoading}
                  onClick={() => downloadAssetSticker(selectedAsset)}
                  className="bg-[#8a5a35] px-4 py-3 text-sm font-semibold text-white hover:bg-[#704529] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {stickerLoading ? "Generating PDF..." : "Download Sticker (PDF)"}
                </button>

                <Link
                  href={`/assets/${selectedAsset.id}`}
                  className="border border-[#ded2c7] px-4 py-3 text-center text-sm font-semibold text-[#493326] hover:bg-[#faf7f3]"
                >
                  Open Asset Details
                </Link>
              </div>
            </div>
          </div>
        )}

        <footer className="pb-5 text-center text-xs text-[#9a8d82]">
          KLICL CAMS · Ngozi Zetu, Bidhaa Zetu
        </footer>
      </div>
    </main>
  );
}
