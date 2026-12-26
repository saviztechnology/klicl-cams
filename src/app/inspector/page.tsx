
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ClipboardList,
  PackageCheck,
  MapPin,
  Building2,
  Tag,
  RefreshCw,
  LogOut,
  CalendarDays,
  AlertCircle,
  LoaderCircle,
  ShieldCheck,
  Search,
  ScanLine,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Save,
  ArrowLeft,
  Package,
  ClipboardCheck,
  Info,
} from "lucide-react";
import { signOut } from "next-auth/react";

type Assignment = {
  id: string;
  exercise: {
    id: string;
    exerciseNo: string;
    title: string;
    description: string | null;
    status: string;
    startDate: string;
    endDate: string;
  };
  scope: {
    category: { id: string; name: string; code: string } | null;
    department: { id: string; name: string; code: string } | null;
    location: {
      id: string;
      name: string;
      code: string | null;
      type: string;
    } | null;
  };
  notes: string | null;
  assignedAt: string;
  completedAt: string | null;
  verificationSummary: {
    totalVerificationRecords: number;
    verifiedAssets: number;
  };
};

type DashboardData = {
  inspector: {
    id: string;
    username: string;
    fullName: string;
  };
  summary: {
    totalAssignments: number;
  };
  assignments: Assignment[];
};

type Asset = {
  id: string;
  assetCode: string;
  name: string;
  description: string | null;
  manufacturer: string | null;
  model: string | null;
  serialNumber: string | null;
  status: string;
  condition: string;
  categoryId: string;
  departmentId: string | null;
  locationId: string | null;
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
    code: string | null;
  } | null;
  verification: Verification | null;
  verificationProgress: string;
};

type Verification = {
  id: string;
  assetId: string | null;
  status: VerificationStatus;
  observedCondition: string | null;
  observedAssetCode: string | null;
  observedName: string | null;
  observedLocation: string | null;
  notes: string | null;
  createdAt: string;
};

type VerificationStatus =
  | "VERIFIED"
  | "MISSING"
  | "CONDITION_MISMATCH"
  | "LOCATION_MISMATCH"
  | "DETAILS_MISMATCH"
  | "NOT_IN_REGISTER"
  | "EXCLUDED";

type AssetCondition = "NEW" | "GOOD" | "FAIR" | "POOR" | "DAMAGED";

type AssetsResponse = {
  assignment: {
    id: string;
    notes: string | null;
    scope: {
      categoryId: string | null;
      departmentId: string | null;
      locationId: string | null;
    };
  };
  exercise: {
    id: string;
    exerciseNo: string;
    title: string;
    status: string;
    startDate: string;
    endDate: string;
  };
  summary: {
    totalAssets: number;
    verifiedAssets: number;
    pendingAssets: number;
  };
  assets: Asset[];
};

const verificationOptions: {
  value: VerificationStatus;
  label: string;
  description: string;
}[] = [
  {
    value: "VERIFIED",
    label: "Verified",
    description: "Asset found and details match the register.",
  },
  {
    value: "MISSING",
    label: "Missing",
    description: "Asset could not be physically located.",
  },
  {
    value: "CONDITION_MISMATCH",
    label: "Condition mismatch",
    description: "Physical condition differs from the register.",
  },
  {
    value: "LOCATION_MISMATCH",
    label: "Location mismatch",
    description: "Asset is physically located elsewhere.",
  },
  {
    value: "DETAILS_MISMATCH",
    label: "Details mismatch",
    description: "Asset identification details do not match.",
  },
  {
    value: "EXCLUDED",
    label: "Excluded",
    description: "Asset is excluded from this exercise.",
  },
];

const conditionOptions: AssetCondition[] = [
  "NEW",
  "GOOD",
  "FAIR",
  "POOR",
  "DAMAGED",
];

function statusLabel(status: string) {
  return status.replaceAll("_", " ");
}

function statusColor(status: string) {
  switch (status) {
    case "VERIFIED":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "MISSING":
      return "bg-red-50 text-red-700 border-red-200";
    case "CONDITION_MISMATCH":
    case "LOCATION_MISMATCH":
    case "DETAILS_MISMATCH":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "EXCLUDED":
      return "bg-gray-100 text-gray-600 border-gray-200";
    default:
      return "bg-blue-50 text-blue-700 border-blue-200";
  }
}

export default function InspectorDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [selectedAssignment, setSelectedAssignment] =
    useState<Assignment | null>(null);
  const [workspace, setWorkspace] = useState<AssetsResponse | null>(null);
  const [assetsLoading, setAssetsLoading] = useState(false);
  const [assetsError, setAssetsError] = useState("");

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"ALL" | "PENDING" | "RECORDED">("ALL");
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);

  const [verificationStatus, setVerificationStatus] =
    useState<VerificationStatus>("VERIFIED");
  const [observedCondition, setObservedCondition] =
    useState<AssetCondition>("GOOD");
  const [observedLocation, setObservedLocation] = useState("");
  const [notes, setNotes] = useState("");

  const [saving, setSaving] = useState(false);
  const [submittingAssignment, setSubmittingAssignment] = useState(false);
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [unregisteredCode, setUnregisteredCode] = useState("");
  const [unregisteredName, setUnregisteredName] = useState("");
  const [unregisteredCondition, setUnregisteredCondition] =
    useState<AssetCondition>("GOOD");
  const [unregisteredLocation, setUnregisteredLocation] = useState("");
  const [unregisteredNotes, setUnregisteredNotes] = useState("");

  const searchRef = useRef<HTMLInputElement>(null);

  const loadAssignments = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      setError("");

      const response = await fetch("/api/inspector/stocktaking", {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Failed to load your stocktaking assignments."
        );
      }

      setData(result);
    } catch (err) {
      console.error("[INSPECTOR DASHBOARD]", err);
      setError(
        err instanceof Error ? err.message : "Unable to load dashboard data."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  const openAssignment = async (assignment: Assignment) => {
    setSelectedAssignment(assignment);
    setWorkspace(null);
    setSelectedAsset(null);
    setSearch("");
    setFilter("ALL");
    setAssetsError("");
    setSuccessMessage("");
    setFormError("");
    setAssetsLoading(true);

    try {
      const response = await fetch(
        `/api/inspector/stocktaking/${assignment.id}/assets`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load assigned assets.");
      }

      setWorkspace(result);
    } catch (err) {
      setAssetsError(
        err instanceof Error ? err.message : "Unable to load assigned assets."
      );
    } finally {
      setAssetsLoading(false);
    }
  };

  const resetVerificationForm = () => {
    setVerificationStatus("VERIFIED");
    setObservedCondition("GOOD");
    setObservedLocation("");
    setNotes("");
    setFormError("");
    setSuccessMessage("");
  };

  const chooseAsset = (asset: Asset) => {
    if (asset.verification) return;

    setSelectedAsset(asset);
    setVerificationStatus("VERIFIED");
    setObservedCondition(
      conditionOptions.includes(asset.condition as AssetCondition)
        ? (asset.condition as AssetCondition)
        : "GOOD"
    );
    setObservedLocation(asset.location?.name ?? "");
    setNotes("");
    setFormError("");
    setSuccessMessage("");
  };

  const saveVerification = async () => {
    if (!selectedAssignment || !selectedAsset) return;

    if (
      verificationStatus === "VERIFIED" &&
      !observedCondition
    ) {
      setFormError("Please select the observed asset condition.");
      return;
    }

    setSaving(true);
    setFormError("");
    setSuccessMessage("");

    try {
      const response = await fetch(
        `/api/inspector/stocktaking/${selectedAssignment.id}/verify`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            assetId: selectedAsset.id,
            status: verificationStatus,
            observedCondition,
            observedLocation,
            notes,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to save verification.");
      }

      const verification = result.verification as Verification;

      setWorkspace((current) => {
        if (!current) return current;

        const updatedAssets = current.assets.map((asset) =>
          asset.id === selectedAsset.id
            ? {
                ...asset,
                verification,
                verificationProgress: "VERIFIED",
              }
            : asset
        );

        const recorded = updatedAssets.filter(
          (asset) => asset.verification
        ).length;

        return {
          ...current,
          assets: updatedAssets,
          summary: {
            totalAssets: updatedAssets.length,
            verifiedAssets: recorded,
            pendingAssets: updatedAssets.length - recorded,
          },
        };
      });

      setSelectedAsset(null);
      resetVerificationForm();
      setSuccessMessage("Verification saved successfully.");

      await loadAssignments(true);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Unable to save verification."
      );
    } finally {
      setSaving(false);
    }
  };

  const saveUnregisteredAsset = async () => {
    if (!selectedAssignment) return;

    if (!unregisteredCode.trim() || !unregisteredName.trim()) {
      setFormError("Asset code and asset name are required.");
      return;
    }

    setSaving(true);
    setFormError("");
    setSuccessMessage("");

    try {
      const response = await fetch(
        `/api/inspector/stocktaking/${selectedAssignment.id}/verify`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "NOT_IN_REGISTER",
            observedAssetCode: unregisteredCode.trim(),
            observedName: unregisteredName.trim(),
            observedCondition: unregisteredCondition,
            observedLocation: unregisteredLocation,
            notes: unregisteredNotes,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to record unregistered asset.");
      }

      setUnregisteredCode("");
      setUnregisteredName("");
      setUnregisteredCondition("GOOD");
      setUnregisteredLocation("");
      setUnregisteredNotes("");
      setSuccessMessage("Unregistered asset recorded successfully.");

      await openAssignment(selectedAssignment);
      await loadAssignments(true);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Unable to record asset."
      );
    } finally {
      setSaving(false);
    }
  };

  const submitAssignment = async () => {
  if (!selectedAssignment || !workspace) return;

  if (workspace.summary.pendingAssets > 0) {
    setFormError(
      `You still have ${workspace.summary.pendingAssets} registered assets pending verification.`
    );
    return;
  }

  const confirmed = window.confirm(
    "Are you sure you want to submit this stocktaking assignment to the Head Custodian for review? You will not be able to continue editing it."
  );

  if (!confirmed) return;

  setSubmittingAssignment(true);
  setFormError("");
  setSuccessMessage("");

  try {
    const response = await fetch(
      `/api/inspector/stocktaking/${selectedAssignment.id}/submit`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Unable to submit assignment.");
    }

    setSuccessMessage(result.message || "Assignment submitted successfully.");

    await loadAssignments(true);

    setSelectedAssignment(null);
    setWorkspace(null);
    setSelectedAsset(null);
  } catch (err) {
    setFormError(
      err instanceof Error ? err.message : "Unable to submit assignment."
    );
  } finally {
    setSubmittingAssignment(false);
  }
};

  const totalVerified =
    data?.assignments.reduce(
      (total, item) => total + item.verificationSummary.verifiedAssets,
      0
    ) ?? 0;

  const totalRecords =
    data?.assignments.reduce(
      (total, item) =>
        total + item.verificationSummary.totalVerificationRecords,
      0
    ) ?? 0;

  const filteredAssets = useMemo(() => {
    if (!workspace) return [];

    const query = search.trim().toLowerCase();

    return workspace.assets.filter((asset) => {
      const matchesSearch =
        !query ||
        [
          asset.assetCode,
          asset.name,
          asset.serialNumber ?? "",
          asset.model ?? "",
          asset.manufacturer ?? "",
          asset.location?.name ?? "",
        ].some((value) => value.toLowerCase().includes(query));

      const matchesFilter =
        filter === "ALL" ||
        (filter === "PENDING" && !asset.verification) ||
        (filter === "RECORDED" && !!asset.verification);

      return matchesSearch && matchesFilter;
    });
  }, [workspace, search, filter]);

  return (
    <main className="min-h-screen bg-[#f4f6f8] text-[#172536]">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <img
              src="/klicl-logo.png"
              alt="KLICL Logo"
              className="h-12 w-auto object-contain"
            />
            <div>
              <h1 className="text-lg font-bold tracking-wide">KLICL CAMS</h1>
              <p className="text-[10px] font-semibold tracking-[0.18em] text-gray-500">
                INSPECTOR WORKSPACE
              </p>
            </div>
          </div>

          <button
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-600 transition hover:bg-gray-50 hover:text-red-600"
          >
            <LogOut size={17} />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        {!selectedAssignment ? (
          <>
            <section className="mb-8 rounded-2xl bg-[#172536] p-6 text-white shadow-sm sm:p-8">
              <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
                <div>
                  <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-[#d4b48c]">
                    STOCKTAKING OPERATIONS
                  </p>
                  <h2 className="text-2xl font-bold sm:text-3xl">
                    Welcome, {data?.inspector.fullName || "Inspector"}
                  </h2>
                  <p className="mt-3 max-w-2xl text-sm leading-6 text-gray-300">
                    Manage assigned stocktaking exercises and record physical
                    asset verification findings.
                  </p>
                </div>
                <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-white/10">
                  <ShieldCheck size={30} className="text-[#d4b48c]" />
                </div>
              </div>
            </section>

            {error && (
              <div className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                <AlertCircle size={20} className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold">Unable to load assignments</p>
                  <p className="mt-1">{error}</p>
                  <button
                    onClick={() => loadAssignments(true)}
                    className="mt-3 font-semibold underline"
                  >
                    Try again
                  </button>
                </div>
              </div>
            )}

            <section className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-gray-600">
                    My Assignments
                  </p>
                  <ClipboardList className="text-blue-600" size={22} />
                </div>
                <p className="mt-4 text-3xl font-bold">
                  {loading ? "—" : data?.summary.totalAssignments ?? 0}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  Active assigned exercises
                </p>
              </div>

              <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-gray-600">
                    Verification Records
                  </p>
                  <PackageCheck className="text-emerald-600" size={22} />
                </div>
                <p className="mt-4 text-3xl font-bold">
                  {loading ? "—" : totalRecords}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  Records submitted across assignments
                </p>
              </div>

              <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-5 shadow-sm sm:col-span-2 lg:col-span-1">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-gray-600">
                    Registered Assets Verified
                  </p>
                  <ShieldCheck className="text-amber-600" size={22} />
                </div>
                <p className="mt-4 text-3xl font-bold">
                  {loading ? "—" : totalVerified}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  Registered assets with verification records
                </p>
              </div>
            </section>

            <section className="rounded-2xl border border-gray-200 bg-white shadow-sm">
              <div className="flex flex-col justify-between gap-4 border-b border-gray-100 px-5 py-5 sm:flex-row sm:items-center sm:px-7">
                <div>
                  <h3 className="text-lg font-bold">
                    My Stocktaking Assignments
                  </h3>
                  <p className="mt-1 text-sm text-gray-500">
                    Exercises assigned to your Inspector account.
                  </p>
                </div>
                <button
                  onClick={() => loadAssignments(true)}
                  disabled={refreshing || loading}
                  className="flex items-center justify-center gap-2 rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-semibold transition hover:bg-gray-50 disabled:opacity-50"
                >
                  {refreshing ? (
                    <LoaderCircle size={17} className="animate-spin" />
                  ) : (
                    <RefreshCw size={17} />
                  )}
                  Refresh
                </button>
              </div>

              <div className="p-5 sm:p-7">
                {loading ? (
                  <div className="flex flex-col items-center py-14 text-gray-500">
                    <LoaderCircle
                      size={30}
                      className="mb-3 animate-spin text-[#a77c49]"
                    />
                    <p className="text-sm">Loading your assignments...</p>
                  </div>
                ) : data?.assignments.length ? (
                  <div className="space-y-4">
                    {data.assignments.map((assignment) => (
                      <article
                        key={assignment.id}
                        className="rounded-xl border border-gray-200 p-5 transition hover:border-[#b58b5b]/60 hover:shadow-sm"
                      >
                        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-md bg-[#172536] px-3 py-1 text-xs font-bold text-white">
                                {assignment.exercise.exerciseNo}
                              </span>
                              <span className="rounded-md bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                                {assignment.exercise.status}
                              </span>
                            </div>

                            <h4 className="mt-3 text-lg font-bold">
                              {assignment.exercise.title}
                            </h4>

                            {assignment.exercise.description && (
                              <p className="mt-1 text-sm text-gray-500">
                                {assignment.exercise.description}
                              </p>
                            )}

                            <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                              {assignment.scope.location && (
                                <div className="flex items-start gap-2 text-gray-600">
                                  <MapPin size={17} className="mt-0.5 shrink-0 text-[#a77c49]" />
                                  <span>
                                    <strong>Location: </strong>
                                    {assignment.scope.location.name}
                                  </span>
                                </div>
                              )}

                              {assignment.scope.department && (
                                <div className="flex items-start gap-2 text-gray-600">
                                  <Building2 size={17} className="mt-0.5 shrink-0 text-[#a77c49]" />
                                  <span>
                                    <strong>Department: </strong>
                                    {assignment.scope.department.name}
                                  </span>
                                </div>
                              )}

                              {assignment.scope.category && (
                                <div className="flex items-start gap-2 text-gray-600">
                                  <Tag size={17} className="mt-0.5 shrink-0 text-[#a77c49]" />
                                  <span>
                                    <strong>Category: </strong>
                                    {assignment.scope.category.name}
                                  </span>
                                </div>
                              )}

                              <div className="flex items-start gap-2 text-gray-600">
                                <CalendarDays size={17} className="mt-0.5 shrink-0 text-[#a77c49]" />
                                <span>
                                  <strong>Period: </strong>
                                  {new Date(assignment.exercise.startDate).toLocaleDateString()}{" "}
                                  –{" "}
                                  {new Date(assignment.exercise.endDate).toLocaleDateString()}
                                </span>
                              </div>
                            </div>

                            {assignment.notes && (
                              <p className="mt-4 rounded-lg bg-gray-50 p-3 text-sm text-gray-600">
                                <strong>Assignment notes:</strong>{" "}
                                {assignment.notes}
                              </p>
                            )}
                          </div>

                          <div className="flex shrink-0 flex-col gap-3 lg:min-w-44">
                            <div className="rounded-lg bg-gray-50 p-3">
                              <p className="text-xs text-gray-500">
                                Verification records
                              </p>
                              <p className="mt-1 text-xl font-bold">
                                {assignment.verificationSummary.totalVerificationRecords}
                              </p>
                            </div>
                            <button
                              onClick={() => openAssignment(assignment)}
                              className="flex items-center justify-center gap-2 rounded-lg bg-[#172536] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#263d56]"
                            >
                              Start Inspection
                              <ScanLine size={17} />
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center py-14 text-center">
                    <ClipboardList size={30} className="mb-4 text-gray-400" />
                    <h4 className="font-bold text-gray-700">
                      No Active Assignments
                    </h4>
                    <p className="mt-2 max-w-md text-sm leading-6 text-gray-500">
                      You currently have no active stocktaking assignments.
                      Contact your administrator if you believe an assignment
                      should be available.
                    </p>
                  </div>
                )}
              </div>
            </section>
          </>
        ) : (
          <section>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <button
                onClick={() => {
                  setSelectedAssignment(null);
                  setWorkspace(null);
                  setSelectedAsset(null);
                  setSuccessMessage("");
                  setFormError("");
                  loadAssignments(true);
                }}
                className="flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-[#172536]"
              >
                <ArrowLeft size={18} />
                Back to assignments
              </button>

              <button
                onClick={() => openAssignment(selectedAssignment)}
                disabled={assetsLoading}
                className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-semibold hover:bg-gray-50 disabled:opacity-50"
              >
                <RefreshCw size={16} />
                Refresh assets
              </button>
            </div>

            <div className="mb-6 rounded-2xl bg-[#172536] p-6 text-white">
              <p className="text-xs font-semibold tracking-widest text-[#d4b48c]">
                INSPECTION WORKSPACE
              </p>
              <h2 className="mt-2 text-2xl font-bold">
                {selectedAssignment.exercise.title}
              </h2>
              <p className="mt-1 text-sm text-gray-300">
                Exercise {selectedAssignment.exercise.exerciseNo}
              </p>
              <div className="mt-4 flex flex-wrap gap-3 text-xs text-gray-300">
                {selectedAssignment.scope.category && (
                  <span className="rounded-md bg-white/10 px-3 py-2">
                    Category: {selectedAssignment.scope.category.name}
                  </span>
                )}
                {selectedAssignment.scope.department && (
                  <span className="rounded-md bg-white/10 px-3 py-2">
                    Department: {selectedAssignment.scope.department.name}
                  </span>
                )}
                {selectedAssignment.scope.location && (
                  <span className="rounded-md bg-white/10 px-3 py-2">
                    Location: {selectedAssignment.scope.location.name}
                  </span>
                )}
              </div>
            </div>

            {assetsError && (
              <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                <AlertCircle className="mr-2 inline" size={18} />
                {assetsError}
              </div>
            )}

            {successMessage && (
              <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-700">
                <CheckCircle2 className="mr-2 inline" size={18} />
                {successMessage}
              </div>
            )}

            {assetsLoading ? (
              <div className="rounded-xl border bg-white py-16 text-center">
                <LoaderCircle className="mx-auto mb-3 animate-spin text-[#a77c49]" size={32} />
                <p className="text-sm text-gray-500">Loading assigned assets...</p>
              </div>
            ) : workspace ? (
              <>
                <div className="mb-6 grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-5">
                    <p className="text-sm text-gray-600">Total Assets</p>
                    <p className="mt-2 text-3xl font-bold">{workspace.summary.totalAssets}</p>
                  </div>
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-5">
                    <p className="text-sm text-gray-600">Recorded</p>
                    <p className="mt-2 text-3xl font-bold">{workspace.summary.verifiedAssets}</p>
                  </div>
                  <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-5">
                    <p className="text-sm text-gray-600">Pending</p>
                    <p className="mt-2 text-3xl font-bold">{workspace.summary.pendingAssets}</p>
                  </div>
                </div>

                <div className="mb-6 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-800">
                  <Info size={18} className="mr-2 inline" />
                  Scan a QR/barcode using a scanner connected as a keyboard, or
                  search using the asset code, name or serial number. Scanning
                  identifies an asset; always physically inspect it before
                  recording your findings.
                </div>

                <div className="mb-6 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
                  <div className="rounded-2xl border border-gray-200 bg-white p-5">
                    <h3 className="mb-4 flex items-center gap-2 font-bold">
                      <Search size={19} />
                      Find an assigned asset
                    </h3>

                    <div className="relative">
                      <ScanLine className="absolute left-3 top-3 text-gray-400" size={19} />
                      <input
                        ref={searchRef}
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Scan barcode or enter asset code..."
                        className="w-full rounded-lg border border-gray-300 py-3 pl-10 pr-3 text-sm outline-none focus:border-[#a77c49] focus:ring-2 focus:ring-[#a77c49]/10"
                      />
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {(["ALL", "PENDING", "RECORDED"] as const).map((item) => (
                        <button
                          key={item}
                          onClick={() => setFilter(item)}
                          className={`rounded-lg px-3 py-2 text-xs font-bold ${
                            filter === item
                              ? "bg-[#172536] text-white"
                              : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                          }`}
                        >
                          {item === "ALL" ? "All assets" : item === "PENDING" ? "Pending" : "Recorded"}
                        </button>
                      ))}
                    </div>

                    <div className="mt-4 max-h-[440px] space-y-2 overflow-y-auto">
                      {filteredAssets.length ? (
                        filteredAssets.map((asset) => (
                          <button
                            key={asset.id}
                            onClick={() => chooseAsset(asset)}
                            disabled={!!asset.verification}
                            className={`w-full rounded-xl border p-4 text-left transition ${
                              asset.verification
                                ? "cursor-not-allowed border-gray-100 bg-gray-50 opacity-75"
                                : selectedAsset?.id === asset.id
                                ? "border-[#a77c49] bg-amber-50"
                                : "border-gray-200 hover:border-[#a77c49] hover:bg-gray-50"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="font-bold">{asset.assetCode}</p>
                                <p className="mt-1 text-sm text-gray-700">{asset.name}</p>
                                <p className="mt-1 text-xs text-gray-500">
                                  {asset.serialNumber || "No serial number"}
                                  {asset.location ? ` • ${asset.location.name}` : ""}
                                </p>
                              </div>
                              {asset.verification ? (
                                <span className={`shrink-0 rounded-md border px-2 py-1 text-[10px] font-bold ${statusColor(asset.verification.status)}`}>
                                  {statusLabel(asset.verification.status)}
                                </span>
                              ) : (
                                <span className="shrink-0 rounded-md bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-700">
                                  PENDING
                                </span>
                              )}
                            </div>
                          </button>
                        ))
                      ) : (
                        <p className="py-8 text-center text-sm text-gray-500">
                          No matching assets found.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-gray-200 bg-white p-5">
                    {selectedAsset ? (
                      <>
                        <div className="mb-4 flex items-center justify-between">
                          <h3 className="flex items-center gap-2 font-bold">
                            <ClipboardCheck size={19} />
                            Physical verification
                          </h3>
                          <button
                            onClick={() => {
                              setSelectedAsset(null);
                              resetVerificationForm();
                            }}
                            className="text-xs font-semibold text-gray-500 hover:text-red-600"
                          >
                            Close
                          </button>
                        </div>

                        <div className="mb-5 rounded-xl bg-gray-50 p-4">
                          <p className="text-xs font-semibold text-gray-500">REGISTER INFORMATION</p>
                          <p className="mt-2 font-bold">{selectedAsset.assetCode}</p>
                          <p className="text-sm">{selectedAsset.name}</p>
                          <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-gray-600">
                            <p>Model: {selectedAsset.model || "—"}</p>
                            <p>Serial: {selectedAsset.serialNumber || "—"}</p>
                            <p>Condition: {selectedAsset.condition}</p>
                            <p>Status: {selectedAsset.status}</p>
                            <p className="col-span-2">
                              Location: {selectedAsset.location?.name || "—"}
                            </p>
                          </div>
                        </div>

                        <label className="mb-2 block text-sm font-semibold">
                          Inspection result
                        </label>
                        <select
                          value={verificationStatus}
                          onChange={(event) => setVerificationStatus(event.target.value as VerificationStatus)}
                          className="mb-2 w-full rounded-lg border border-gray-300 p-3 text-sm"
                        >
                          {verificationOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <p className="mb-4 text-xs text-gray-500">
                          {verificationOptions.find((option) => option.value === verificationStatus)?.description}
                        </p>

                        <label className="mb-2 block text-sm font-semibold">
                          Observed physical condition
                        </label>
                        <select
                          value={observedCondition}
                          onChange={(event) => setObservedCondition(event.target.value as AssetCondition)}
                          className="mb-4 w-full rounded-lg border border-gray-300 p-3 text-sm"
                        >
                          {conditionOptions.map((condition) => (
                            <option key={condition} value={condition}>{condition}</option>
                          ))}
                        </select>

                        <label className="mb-2 block text-sm font-semibold">
                          Observed physical location
                        </label>
                        <input
                          value={observedLocation}
                          onChange={(event) => setObservedLocation(event.target.value)}
                          maxLength={200}
                          placeholder="Where did you physically find this asset?"
                          className="mb-4 w-full rounded-lg border border-gray-300 p-3 text-sm"
                        />

                        <label className="mb-2 block text-sm font-semibold">
                          Inspection notes
                        </label>
                        <textarea
                          value={notes}
                          onChange={(event) => setNotes(event.target.value)}
                          maxLength={2000}
                          rows={4}
                          placeholder="Describe your findings..."
                          className="w-full rounded-lg border border-gray-300 p-3 text-sm"
                        />

                        {formError && (
                          <p className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">
                            <AlertCircle className="mr-1 inline" size={15} />
                            {formError}
                          </p>
                        )}

                        <button
                          onClick={saveVerification}
                          disabled={saving}
                          className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#172536] px-4 py-3 text-sm font-bold text-white hover:bg-[#263d56] disabled:opacity-50"
                        >
                          {saving ? <LoaderCircle className="animate-spin" size={18} /> : <Save size={18} />}
                          {saving ? "Saving..." : "Save Verification"}
                        </button>
                      </>
                    ) : (
                      <div className="flex min-h-[300px] flex-col items-center justify-center text-center">
                        <Package size={38} className="mb-3 text-gray-300" />
                        <h3 className="font-bold text-gray-700">Select an asset</h3>
                        <p className="mt-2 max-w-xs text-sm leading-6 text-gray-500">
                          Choose an asset from the list to compare its register
                          details with the physical asset.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
                  <div className="mb-4">
                    <h3 className="flex items-center gap-2 font-bold">
                      <AlertTriangle size={19} className="text-amber-600" />
                      Asset found but not in the register
                    </h3>
                    <p className="mt-1 text-sm text-gray-500">
                      Use this section when you physically find an asset that
                      has no matching official Asset Register record.
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-2 block text-sm font-semibold">Observed asset code *</label>
                      <input
                        value={unregisteredCode}
                        onChange={(event) => setUnregisteredCode(event.target.value)}
                        maxLength={100}
                        placeholder="Enter observed asset code"
                        className="w-full rounded-lg border border-gray-300 p-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-2 block text-sm font-semibold">Observed asset name *</label>
                      <input
                        value={unregisteredName}
                        onChange={(event) => setUnregisteredName(event.target.value)}
                        maxLength={200}
                        placeholder="Enter asset name"
                        className="w-full rounded-lg border border-gray-300 p-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-2 block text-sm font-semibold">Physical condition</label>
                      <select
                        value={unregisteredCondition}
                        onChange={(event) => setUnregisteredCondition(event.target.value as AssetCondition)}
                        className="w-full rounded-lg border border-gray-300 p-3 text-sm"
                      >
                        {conditionOptions.map((condition) => (
                          <option key={condition} value={condition}>{condition}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-2 block text-sm font-semibold">Physical location</label>
                      <input
                        value={unregisteredLocation}
                        onChange={(event) => setUnregisteredLocation(event.target.value)}
                        maxLength={200}
                        placeholder="Where was it found?"
                        className="w-full rounded-lg border border-gray-300 p-3 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-2 block text-sm font-semibold">Notes</label>
                      <textarea
                        value={unregisteredNotes}
                        onChange={(event) => setUnregisteredNotes(event.target.value)}
                        maxLength={2000}
                        rows={3}
                        placeholder="Describe the asset and your findings..."
                        className="w-full rounded-lg border border-gray-300 p-3 text-sm"
                      />
                    </div>
                  </div>

                  <button
                    onClick={saveUnregisteredAsset}
                    disabled={saving}
                    className="mt-4 flex items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-5 py-3 text-sm font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                  >
                    {saving ? <LoaderCircle className="animate-spin" size={17} /> : <Save size={17} />}
                    Record Unregistered Asset
                  </button>
                </div>

                <div className="mt-6 rounded-xl border border-gray-200 bg-white p-5">
                  <h3 className="font-bold">Inspection progress</h3>
                  <div className="mt-3 h-3 overflow-hidden rounded-full bg-gray-100">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{
                        width: `${
                          workspace.summary.totalAssets
                            ? (workspace.summary.verifiedAssets / workspace.summary.totalAssets) * 100
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-gray-500">
                    {workspace.summary.verifiedAssets} of {workspace.summary.totalAssets} registered assets have verification records.
                  </p>
                  <p className="mt-3 text-xs text-gray-500">
                    This progress is informational. Assignment submission and
                    Head Custodian review will be enabled after their workflow
                    endpoints are confirmed.
                  </p>
                </div>
                <div className="mt-6 rounded-xl border border-emerald-200 bg-white p-5">
  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
    <div>
      <h3 className="font-bold text-gray-800">
        Submit Stocktaking Assignment
      </h3>
      <p className="mt-1 text-sm text-gray-500">
        Submit your completed physical inspection findings for Head Custodian review.
      </p>
    </div>

    <button
      onClick={submitAssignment}
      disabled={
        submittingAssignment ||
        saving ||
        workspace.summary.totalAssets === 0 ||
        workspace.summary.pendingAssets > 0
      }
      className="flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-gray-300"
    >
      {submittingAssignment ? (
        <LoaderCircle size={18} className="animate-spin" />
      ) : (
        <CheckCircle2 size={18} />
      )}
      {submittingAssignment ? "Submitting..." : "Submit Assignment"}
    </button>
  </div>

  {workspace.summary.pendingAssets > 0 && (
    <p className="mt-3 text-xs font-medium text-amber-700">
      Complete all {workspace.summary.pendingAssets} pending registered asset inspections before submission.
    </p>
  )}

  {workspace.summary.pendingAssets === 0 &&
    workspace.summary.totalAssets > 0 && (
      <p className="mt-3 text-xs font-medium text-emerald-700">
        All registered assets have verification records. Your assignment is ready for submission.
      </p>
    )}
</div>

              </>
            ) : null}
          </section>
        )}

        <footer className="mt-8 pb-5 text-center text-xs text-gray-400">
          KILIMANJARO INTERNATIONAL LEATHER INDUSTRIES CO. LTD
          <br />
          Ngozi Zetu, Bidhaa Zetu.
        </footer>
      </div>
    </main>
  );
}
