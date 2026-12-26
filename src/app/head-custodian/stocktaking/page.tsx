
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { signOut } from "next-auth/react";
import {
  ShieldCheck, ClipboardCheck, ClipboardList, CheckCircle2,
  RotateCcw, AlertTriangle, Search, RefreshCw, LogOut,
  LoaderCircle, AlertCircle, XCircle, Eye, X, Tag, User,
  MapPin, CalendarDays, Building2, FileText, Clock,
} from "lucide-react";

type ReviewDecision = "CONFIRMED" | "RETURNED" | "DISPUTED";

type Review = {
  id: string;
  decision: ReviewDecision;
  notes: string | null;
  reviewedAt: string;
  reviewedBy: {
    id: string;
    fullName: string;
    username: string;
  };
};

type Category = {
  id: string;
  name: string;
  code: string;
};

type Verification = {
  id: string;
  status: string;
  observedCondition: string | null;
  observedAssetCode: string | null;
  observedName: string | null;
  observedLocation: string | null;
  notes: string | null;
  expectedSnapshot: unknown;
  observedSnapshot: unknown;
  createdAt: string;
  exercise: {
    id: string;
    exerciseNo: string;
    title: string;
    status: string;
  };
  assignment: {
  id: string;
  completedAt: string | null;
  inspector: {
      id: string;
      fullName: string;
      username: string;
    };
  };
  asset: {
    id: string;
    assetCode: string;
    name: string;
    condition: string;
    status: string;
    category: {
      id: string;
      name: string;
      code: string;
    };
    location: {
      id: string;
      name: string;
    } | null;
  } | null;
  stocktakingReviews: Review[];
};

type DashboardData = {
  categories: Category[];
  summary: {
    total: number;
    awaitingReview: number;
    confirmed: number;
    returned: number;
    disputed: number;
  };
  verifications: Verification[];
};

type InboxFilter =
  | "ALL"
  | "AWAITING"
  | "CONFIRMED"
  | "RETURNED"
  | "DISPUTED";

const verificationStatuses = [
  "VERIFIED",
  "MISSING",
  "CONDITION_MISMATCH",
  "LOCATION_MISMATCH",
  "DETAILS_MISMATCH",
  "NOT_IN_REGISTER",
  "EXCLUDED",
];

const decisionOptions: {
  value: ReviewDecision;
  label: string;
  description: string;
}[] = [
  {
    value: "CONFIRMED",
    label: "Confirm",
    description: "Accept the Inspector's verification findings.",
  },
  {
    value: "RETURNED",
    label: "Return",
    description: "Send the verification back for clarification or correction.",
  },
  {
    value: "DISPUTED",
    label: "Dispute",
    description: "Record disagreement with the Inspector's findings.",
  },
];

function readable(value: string | null | undefined) {
  if (!value) return "Not provided";
  return value.replaceAll("_", " ");
}

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not available"
    : date.toLocaleString();
}

function verificationColor(status: string) {
  switch (status) {
    case "VERIFIED":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "MISSING":
      return "border-red-200 bg-red-50 text-red-700";
    case "EXCLUDED":
      return "border-gray-200 bg-gray-100 text-gray-600";
    case "CONDITION_MISMATCH":
    case "LOCATION_MISMATCH":
    case "DETAILS_MISMATCH":
      return "border-amber-200 bg-amber-50 text-amber-700";
    default:
      return "border-blue-200 bg-blue-50 text-blue-700";
  }
}

function decisionColor(decision?: ReviewDecision) {
  switch (decision) {
    case "CONFIRMED":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "RETURNED":
      return "border-amber-200 bg-amber-50 text-amber-700";
    case "DISPUTED":
      return "border-red-200 bg-red-50 text-red-700";
    default:
      return "border-blue-200 bg-blue-50 text-blue-700";
  }
}

function snapshotText(value: unknown) {
  if (value === null || value === undefined) {
    return "No snapshot available";
  }

  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function latestReview(item: Verification) {
  return item.stocktakingReviews?.[0] ?? null;
}

export default function HeadCustodianStocktakingPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<InboxFilter>("ALL");
  const [verificationFilter, setVerificationFilter] = useState("ALL");

  const [selected, setSelected] = useState<Verification | null>(null);
  const [decision, setDecision] =
    useState<ReviewDecision>("CONFIRMED");
  const [reviewNotes, setReviewNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  // Bulk review state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDecision, setBulkDecision] =
    useState<ReviewDecision>("CONFIRMED");
  const [bulkNotes, setBulkNotes] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkError, setBulkError] = useState("");
  const [selectedAssignmentId, setSelectedAssignmentId] =
  useState<string | null>(null);

  const loadReviews = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    setError("");

    try {
      const response = await fetch(
        "/api/head-custodian/stocktaking/reviews",
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to load stocktaking review records."
        );
      }

      setData(result as DashboardData);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load dashboard data."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const openReview = (item: Verification) => {
    setSelected(item);
    setDecision("CONFIRMED");
    setReviewNotes("");
    setFormError("");
    setSuccess("");
  };

  const closeReview = () => {
    setSelected(null);
    setReviewNotes("");
    setFormError("");
  };

  // Individual review
  const submitReview = async () => {
    if (!selected) return;

    if (
      (decision === "RETURNED" || decision === "DISPUTED") &&
      !reviewNotes.trim()
    ) {
      setFormError(
        "Review notes are required when returning or disputing a verification."
      );
      return;
    }

    if (reviewNotes.trim().length > 2000) {
      setFormError("Review notes cannot exceed 2000 characters.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to ${decision.toLowerCase()} this verification?`
    );

    if (!confirmed) return;

    setSaving(true);
    setFormError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/head-custodian/stocktaking/${selected.id}/review`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            decision,
            notes: reviewNotes.trim(),
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to save review.");
      }

      setSuccess(result.message || "Review recorded successfully.");
      closeReview();
      await loadReviews(true);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Unable to save review."
      );
    } finally {
      setSaving(false);
    }
  };

  // Filter verification records
  const filteredVerifications = useMemo(() => {
    if (!data) return [];

    const query = search.trim().toLowerCase();

    return data.verifications.filter((item) => {
      const currentReview = latestReview(item);

      const matchesSearch =
        !query ||
        [
          item.asset?.assetCode ?? "",
          item.asset?.name ?? "",
          item.observedAssetCode ?? "",
          item.observedName ?? "",
          item.assignment.inspector.fullName,
          item.assignment.inspector.username,
          item.exercise.exerciseNo,
          item.exercise.title,
          item.asset?.category.name ?? "",
        ].some((value) => value.toLowerCase().includes(query));

      const matchesDecision =
        filter === "ALL" ||
        (filter === "AWAITING" && !currentReview) ||
        (filter === "CONFIRMED" &&
          currentReview?.decision === "CONFIRMED") ||
        (filter === "RETURNED" &&
          currentReview?.decision === "RETURNED") ||
        (filter === "DISPUTED" &&
          currentReview?.decision === "DISPUTED");

      const matchesVerification =
        verificationFilter === "ALL" ||
        item.status === verificationFilter;

      return matchesSearch && matchesDecision && matchesVerification;
    });
  }, [data, search, filter, verificationFilter]);


  // Group verifications by Inspector assignment
  const assignmentGroups = useMemo(() => {
    const groups = new Map<
      string,
      {
        assignmentId: string;
        inspectorName: string;
        inspectorUsername: string;
        exerciseNo: string;
        exerciseTitle: string;
        completedAt: string | null;
        items: Verification[];
      }
    >();

    for (const item of filteredVerifications) {
      const assignmentId = item.assignment.id;

      if (!groups.has(assignmentId)) {
        groups.set(assignmentId, {
          assignmentId,
          inspectorName: item.assignment.inspector.fullName,
          inspectorUsername: item.assignment.inspector.username,
          exerciseNo: item.exercise.exerciseNo,
          exerciseTitle: item.exercise.title,
          completedAt: item.assignment.completedAt,
          items: [],
        });
      }

      groups.get(assignmentId)!.items.push(item);
    }

    return Array.from(groups.values());
  }, [filteredVerifications]);

  const selectedAssignment = assignmentGroups.find(
    (group) => group.assignmentId === selectedAssignmentId
  );

  const selectableVerifications = useMemo(
    () =>
      selectedAssignment?.items.filter(
        (item) => !latestReview(item)
      ) ?? [],
    [selectedAssignment]
  );

  const allVisibleSelected =
    selectableVerifications.length > 0 &&
    selectableVerifications.every((item) =>
      selectedIds.includes(item.id)
    );

  const toggleSelection = (id: string) => {
    setSelectedIds((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id]
    );

    setBulkError("");
  };

  const toggleSelectAll = () => {
    const visibleIds = selectableVerifications.map((item) => item.id);

    if (allVisibleSelected) {
      setSelectedIds((previous) =>
        previous.filter((id) => !visibleIds.includes(id))
      );
    } else {
      setSelectedIds((previous) =>
        Array.from(new Set([...previous, ...visibleIds]))
      );
    }

    setBulkError("");
  };

  // Bulk review submission
  const submitBulkReview = async () => {
    if (selectedIds.length === 0) {
      const selectedItems =
  data?.verifications.filter((item) =>
    selectedIds.includes(item.id)
  ) ?? [];

const selectedAssignmentIds = new Set(
  selectedItems.map((item) => item.assignment.id)
);

if (
  selectedAssignmentIds.size !== 1 ||
  !selectedAssignmentId ||
  !selectedAssignmentIds.has(selectedAssignmentId)
) {
  setBulkError(
    "Please select records from one Inspector assignment only."
  );
  return;
}

if (selectedItems.some((item) => latestReview(item))) {
  setBulkError(
    "Some selected records have already been reviewed. Refresh and select pending records only."
  );
  return;
}
      setBulkError("Please select at least one verification.");
      return;
    }

    if (
      (bulkDecision === "RETURNED" || bulkDecision === "DISPUTED") &&
      !bulkNotes.trim()
    ) {
      setBulkError(
        "Notes are required when returning or disputing verifications."
      );
      return;
    }

    if (bulkNotes.trim().length > 2000) {
      setBulkError("Bulk review notes cannot exceed 2000 characters.");
      return;
    }

    const confirmed = window.confirm(
      `You are about to ${bulkDecision.toLowerCase()} ${selectedIds.length} verification record(s). Continue?`
    );

    if (!confirmed) return;

    setBulkSaving(true);
    setBulkError("");
    setSuccess("");

    try {
      const response = await fetch(
        "/api/head-custodian/stocktaking/bulk-review",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            verificationIds: selectedIds,
            decision: bulkDecision,
            notes: bulkNotes.trim(),
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to complete bulk review.");
      }

      setSuccess(
        result.message ||
          `${selectedIds.length} verification record(s) reviewed successfully.`
      );

      setSelectedIds([]);
      setBulkNotes("");
      setBulkDecision("CONFIRMED");

      await loadReviews(true);
    } catch (err) {
      setBulkError(
        err instanceof Error
          ? err.message
          : "Unable to complete bulk review."
      );
    } finally {
      setBulkSaving(false);
    }
  };

  const statCards = [
    {
      label: "Total Verifications",
      value: data?.summary.total ?? 0,
      icon: ClipboardList,
      style: "border-blue-100 bg-blue-50/70 text-blue-700",
      description: "Records in your categories",
    },
    {
      label: "Awaiting Review",
      value: data?.summary.awaitingReview ?? 0,
      icon: Clock,
      style: "border-amber-100 bg-amber-50/70 text-amber-700",
      description: "Not yet reviewed",
    },
    {
      label: "Confirmed",
      value: data?.summary.confirmed ?? 0,
      icon: CheckCircle2,
      style: "border-emerald-100 bg-emerald-50/70 text-emerald-700",
      description: "Latest decision confirmed",
    },
    {
      label: "Returned",
      value: data?.summary.returned ?? 0,
      icon: RotateCcw,
      style: "border-orange-100 bg-orange-50/70 text-orange-700",
      description: "Latest decision returned",
    },
    {
      label: "Disputed",
      value: data?.summary.disputed ?? 0,
      icon: AlertTriangle,
      style: "border-red-100 bg-red-50/70 text-red-700",
      description: "Latest decision disputed",
    },
  ];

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
                HEAD CUSTODIAN WORKSPACE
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
        {!selected ? (
          <>
            <section className="mb-8 rounded-2xl bg-[#172536] p-6 text-white shadow-sm sm:p-8">
              <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
                <div>
                  <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-[#d4b48c]">
                    STOCKTAKING GOVERNANCE
                  </p>
                  <h2 className="text-2xl font-bold sm:text-3xl">
                    Head Custodian Review
                  </h2>
                  <p className="mt-3 max-w-2xl text-sm leading-6 text-gray-300">
                    Review physical stocktaking findings submitted by
                    Inspectors, compare register information with observed
                    details, and record your review decision.
                  </p>
                </div>
                <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-white/10">
                  <ShieldCheck size={30} className="text-[#d4b48c]" />
                </div>
              </div>
            </section>

            {success && (
              <div className="mb-6 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
                <CheckCircle2 size={20} className="mt-0.5 shrink-0" />
                {success}
              </div>
            )}

            {error && (
              <div className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                <AlertCircle size={20} className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold">Unable to load review records</p>
                  <p className="mt-1">{error}</p>
                  <button
                    onClick={() => void loadReviews(true)}
                    className="mt-3 font-semibold underline"
                  >
                    Try again
                  </button>
                </div>
              </div>
            )}

            <section className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {statCards.map((card) => {
                const Icon = card.icon;

                return (
                  <div
                    key={card.label}
                    className={`rounded-xl border p-5 shadow-sm ${card.style}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-gray-600">
                        {card.label}
                      </p>
                      <Icon size={22} />
                    </div>
                    <p className="mt-4 text-3xl font-bold text-[#172536]">
                      {loading ? "—" : card.value}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      {card.description}
                    </p>
                  </div>
                );
              })}
            </section>

            <section className="mb-8 rounded-2xl border border-gray-200 bg-white shadow-sm">
              <div className="border-b border-gray-100 px-5 py-5 sm:px-7">
                <h3 className="text-lg font-bold">My Managed Categories</h3>
                <p className="mt-1 text-sm text-gray-500">
                  Categories assigned to your Head Custodian account.
                </p>
              </div>

              <div className="p-5 sm:p-7">
                {loading ? (
                  <p className="text-sm text-gray-500">
                    Loading managed categories...
                  </p>
                ) : data?.categories.length ? (
                  <div className="flex flex-wrap gap-3">
                    {data.categories.map((category) => (
                      <div
                        key={category.id}
                        className="flex items-center gap-3 rounded-xl border border-[#e7d8c5] bg-[#fbf8f3] px-4 py-3"
                      >
                        <Tag size={18} className="text-[#a77c49]" />
                        <div>
                          <p className="text-sm font-bold text-[#172536]">
                            {category.name}
                          </p>
                          <p className="text-xs text-gray-500">
                            {category.code}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
                    No asset categories are currently assigned to your
                    Head Custodian account. Contact the Administrator.
                  </div>
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-gray-200 bg-white shadow-sm">
              <div className="flex flex-col justify-between gap-4 border-b border-gray-100 px-5 py-5 sm:flex-row sm:items-center sm:px-7">
                <div>
                  <h3 className="text-lg font-bold">
                    Stocktaking Verification Inbox
                  </h3>
                  <p className="mt-1 text-sm text-gray-500">
                    Review Inspector findings for your managed categories.
                  </p>
                </div>

                <button
                  onClick={() => void loadReviews(true)}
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

              <div className="space-y-4 p-5 sm:p-7">
                <div className="grid gap-3 lg:grid-cols-[1fr_220px]">
                  <div className="relative">
                    <Search
                      size={18}
                      className="absolute left-3 top-3 text-gray-400"
                    />
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search asset code, name, Inspector or exercise..."
                      className="w-full rounded-lg border border-gray-300 py-3 pl-10 pr-3 text-sm outline-none focus:border-[#a77c49] focus:ring-2 focus:ring-[#a77c49]/10"
                    />
                  </div>

                  <select
                    value={verificationFilter}
                    onChange={(event) =>
                      setVerificationFilter(event.target.value)
                    }
                    className="rounded-lg border border-gray-300 px-3 py-3 text-sm outline-none focus:border-[#a77c49]"
                  >
                    <option value="ALL">All verification statuses</option>
                    {verificationStatuses.map((status) => (
                      <option key={status} value={status}>
                        {readable(status)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      "ALL",
                      "AWAITING",
                      "CONFIRMED",
                      "RETURNED",
                      "DISPUTED",
                    ] as InboxFilter[]
                  ).map((item) => (
                    <button
                      key={item}
                      onClick={() => setFilter(item)}
                      className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
                        filter === item
                          ? "bg-[#172536] text-white"
                          : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                      }`}
                    >
                      {item === "ALL"
                        ? "All records"
                        : item === "AWAITING"
                          ? "Awaiting review"
                          : readable(item)}
                    </button>
                  ))}
                </div>

                {/* BULK REVIEW PANEL */}
                <div className="rounded-xl border border-[#e7d8c5] bg-[#fbf8f3] p-4 sm:p-5">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <h4 className="font-bold text-[#172536]">
                        Bulk Review Actions
                      </h4>
                      <p className="mt-1 text-xs text-gray-600">
  Select one Inspector assignment, then review its pending
  verification records together.
</p>
                    </div>

                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      disabled={
                        selectableVerifications.length === 0 || loading
                      }
                      className="rounded-lg border border-[#a77c49] px-3 py-2 text-xs font-bold text-[#805b32] transition hover:bg-[#f2e8da] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {allVisibleSelected
                        ? "Deselect All Visible"
                        : "Select All Visible"}
                    </button>
                  </div>

                  <div className="mt-4">
  <label className="mb-2 block text-xs font-bold text-gray-700">
    Inspector Assignment
  </label>

  <select
    value={selectedAssignmentId ?? ""}
    onChange={(event) => {
      setSelectedAssignmentId(event.target.value || null);
      setSelectedIds([]);
      setBulkError("");
      setBulkNotes("");
    }}
    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-3 text-sm outline-none focus:border-[#a77c49]"
  >
    <option value="">Select an Inspector assignment</option>

    {assignmentGroups.map((group) => (
      <option
        key={group.assignmentId}
        value={group.assignmentId}
      >
        {group.exerciseNo} — {group.inspectorName} (
        {group.items.filter((item) => !latestReview(item)).length} pending)
      </option>
    ))}
  </select>

  {selectedAssignment && (
    <div className="mt-3 rounded-lg border border-[#e7d8c5] bg-white p-3 text-xs text-gray-600">
      <p>
        <strong>Inspector:</strong>{" "}
        {selectedAssignment.inspectorName}
      </p>
      <p className="mt-1">
        <strong>Username:</strong>{" "}
        {selectedAssignment.inspectorUsername}
      </p>
      <p className="mt-1">
        <strong>Exercise:</strong>{" "}
        {selectedAssignment.exerciseTitle}
      </p>
      <p className="mt-1">
        <strong>Submitted:</strong>{" "}
        {selectedAssignment.completedAt
          ? dateLabel(selectedAssignment.completedAt)
          : "Not available"}
      </p>
    </div>
  )}
</div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-[#172536] px-3 py-2 text-xs font-bold text-white">
                      {selectedIds.length} selected
                    </span>
                    <span className="text-xs text-gray-500">
                      {selectableVerifications.length} pending records
in selected assignment
                    </span>
                  </div>

                  <div className="mt-4 grid gap-3 lg:grid-cols-2">
                    <div>
                      <label className="mb-2 block text-xs font-bold text-gray-700">
                        Bulk Decision
                      </label>
                      <select
                        value={bulkDecision}
                        onChange={(event) =>
                          setBulkDecision(
                            event.target.value as ReviewDecision
                          )
                        }
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-3 text-sm outline-none focus:border-[#a77c49]"
                      >
                        <option value="CONFIRMED">Confirm Selected</option>
                        <option value="RETURNED">Return Selected</option>
                        <option value="DISPUTED">Dispute Selected</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-2 block text-xs font-bold text-gray-700">
                        Review Notes
                        {(bulkDecision === "RETURNED" ||
                          bulkDecision === "DISPUTED") && (
                          <span className="text-red-600"> *</span>
                        )}
                      </label>
                      <textarea
                        value={bulkNotes}
                        onChange={(event) =>
                          setBulkNotes(event.target.value)
                        }
                        rows={2}
                        maxLength={2000}
                        placeholder={
                          bulkDecision === "CONFIRMED"
                            ? "Optional bulk review comments..."
                            : "Explain why these records are being returned or disputed..."
                        }
                        className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm outline-none focus:border-[#a77c49]"
                      />
                      <p className="mt-1 text-right text-xs text-gray-400">
                        {bulkNotes.length}/2000
                      </p>
                    </div>
                  </div>

                  {bulkError && (
                    <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                      <AlertCircle size={16} className="mr-2 inline" />
                      {bulkError}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={submitBulkReview}
                    disabled={
  bulkSaving ||
  selectedIds.length === 0 ||
  !selectedAssignment
}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#172536] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#263d56] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                  >
                    {bulkSaving ? (
                      <LoaderCircle size={18} className="animate-spin" />
                    ) : (
                      <ShieldCheck size={18} />
                    )}
                    {bulkSaving
                      ? "Processing Bulk Review..."
                      : `Submit Bulk Review (${selectedIds.length})`}
                  </button>
                </div>

                {loading ? (
                  <div className="flex flex-col items-center py-14 text-gray-500">
                    <LoaderCircle
                      size={30}
                      className="mb-3 animate-spin text-[#a77c49]"
                    />
                    <p className="text-sm">Loading stocktaking records...</p>
                  </div>

) : filteredVerifications.length ? (
  <div className="space-y-6">
    {assignmentGroups.map((group) => {
      const pendingCount = group.items.filter(
        (item) => !latestReview(item)
      ).length;

      const isSelected = selectedAssignmentId === group.assignmentId;

      return (
        <section
          key={group.assignmentId}
          className={`overflow-hidden rounded-xl border ${
            isSelected
              ? "border-[#a77c49] bg-[#fbf8f3]"
              : "border-gray-200 bg-white"
          }`}
        >
          <div className="flex flex-col justify-between gap-3 border-b border-gray-200 p-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-[#172536] px-3 py-1 text-xs font-bold text-white">
                  {group.exerciseNo}
                </span>

                <span className="rounded-md bg-gray-100 px-2 py-1 text-xs font-semibold text-gray-600">
                  {group.items.length} assets
                </span>

                <span className="rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-700">
                  {pendingCount} pending
                </span>
              </div>

              <h4 className="mt-2 font-bold text-[#172536]">
                {group.inspectorName}
              </h4>

              <p className="mt-1 text-xs text-gray-500">
                {group.exerciseTitle}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedAssignmentId(group.assignmentId);
                setSelectedIds([]);
                setBulkError("");
                setBulkNotes("");
              }}
              className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                isSelected
                  ? "bg-[#172536] text-white"
                  : "border border-[#a77c49] text-[#805b32] hover:bg-[#f2e8da]"
              }`}
            >
              {isSelected ? "Selected Assignment" : "Select Assignment"}
            </button>
          </div>

          <div className="space-y-3 p-4">
            {group.items.map((item) => {
              const currentReview = latestReview(item);

              const assetCode =
                item.asset?.assetCode ??
                item.observedAssetCode ??
                "Unregistered asset";

              const assetName =
                item.asset?.name ??
                item.observedName ??
                "Name not provided";

              return (
                <article
                  key={item.id}
                  className="rounded-xl border border-gray-200 bg-white p-4 transition hover:border-[#b58b5b]/60 hover:shadow-sm sm:p-5"
                >
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                    {!currentReview && (
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(item.id)}
                        disabled={
                          !selectedAssignmentId ||
                          selectedAssignmentId !== item.assignment.id
                        }
                        onChange={() => toggleSelection(item.id)}
                        className="mt-1 h-5 w-5 cursor-pointer accent-[#172536] disabled:cursor-not-allowed disabled:opacity-30"
                        aria-label={`Select ${assetCode}`}
                      />
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[#172536] px-3 py-1 text-xs font-bold text-white">
                          {item.exercise.exerciseNo}
                        </span>

                        <span
                          className={`rounded-md border px-2 py-1 text-[10px] font-bold ${verificationColor(item.status)}`}
                        >
                          {readable(item.status)}
                        </span>

                        <span className="rounded-md bg-gray-100 px-2 py-1 text-[10px] font-bold text-gray-600">
                          Exercise {readable(item.exercise.status)}
                        </span>
                      </div>

                      <h4 className="mt-3 text-base font-bold">
                        {assetCode}
                      </h4>

                      <p className="mt-1 text-sm text-gray-700">
                        {assetName}
                      </p>

                      <div className="mt-4 grid gap-3 text-sm text-gray-600 sm:grid-cols-2">
                        <div className="flex items-start gap-2">
                          <User
                            size={16}
                            className="mt-0.5 shrink-0 text-[#a77c49]"
                          />
                          <span>
                            <strong>Inspector: </strong>
                            {item.assignment.inspector.fullName}
                          </span>
                        </div>

                        <div className="flex items-start gap-2">
                          <Tag
                            size={16}
                            className="mt-0.5 shrink-0 text-[#a77c49]"
                          />
                          <span>
                            <strong>Category: </strong>
                            {item.asset?.category.name ??
                              "Assignment category"}
                          </span>
                        </div>

                        <div className="flex items-start gap-2">
                          <MapPin
                            size={16}
                            className="mt-0.5 shrink-0 text-[#a77c49]"
                          />
                          <span>
                            <strong>Observed location: </strong>
                            {item.observedLocation || "Not provided"}
                          </span>
                        </div>

                        <div className="flex items-start gap-2">
                          <CalendarDays
                            size={16}
                            className="mt-0.5 shrink-0 text-[#a77c49]"
                          />
                          <span>
                            <strong>Recorded: </strong>
                            {dateLabel(item.createdAt)}
                          </span>
                        </div>
                      </div>

                      <p className="mt-3 text-sm text-gray-500">
                        <strong>Exercise: </strong>
                        {item.exercise.title}
                      </p>

                      {currentReview ? (
                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-gray-500">
                            Latest review:
                          </span>

                          <span
                            className={`rounded-md border px-2 py-1 text-[10px] font-bold ${decisionColor(currentReview.decision)}`}
                          >
                            {readable(currentReview.decision)}
                          </span>

                          <span className="text-xs text-gray-500">
                            by {currentReview.reviewedBy.fullName}
                          </span>
                        </div>
                      ) : (
                        <p className="mt-4 text-xs font-semibold text-amber-700">
                          Awaiting Head Custodian review
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-col gap-2 lg:w-40">
                      <button
                        onClick={() => openReview(item)}
                        className="flex items-center justify-center gap-2 rounded-lg bg-[#172536] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#263d56]"
                      >
                        <Eye size={17} />
                        Review Details
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      );
    })}
  </div>

                ) : (
                  <div className="flex flex-col items-center py-14 text-center">
                    <ClipboardCheck
                      size={34}
                      className="mb-4 text-gray-300"
                    />
                    <h4 className="font-bold text-gray-700">
                      No Matching Verification Records
                    </h4>
                    <p className="mt-2 max-w-md text-sm leading-6 text-gray-500">
                      There are no records matching the selected search and
                      filters. New Inspector submissions will appear here
                      when available.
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
                onClick={closeReview}
                className="flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-[#172536]"
              >
                <X size={18} />
                Back to review inbox
              </button>

              <span
                className={`rounded-md border px-3 py-2 text-xs font-bold ${verificationColor(selected.status)}`}
              >
                {readable(selected.status)}
              </span>
            </div>

            <div className="mb-6 rounded-2xl bg-[#172536] p-6 text-white">
              <p className="text-xs font-semibold tracking-widest text-[#d4b48c]">
                STOCKTAKING REVIEW
              </p>
              <h2 className="mt-2 text-2xl font-bold">
                {selected.asset?.assetCode ??
                  selected.observedAssetCode ??
                  "Unregistered asset"}
              </h2>
              <p className="mt-1 text-sm text-gray-300">
                {selected.asset?.name ??
                  selected.observedName ??
                  "Asset name not provided"}
              </p>
              <div className="mt-4 flex flex-wrap gap-3 text-xs text-gray-300">
                <span className="rounded-md bg-white/10 px-3 py-2">
                  {selected.exercise.exerciseNo}
                </span>
                <span className="rounded-md bg-white/10 px-3 py-2">
                  {selected.exercise.status}
                </span>
                <span className="rounded-md bg-white/10 px-3 py-2">
                  Inspector: {selected.assignment.inspector.fullName}
                </span>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-6">
                <div className="rounded-2xl border border-gray-200 bg-white p-5">
                  <h3 className="mb-4 flex items-center gap-2 font-bold">
                    <Building2 size={19} />
                    Register Information
                  </h3>

                  {selected.asset ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <p className="text-xs text-gray-500">Asset Code</p>
                        <p className="mt-1 text-sm font-bold">
                          {selected.asset.assetCode}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Asset Name</p>
                        <p className="mt-1 text-sm font-bold">
                          {selected.asset.name}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Category</p>
                        <p className="mt-1 text-sm font-semibold">
                          {selected.asset.category.name}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">
                          Register Condition
                        </p>
                        <p className="mt-1 text-sm font-semibold">
                          {readable(selected.asset.condition)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Asset Status</p>
                        <p className="mt-1 text-sm font-semibold">
                          {readable(selected.asset.status)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">
                          Register Location
                        </p>
                        <p className="mt-1 text-sm font-semibold">
                          {selected.asset.location?.name ?? "Not assigned"}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                      <AlertTriangle size={18} className="mr-2 inline" />
                      This verification has no linked registered asset. It
                      was recorded as an asset not found in the register.
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-5">
                  <h3 className="mb-4 flex items-center gap-2 font-bold">
                    <ClipboardList size={19} />
                    Inspector&apos;s Physical Findings
                  </h3>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-gray-500">
                        Observed Asset Code
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {selected.observedAssetCode || "Not provided"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">
                        Observed Asset Name
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {selected.observedName || "Not provided"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">
                        Observed Condition
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {readable(selected.observedCondition)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">
                        Observed Location
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {selected.observedLocation || "Not provided"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 border-t border-gray-100 pt-4">
                    <p className="text-xs font-semibold text-gray-500">
                      INSPECTOR NOTES
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-gray-700">
                      {selected.notes || "No Inspector notes provided."}
                    </p>
                  </div>

                  <div className="mt-4 text-xs text-gray-400">
                    Verification recorded: {dateLabel(selected.createdAt)}
                  </div>
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-5">
                  <h3 className="mb-3 flex items-center gap-2 font-bold">
                    <FileText size={19} />
                    Verification Snapshots
                  </h3>
                  <p className="mb-3 text-xs text-gray-500">
                    Stored expected and observed snapshot data, where
                    available.
                  </p>

                  <details className="mb-3 rounded-lg border border-gray-200 p-3">
                    <summary className="cursor-pointer text-sm font-semibold">
                      Expected Register Snapshot
                    </summary>
                    <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-gray-50 p-3 text-xs text-gray-700">
                      {snapshotText(selected.expectedSnapshot)}
                    </pre>
                  </details>

                  <details className="rounded-lg border border-gray-200 p-3">
                    <summary className="cursor-pointer text-sm font-semibold">
                      Observed Snapshot
                    </summary>
                    <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-gray-50 p-3 text-xs text-gray-700">
                      {snapshotText(selected.observedSnapshot)}
                    </pre>
                  </details>
                </div>
              </div>

              <div className="space-y-6">
                <div className="rounded-2xl border border-gray-200 bg-white p-5">
                  <h3 className="mb-4 flex items-center gap-2 font-bold">
                    <ShieldCheck size={19} />
                    Head Custodian Decision
                  </h3>

                  <div className="mb-4 rounded-lg bg-blue-50 p-3 text-xs leading-5 text-blue-800">
                    Review the register information and Inspector&apos;s physical
                    findings before recording your decision. Returning or
                    disputing a verification requires explanatory notes.
                  </div>

                  <label className="mb-2 block text-sm font-semibold">
                    Review Decision
                  </label>
                  <div className="space-y-2">
                    {decisionOptions.map((option) => (
                      <label
                        key={option.value}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                          decision === option.value
                            ? "border-[#a77c49] bg-[#fbf8f3]"
                            : "border-gray-200 hover:bg-gray-50"
                        }`}
                      >
                        <input
                          type="radio"
                          name="reviewDecision"
                          value={option.value}
                          checked={decision === option.value}
                          onChange={() => setDecision(option.value)}
                          className="mt-1 accent-[#172536]"
                        />
                        <span>
                          <span className="block text-sm font-bold">
                            {option.label}
                          </span>
                          <span className="mt-1 block text-xs text-gray-500">
                            {option.description}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>

                  <label className="mb-2 mt-5 block text-sm font-semibold">
                    Review Notes{" "}
                    {(decision === "RETURNED" ||
                      decision === "DISPUTED") && (
                      <span className="text-red-600">*</span>
                    )}
                  </label>
                  <textarea
                    value={reviewNotes}
                    onChange={(event) => setReviewNotes(event.target.value)}
                    maxLength={2000}
                    rows={5}
                    placeholder={
                      decision === "CONFIRMED"
                        ? "Optional comments about your review..."
                        : "Explain why this verification is being returned or disputed..."
                    }
                    className="w-full rounded-lg border border-gray-300 p-3 text-sm outline-none focus:border-[#a77c49] focus:ring-2 focus:ring-[#a77c49]/10"
                  />
                  <p className="mt-1 text-right text-xs text-gray-400">
                    {reviewNotes.length}/2000
                  </p>

                  {formError && (
                    <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                      <AlertCircle size={16} className="mr-2 inline" />
                      {formError}
                    </div>
                  )}

                  <button
                    onClick={submitReview}
                    disabled={saving}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#172536] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#263d56] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving ? (
                      <LoaderCircle size={18} className="animate-spin" />
                    ) : (
                      <ShieldCheck size={18} />
                    )}
                    {saving ? "Saving Review..." : "Submit Review Decision"}
                  </button>
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-5">
                  <h3 className="mb-4 flex items-center gap-2 font-bold">
                    <Clock size={19} />
                    Review History
                  </h3>

                  {selected.stocktakingReviews.length ? (
                    <div className="space-y-4">
                      {selected.stocktakingReviews.map((review) => (
                        <div
                          key={review.id}
                          className="border-l-2 border-[#d4b48c] pl-4"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-md border px-2 py-1 text-[10px] font-bold ${decisionColor(review.decision)}`}
                            >
                              {readable(review.decision)}
                            </span>
                            <span className="text-xs text-gray-400">
                              {dateLabel(review.reviewedAt)}
                            </span>
                          </div>
                          <p className="mt-2 text-sm font-semibold">
                            {review.reviewedBy.fullName}
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-gray-600">
                            {review.notes || "No review notes."}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500">
                      No previous review has been recorded for this
                      verification.
                    </p>
                  )}
                </div>
              </div>
            </div>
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
