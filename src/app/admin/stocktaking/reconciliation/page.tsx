
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

type ReconciliationRecord = {
  id: string;
  status: string;
  observedCondition: string | null;
  observedAssetCode: string | null;
  observedName: string | null;
  observedLocation: string | null;
  notes: string | null;
  asset: {
    id: string;
    assetCode: string;
    name: string;
    condition: string;
    status: string;
    location: {
      id: string;
      name: string;
    } | null;
    category: {
      id: string;
      name: string;
      code: string;
    };
    department: {
      id: string;
      name: string;
    } | null;
  } | null;
  assignment: {
    id: string;
    inspector: {
      name: string | null;
    };
  };
  exercise: {
    id: string;
    exerciseNo: string;
    title: string;
  };
  stocktakingReviews: {
    decision: string;
    notes: string | null;
    reviewedAt: string;
  }[];
};

type Summary = {
  totalConfirmed: number;
  registeredAssets: number;
  unregisteredAssets: number;
  missingAssets: number;
  conditionDifferences: number;
  locationDifferences: number;
  detailsDifferences: number;
  notInRegister: number;
};

type LocationOption = {
  id: string;
  name: string;
  parentId: string | null;
};

type CategoryOption = {
  id: string;
  name: string;
  code: string;
};

type DepartmentOption = {
  id: string;
  name: string;
};

const EMPTY_SUMMARY: Summary = {
  totalConfirmed: 0,
  registeredAssets: 0,
  unregisteredAssets: 0,
  missingAssets: 0,
  conditionDifferences: 0,
  locationDifferences: 0,
  detailsDifferences: 0,
  notInRegister: 0,
};

const STATUS_LABELS: Record<string, string> = {
  MISSING: "Missing Asset",
  CONDITION_MISMATCH: "Condition Difference",
  LOCATION_MISMATCH: "Location Difference",
  DETAILS_MISMATCH: "Details Difference",
  NOT_IN_REGISTER: "Not in Register",
};

const CONDITIONS = ["NEW", "GOOD", "FAIR", "POOR", "DAMAGED"];

const ALLOWED_STATUSES = [
  "MISSING",
  "CONDITION_MISMATCH",
  "LOCATION_MISMATCH",
  "DETAILS_MISMATCH",
  "NOT_IN_REGISTER",
] as const;

function formatStatus(status: string) {
  return STATUS_LABELS[status] || status.replaceAll("_", " ");
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString();
}

function getErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "An unexpected error occurred.";
}

export default function AdminStocktakingReconciliationPage() {
  const applyLockRef = useRef(false);

  const [records, setRecords] = useState<ReconciliationRecord[]>([]);
  const [summary, setSummary] = useState<Summary>(EMPTY_SUMMARY);

  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);

  const [selected, setSelected] =
    useState<ReconciliationRecord | null>(null);

  const [locationId, setLocationId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [name, setName] = useState("");
  const [condition, setCondition] = useState("");
  const [notes, setNotes] = useState("");

  const [filterStatus, setFilterStatus] = useState("ALL");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [applying, setApplying] = useState(false);

  const [error, setError] = useState("");
  const [optionsError, setOptionsError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        "/api/admin/stocktaking/reconciliation",
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Failed to load reconciliation records."
        );
      }

      setRecords(
        Array.isArray(result.records) ? result.records : []
      );

      setSummary({
        ...EMPTY_SUMMARY,
        ...(result.summary || {}),
      });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadOptions = useCallback(async () => {
    setOptionsLoading(true);
    setOptionsError("");

    try {
      const response = await fetch("/api/asset-registration", {
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Failed to load registration options."
        );
      }

      setLocations(
        Array.isArray(result.locations) ? result.locations : []
      );

      setCategories(
        Array.isArray(result.categories) ? result.categories : []
      );

      setDepartments(
        Array.isArray(result.departments) ? result.departments : []
      );
    } catch (err) {
      setOptionsError(getErrorMessage(err));
    } finally {
      setOptionsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    void loadOptions();
  }, [loadData, loadOptions]);

  const childLocations = useMemo(() => {
    return locations.filter((location) => location.parentId);
  }, [locations]);

  function getLocationLabel(location: LocationOption) {
    const parent = locations.find(
      (item) => item.id === location.parentId
    );

    return parent
      ? `${parent.name} / ${location.name}`
      : location.name;
  }

  const filteredRecords = useMemo(() => {
    const searchText = search.trim().toLowerCase();

    return records.filter((record) => {
      const matchesStatus =
        filterStatus === "ALL" ||
        record.status === filterStatus;

      const searchableValues = [
        record.asset?.assetCode,
        record.asset?.name,
        record.observedAssetCode,
        record.observedName,
        record.observedLocation,
        record.exercise.exerciseNo,
        record.exercise.title,
        record.assignment.inspector.name,
      ];

      const matchesSearch =
        !searchText ||
        searchableValues.some(
          (value) =>
            typeof value === "string" &&
            value.toLowerCase().includes(searchText)
        );

      return matchesStatus && matchesSearch;
    });
  }, [records, filterStatus, search]);

  function openRecord(record: ReconciliationRecord) {
    setSelected(record);

    setLocationId("");
    setCategoryId(record.asset?.category.id || "");
    setDepartmentId("");
    setName(record.observedName || record.asset?.name || "");

    // For a condition discrepancy, the Inspector's observation
    // is authoritative and will be displayed as read-only.
    // For a new asset, prefill the observed condition if available.
    setCondition(record.observedCondition || "");

    setNotes("");
    setError("");
    setSuccess("");
  }

  function closeRecord() {
    if (applying || applyLockRef.current) {
      return;
    }

    setSelected(null);
    setLocationId("");
    setCategoryId("");
    setDepartmentId("");
    setName("");
    setCondition("");
    setNotes("");
    setError("");
  }

  async function applyReconciliation() {
    if (!selected || applyLockRef.current) {
      return;
    }

    setError("");
    setSuccess("");

    if (
      selected.status === "MISSING" &&
      !notes.trim()
    ) {
      setError(
        "Investigation notes are required for missing assets."
      );
      return;
    }

    if (
      ["LOCATION_MISMATCH", "NOT_IN_REGISTER"].includes(
        selected.status
      ) &&
      !locationId
    ) {
      setError("Please select a valid asset location.");
      return;
    }

    if (
      selected.status === "LOCATION_MISMATCH" &&
      !selected.observedLocation?.trim()
    ) {
      setError(
        "The Inspector did not record an observed location. The finding must be reviewed before it can be applied."
      );
      return;
    }

    if (
      selected.status === "CONDITION_MISMATCH" &&
      !selected.observedCondition
    ) {
      setError(
        "The Inspector did not record an observed condition. This finding cannot be applied until the observation is corrected."
      );
      return;
    }

    if (
      selected.status === "DETAILS_MISMATCH" &&
      !name.trim()
    ) {
      setError("Please enter the confirmed asset name.");
      return;
    }

    if (
      selected.status === "NOT_IN_REGISTER" &&
      !categoryId
    ) {
      setError("Please select an asset category.");
      return;
    }

    if (
      selected.status === "NOT_IN_REGISTER" &&
      !name.trim()
    ) {
      setError("Please enter the asset name.");
      return;
    }

    if (
      selected.status === "NOT_IN_REGISTER" &&
      !condition
    ) {
      setError("Please select the asset condition.");
      return;
    }

    if (
      selected.status === "NOT_IN_REGISTER" &&
      !categories.some((item) => item.id === categoryId)
    ) {
      setError("The selected category is invalid.");
      return;
    }

    if (
      ["LOCATION_MISMATCH", "NOT_IN_REGISTER"].includes(
        selected.status
      ) &&
      !childLocations.some((item) => item.id === locationId)
    ) {
      setError("Please select an active child location.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to apply this reconciliation?\n\nDiscrepancy: ${formatStatus(
        selected.status
      )}\nAsset: ${
        selected.asset?.assetCode ||
        selected.observedAssetCode ||
        "Not registered"
      }\n\nThis action will update the reconciliation record and may update the asset register or create a pending registration request.`
    );

    if (!confirmed) {
      return;
    }

    applyLockRef.current = true;
    setApplying(true);

    try {
      const response = await fetch(
        `/api/admin/stocktaking/reconciliation/${selected.id}/apply`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            locationId: locationId || undefined,
            categoryId: categoryId || undefined,
            departmentId: departmentId || undefined,
            name: name.trim() || undefined,

            // CONDITION_MISMATCH uses the Inspector's recorded
            // observation on the server, not an editable value.
            condition:
              selected.status === "NOT_IN_REGISTER"
                ? condition
                : undefined,

            notes: notes.trim() || undefined,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Failed to apply reconciliation."
        );
      }

      let successMessage =
        result.message || "Reconciliation applied successfully.";

      if (result.data?.registrationRequestId) {
        successMessage +=
          ` Registration request ID: ${result.data.registrationRequestId}. It is pending Head Custodian review.`;
      }

      setSuccess(successMessage);
      setSelected(null);

      setLocationId("");
      setCategoryId("");
      setDepartmentId("");
      setName("");
      setCondition("");
      setNotes("");

      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      applyLockRef.current = false;
      setApplying(false);
    }
  }

  const summaryCards = [
    {
      label: "Pending Reconciliation",
      value: summary.totalConfirmed,
    },
    {
      label: "Missing Assets",
      value: summary.missingAssets,
    },
    {
      label: "Condition Differences",
      value: summary.conditionDifferences,
    },
    {
      label: "Location Differences",
      value: summary.locationDifferences,
    },
    {
      label: "Details Differences",
      value: summary.detailsDifferences,
    },
    {
      label: "Not in Register",
      value: summary.notInRegister,
    },
  ];

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* PAGE HEADER */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-blue-700">
              KLICL CAMS / Administration
            </p>

            <h1 className="mt-2 text-2xl font-bold text-slate-900 md:text-3xl">
              Stocktaking Reconciliation
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Review confirmed stocktaking discrepancies and apply
              approved corrections.
            </p>
          </div>

          <button
            onClick={() => {
              void loadData();
              void loadOptions();
            }}
            disabled={loading || optionsLoading}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            {loading || optionsLoading
              ? "Refreshing..."
              : "Refresh Records"}
          </button>
        </div>

        {/* GLOBAL ERROR */}
        {error && !selected && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {/* SUCCESS */}
        {success && (
          <div
            role="status"
            className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700"
          >
            {success}
          </div>
        )}

        {/* SUMMARY */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {summaryCards.map((card) => (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <p className="text-sm text-slate-500">
                {card.label}
              </p>

              <p className="mt-2 text-3xl font-bold text-slate-900">
                {card.value}
              </p>
            </div>
          ))}
        </section>

        {/* RECORDS */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-5 md:flex-row">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search asset code, name, inspector or exercise..."
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-4 py-2 text-sm outline-none focus:border-blue-500"
            />

            <select
              value={filterStatus}
              onChange={(event) =>
                setFilterStatus(event.target.value)
              }
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              <option value="ALL">All discrepancies</option>

              {ALLOWED_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {formatStatus(status)}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Loading reconciliation records...
            </div>
          ) : error && records.length === 0 ? (
            <div className="p-12 text-center text-sm text-red-600">
              Unable to load reconciliation records.
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="p-12 text-center">
              <p className="font-semibold text-slate-700">
                No reconciliation records found.
              </p>

              <p className="mt-2 text-sm text-slate-500">
                Confirmed discrepancies will appear here when they
                are ready for Admin action.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-4">Asset</th>
                    <th className="px-5 py-4">Discrepancy</th>
                    <th className="px-5 py-4">Observed Details</th>
                    <th className="px-5 py-4">Inspector</th>
                    <th className="px-5 py-4">Exercise</th>
                    <th className="px-5 py-4">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredRecords.map((record) => (
                    <tr
                      key={record.id}
                      className="hover:bg-slate-50"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900">
                          {record.asset?.assetCode ||
                            record.observedAssetCode ||
                            "Not registered"}
                        </p>

                        <p className="mt-1 text-slate-500">
                          {record.asset?.name ||
                            record.observedName ||
                            "Unnamed asset"}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span className="inline-flex rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                          {formatStatus(record.status)}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        <p>
                          Condition:{" "}
                          {record.observedCondition ||
                            "Not provided"}
                        </p>

                        <p>
                          Location:{" "}
                          {record.observedLocation ||
                            "Not provided"}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {record.assignment.inspector.name ||
                          "Inspector"}
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium text-slate-800">
                          {record.exercise.exerciseNo}
                        </p>

                        <p className="text-xs text-slate-500">
                          {record.exercise.title}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <button
                          onClick={() => openRecord(record)}
                          className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                        >
                          Review & Apply
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="border-t border-slate-200 px-5 py-3 text-xs text-slate-500">
            Showing {filteredRecords.length} of {records.length} records
          </div>
        </section>

        {/* RECONCILIATION MODAL */}
        {selected && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4"
            role="presentation"
          >
            <div
              className="my-6 w-full max-w-2xl rounded-2xl bg-white shadow-2xl"
              role="dialog"
              aria-modal="true"
              aria-labelledby="reconciliation-modal-title"
            >
              {/* MODAL HEADER */}
              <div className="flex items-start justify-between border-b border-slate-200 p-6">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                    Reconciliation Action
                  </p>

                  <h2
                    id="reconciliation-modal-title"
                    className="mt-1 text-xl font-bold text-slate-900"
                  >
                    {formatStatus(selected.status)}
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    {selected.asset?.assetCode ||
                      selected.observedAssetCode ||
                      "Unregistered asset"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeRecord}
                  disabled={applying}
                  aria-label="Close reconciliation"
                  className="rounded-lg px-3 py-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                >
                  ✕
                </button>
              </div>

              {/* MODAL CONTENT */}
              <div className="max-h-[65vh] space-y-5 overflow-y-auto p-6">
                {/* CURRENT REGISTER */}
                <div className="rounded-lg bg-slate-50 p-4">
                  <h3 className="mb-3 text-sm font-bold text-slate-800">
                    Current Register Information
                  </h3>

                  <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <p className="text-slate-500">Asset Name</p>
                      <p className="font-medium">
                        {selected.asset?.name ||
                          selected.observedName ||
                          "Not registered"}
                      </p>
                    </div>

                    <div>
                      <p className="text-slate-500">Asset Code</p>
                      <p className="font-medium">
                        {selected.asset?.assetCode ||
                          "Not assigned"}
                      </p>
                    </div>

                    <div>
                      <p className="text-slate-500">Current Condition</p>
                      <p className="font-medium">
                        {selected.asset?.condition ||
                          "Not registered"}
                      </p>
                    </div>

                    <div>
                      <p className="text-slate-500">Current Location</p>
                      <p className="font-medium">
                        {selected.asset?.location?.name ||
                          "Not recorded"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* INSPECTOR FINDINGS */}
                <div className="rounded-lg border border-blue-100 bg-blue-50 p-4">
                  <h3 className="mb-3 text-sm font-bold text-blue-900">
                    Inspector&apos;s Findings
                  </h3>

                  <div className="space-y-2 text-sm text-blue-900">
                    <p>
                      Observed name:{" "}
                      {selected.observedName || "Not provided"}
                    </p>

                    <p>
                      Observed asset code:{" "}
                      {selected.observedAssetCode ||
                        "Not provided"}
                    </p>

                    <p>
                      Observed condition:{" "}
                      {selected.observedCondition ||
                        "Not provided"}
                    </p>

                    <p>
                      Observed location:{" "}
                      {selected.observedLocation ||
                        "Not provided"}
                    </p>

                    <p>
                      Inspector notes:{" "}
                      {selected.notes || "No notes"}
                    </p>
                  </div>
                </div>

                {/* CONDITION MISMATCH */}
                {selected.status === "CONDITION_MISMATCH" && (
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      Inspector&apos;s Observed Condition
                    </label>

                    <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-900">
                      {selected.observedCondition ||
                        "Condition not recorded"}
                    </div>

                    <p className="mt-2 text-xs text-slate-500">
                      This is the condition recorded during physical
                      verification. It will be used during
                      reconciliation and cannot be changed here.
                    </p>
                  </div>
                )}

                {/* LOCATION MISMATCH */}
                {selected.status === "LOCATION_MISMATCH" && (
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      Correct Location
                    </label>

                    <select
                      value={locationId}
                      onChange={(event) =>
                        setLocationId(event.target.value)
                      }
                      disabled={optionsLoading || applying}
                      className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm"
                    >
                      <option value="">Select location</option>

                      {childLocations.map((item) => (
                        <option key={item.id} value={item.id}>
                          {getLocationLabel(item)}
                        </option>
                      ))}
                    </select>

                    <p className="mt-2 text-xs text-slate-500">
                      Select the location that matches the
                      Inspector&apos;s recorded physical location.
                    </p>
                  </div>
                )}

                {/* DETAILS MISMATCH */}
                {selected.status === "DETAILS_MISMATCH" && (
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      Correct Asset Name
                    </label>

                    <input
                      value={name}
                      onChange={(event) =>
                        setName(event.target.value)
                      }
                      maxLength={200}
                      disabled={applying}
                      className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm"
                      placeholder="Enter confirmed asset name"
                    />
                  </div>
                )}

                {/* NOT IN REGISTER */}
                {selected.status === "NOT_IN_REGISTER" && (
                  <>
                    <div>
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Asset Name
                      </label>

                      <input
                        value={name}
                        onChange={(event) =>
                          setName(event.target.value)
                        }
                        maxLength={200}
                        disabled={applying}
                        className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm"
                        placeholder="Enter asset name"
                      />
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Asset Category
                      </label>

                      <select
                        value={categoryId}
                        onChange={(event) =>
                          setCategoryId(event.target.value)
                        }
                        disabled={optionsLoading || applying}
                        className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm"
                      >
                        <option value="">Select category</option>

                        {categories.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.code} - {item.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Asset Condition
                      </label>

                      <select
                        value={condition}
                        onChange={(event) =>
                          setCondition(event.target.value)
                        }
                        disabled={applying}
                        className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm"
                      >
                        <option value="">Select condition</option>

                        {CONDITIONS.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>

                      {selected.observedCondition && (
                        <p className="mt-2 text-xs text-slate-500">
                          Inspector&apos;s observed condition:{" "}
                          {selected.observedCondition}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Department (Optional)
                      </label>

                      <select
                        value={departmentId}
                        onChange={(event) =>
                          setDepartmentId(event.target.value)
                        }
                        disabled={optionsLoading || applying}
                        className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm"
                      >
                        <option value="">Select department</option>

                        {departments.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Asset Location
                      </label>

                      <select
                        value={locationId}
                        onChange={(event) =>
                          setLocationId(event.target.value)
                        }
                        disabled={optionsLoading || applying}
                        className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm"
                      >
                        <option value="">Select location</option>

                        {childLocations.map((item) => (
                          <option key={item.id} value={item.id}>
                            {getLocationLabel(item)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                {/* MISSING */}
                {selected.status === "MISSING" && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    <p className="font-semibold">
                      Important
                    </p>

                    <p className="mt-1">
                      Applying this finding records the asset as
                      missing. It does not automatically change the
                      asset status to LOST. Further investigation is
                      required.
                    </p>
                  </div>
                )}

                {/* ADMIN NOTES */}
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Admin Reconciliation Notes
                    {selected.status === "MISSING"
                      ? " (Required)"
                      : " (Optional)"}
                  </label>

                  <textarea
                    value={notes}
                    onChange={(event) =>
                      setNotes(event.target.value)
                    }
                    maxLength={2000}
                    rows={3}
                    disabled={applying}
                    className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm"
                    placeholder="Enter your reconciliation comments..."
                  />

                  <p className="mt-1 text-right text-xs text-slate-400">
                    {notes.length}/2000 characters
                  </p>
                </div>

                {/* OPTIONS ERROR */}
                {optionsError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                  >
                    {optionsError}

                    <button
                      type="button"
                      onClick={() => void loadOptions()}
                      className="ml-2 font-semibold underline"
                    >
                      Retry
                    </button>
                  </div>
                )}

                {/* MODAL ERROR */}
                {error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                  >
                    {error}
                  </div>
                )}
              </div>

              {/* MODAL FOOTER */}
              <div className="flex flex-col-reverse justify-end gap-3 border-t border-slate-200 p-6 sm:flex-row">
                <button
                  type="button"
                  onClick={closeRecord}
                  disabled={applying}
                  className="rounded-lg border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
  type="button"
  onClick={() => void applyReconciliation()}
  disabled={
    applying ||
    (
      ["LOCATION_MISMATCH", "NOT_IN_REGISTER"].includes(
        selected.status
      ) &&
      (optionsLoading || Boolean(optionsError))
    )
  }
  className="rounded-lg bg-blue-700 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
>
  {applying
    ? "Applying..."
    : "Apply Reconciliation"}
</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
