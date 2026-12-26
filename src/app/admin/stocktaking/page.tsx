
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";

type Exercise = {
  id: string;
  exerciseNo: string;
  title: string;
  description?: string | null;
  status: string;
  startDate: string;
  endDate: string;
  createdAt: string;
  _count?: {
    assignments: number;
    verifications?: number;
  };
};

type Inspector = {
  id: string;
  fullName?: string | null;
  name?: string | null;
  username?: string | null;
  email?: string | null;
  managerId?: string | null;
};

type ScopeOption = {
  id: string;
  name: string;
};

type Assignment = {
  id: string;
  inspectorId: string;
  categoryId?: string | null;
  departmentId?: string | null;
  locationId?: string | null;
  notes?: string | null;
  inspector?: Inspector;
};

type ApiResult<T = unknown> = {
  success?: boolean;
  message?: string;
  error?: string;
  data?: T;
};

type AssignmentData = {
  exercise?: Exercise;
  assignments?: Assignment[];
  inspectors?: Inspector[];
  categories?: ScopeOption[];
  departments?: ScopeOption[];
  locations?: ScopeOption[];
};

const statusStyles: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700",
  ACTIVE: "bg-green-100 text-green-700",
  UNDER_REVIEW: "bg-blue-100 text-blue-700",
  RECONCILIATION: "bg-amber-100 text-amber-700",
  COMPLETED: "bg-emerald-100 text-emerald-700",
  CANCELLED: "bg-red-100 text-red-700",
};

function formatDate(value: string) {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getInspectorName(inspector?: Inspector) {
  if (!inspector) return "Inspector";

  return (
    inspector.fullName ||
    inspector.name ||
    inspector.username ||
    inspector.email ||
    "Inspector"
  );
}

function getErrorMessage(result: ApiResult, fallback: string) {
  return result.message || result.error || fallback;
}

export default function StocktakingPage() {
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [selectedExercise, setSelectedExercise] =
    useState<Exercise | null>(null);

  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [inspectors, setInspectors] = useState<Inspector[]>([]);
  const [categories, setCategories] = useState<ScopeOption[]>([]);
  const [departments, setDepartments] = useState<ScopeOption[]>([]);
  const [locations, setLocations] = useState<ScopeOption[]>([]);

  const [loadingAssignments, setLoadingAssignments] = useState(false);
  const [savingAssignment, setSavingAssignment] = useState(false);

  const [inspectorId, setInspectorId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [assignmentNotes, setAssignmentNotes] = useState("");

  const [activatingId, setActivatingId] = useState("");

  const loadExercises = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/stocktaking", {
        cache: "no-store",
      });

      const result: ApiResult<Exercise[]> = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          getErrorMessage(result, "Failed to load stocktaking exercises.")
        );
      }

      setExercises(Array.isArray(result.data) ? result.data : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load exercises."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExercises();
  }, [loadExercises]);

  async function createExercise(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!title.trim()) {
      setError("Exercise title is required.");
      return;
    }

    if (!startDate || !endDate) {
      setError("Please select both start and end dates.");
      return;
    }

    if (new Date(endDate) < new Date(startDate)) {
      setError("Exercise end date cannot be before its start date.");
      return;
    }

    setCreating(true);

    try {
      const response = await fetch("/api/admin/stocktaking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          startDate,
          endDate,
        }),
      });

      const result: ApiResult = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          getErrorMessage(result, "Failed to create exercise.")
        );
      }

      setNotice(result.message || "Stocktaking exercise created successfully.");
      setShowCreate(false);
      setTitle("");
      setDescription("");
      setStartDate("");
      setEndDate("");

      await loadExercises();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create exercise."
      );
    } finally {
      setCreating(false);
    }
  }

  async function openAssignments(exercise: Exercise) {
    setSelectedExercise(exercise);
    setAssignments([]);
    setInspectors([]);
    setCategories([]);
    setDepartments([]);
    setLocations([]);

    setInspectorId("");
    setCategoryId("");
    setDepartmentId("");
    setLocationId("");
    setAssignmentNotes("");

    setError("");
    setNotice("");
    setLoadingAssignments(true);

    try {
      const response = await fetch(
        `/api/admin/stocktaking/assignments?exerciseId=${encodeURIComponent(
          exercise.id
        )}`,
        { cache: "no-store" }
      );

      const result: ApiResult<AssignmentData> = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          getErrorMessage(result, "Unable to load assignments.")
        );
      }

      const data = result.data;

      setAssignments(data?.assignments || []);
      setInspectors(data?.inspectors || []);
      setCategories(data?.categories || []);
      setDepartments(data?.departments || []);
      setLocations(data?.locations || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load assignments."
      );
    } finally {
      setLoadingAssignments(false);
    }
  }

  async function addAssignment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedExercise) return;

    if (!inspectorId) {
      setError("Please select an inspector.");
      return;
    }

    if (!categoryId && !departmentId && !locationId) {
      setError(
        "Select at least one assignment scope: Category, Department or Location."
      );
      return;
    }

    setSavingAssignment(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/admin/stocktaking/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exerciseId: selectedExercise.id,
          inspectorId,
          categoryId: categoryId || null,
          departmentId: departmentId || null,
          locationId: locationId || null,
          notes: assignmentNotes.trim(),
        }),
      });

      const result: ApiResult = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          getErrorMessage(result, "Failed to assign inspector.")
        );
      }

      setNotice(result.message || "Inspector assigned successfully.");

      setInspectorId("");
      setCategoryId("");
      setDepartmentId("");
      setLocationId("");
      setAssignmentNotes("");

      await openAssignments(selectedExercise);
      await loadExercises();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to assign inspector."
      );
    } finally {
      setSavingAssignment(false);
    }
  }

  async function activateExercise(exercise: Exercise) {
    const confirmed = window.confirm(
      `Activate ${exercise.exerciseNo}?\n\nInspectors will be able to start verification after activation.`
    );

    if (!confirmed) return;

    setActivatingId(exercise.id);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/admin/stocktaking/${encodeURIComponent(exercise.id)}/activate`,
        { method: "POST" }
      );

      const result: ApiResult = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          getErrorMessage(result, "Failed to activate exercise.")
        );
      }

      setNotice(result.message || "Exercise activated successfully.");

      await loadExercises();

      if (selectedExercise?.id === exercise.id) {
        setSelectedExercise({ ...exercise, status: "ACTIVE" });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to activate exercise."
      );
    } finally {
      setActivatingId("");
    }
  }

  const totalAssignments = exercises.reduce(
    (sum, exercise) => sum + (exercise._count?.assignments || 0),
    0
  );

  const activeExercises = exercises.filter(
    (exercise) => exercise.status === "ACTIVE"
  ).length;

  const draftExercises = exercises.filter(
    (exercise) => exercise.status === "DRAFT"
  ).length;

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-700">
              <ShieldCheck size={17} />
              SYSTEM ADMINISTRATION
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
              Stocktaking Management
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Create stocktaking exercises, assign inspectors and manage
              verification activities.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={loadExercises}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={loading ? "animate-spin" : ""}
              />
              Refresh
            </button>

            <button
              onClick={() => {
                setError("");
                setNotice("");
                setShowCreate(true);
              }}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"
            >
              <Plus size={17} />
              New Exercise
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <X size={18} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Exercises"
            value={exercises.length}
            icon={<ClipboardList size={21} />}
            accent="blue"
          />

          <StatCard
            title="Active Exercises"
            value={activeExercises}
            icon={<Activity size={21} />}
            accent="green"
          />

          <StatCard
            title="Draft Exercises"
            value={draftExercises}
            icon={<CalendarDays size={21} />}
            accent="amber"
          />

          <StatCard
            title="Total Assignments"
            value={totalAssignments}
            icon={<Users size={21} />}
            accent="purple"
          />
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-bold text-slate-900">
                Stocktaking Exercises
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Manage exercises and inspector assignments.
              </p>
            </div>

            <span className="text-sm text-slate-500">
              {exercises.length} exercise(s)
            </span>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 p-12 text-sm text-slate-500">
              <RefreshCw size={18} className="animate-spin" />
              Loading exercises...
            </div>
          ) : exercises.length === 0 ? (
            <div className="p-12 text-center">
              <ClipboardList
                className="mx-auto mb-3 text-slate-300"
                size={42}
              />

              <h3 className="font-semibold text-slate-800">
                No exercises found
              </h3>

              <p className="mt-1 text-sm text-slate-500">
                Create your first stocktaking exercise to get started.
              </p>

              <button
                onClick={() => setShowCreate(true)}
                className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Create Exercise
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Exercise</th>
                    <th className="px-5 py-3">Start Date</th>
                    <th className="px-5 py-3">End Date</th>
                    <th className="px-5 py-3">Assignments</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {exercises.map((exercise) => (
                    <tr key={exercise.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <div className="font-semibold text-slate-900">
                          {exercise.title}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          {exercise.exerciseNo}
                        </div>
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {formatDate(exercise.startDate)}
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {formatDate(exercise.endDate)}
                      </td>

                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                          <Users size={15} />
                          {exercise._count?.assignments ?? 0}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            statusStyles[exercise.status] ||
                            "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {exercise.status.replaceAll("_", " ")}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          {exercise.status === "DRAFT" && (
                            <>
                              <button
                                onClick={() => openAssignments(exercise)}
                                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                Assign Inspectors
                              </button>

                              <button
                                onClick={() => activateExercise(exercise)}
                                disabled={activatingId === exercise.id}
                                className="rounded-lg bg-green-700 px-3 py-2 text-xs font-semibold text-white hover:bg-green-800 disabled:opacity-50"
                              >
                                {activatingId === exercise.id
                                  ? "Activating..."
                                  : "Activate"}
                              </button>
                            </>
                          )}

                          {exercise.status !== "DRAFT" && (
                            <button
                              onClick={() => openAssignments(exercise)}
                              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              View Assignments
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {showCreate && (
        <Modal
          title="Create Stocktaking Exercise"
          onClose={() => setShowCreate(false)}
        >
          <form onSubmit={createExercise} className="space-y-4">
            <Field label="Exercise Title">
              <input
                required
                maxLength={150}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Annual Asset Stocktaking 2026/2027"
                className="form-input"
              />
            </Field>

            <Field label="Description">
              <textarea
                maxLength={2000}
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Enter exercise objectives or instructions..."
                className="form-input resize-y"
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Start Date">
                <input
                  required
                  type="date"
                  value={startDate}
                  onChange={(event) => setStartDate(event.target.value)}
                  className="form-input"
                />
              </Field>

              <Field label="End Date">
                <input
                  required
                  type="date"
                  min={startDate || undefined}
                  value={endDate}
                  onChange={(event) => setEndDate(event.target.value)}
                  className="form-input"
                />
              </Field>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={creating}
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {creating ? "Creating..." : "Create Exercise"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {selectedExercise && (
        <Modal
          title="Inspector Assignments"
          subtitle={`${selectedExercise.exerciseNo} • ${selectedExercise.title}`}
          onClose={() => setSelectedExercise(null)}
          wide
        >
          {loadingAssignments ? (
            <div className="flex items-center justify-center gap-2 p-8 text-sm text-slate-500">
              <RefreshCw className="animate-spin" size={18} />
              Loading assignments...
            </div>
          ) : (
            <div className="space-y-6">
              {selectedExercise.status === "DRAFT" && (
                <form
                  onSubmit={addAssignment}
                  className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4"
                >
                  <h3 className="font-semibold text-slate-900">
                    Assign an Inspector
                  </h3>

                  <Field label="Inspector / Subordinate">
                    <select
                      required
                      value={inspectorId}
                      onChange={(event) => setInspectorId(event.target.value)}
                      className="form-input"
                    >
                      <option value="">Select an inspector</option>

                      {inspectors.map((inspector) => (
                        <option key={inspector.id} value={inspector.id}>
                          {getInspectorName(inspector)}
                          {inspector.username &&
                          inspector.fullName !== inspector.username
                            ? ` (${inspector.username})`
                            : ""}
                        </option>
                      ))}
                    </select>

                    {inspectors.length === 0 && (
                      <p className="mt-1 text-xs text-amber-700">
                        No active SUBORDINATE inspectors were returned by the
                        API. Check that the users have the SUBORDINATE role
                        and are active.
                      </p>
                    )}
                  </Field>

                  <p className="text-xs text-slate-500">
                    Select at least one scope. You may combine scopes where
                    required. All selected scopes must match the asset.
                  </p>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Asset Category">
                      <select
                        value={categoryId}
                        onChange={(event) => setCategoryId(event.target.value)}
                        className="form-input"
                      >
                        <option value="">All / Not selected</option>
                        {categories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </select>
                      {categories.length === 0 && (
                        <p className="mt-1 text-xs text-amber-700">
                          No active categories found.
                        </p>
                      )}
                    </Field>

                    <Field label="Department">
                      <select
                        value={departmentId}
                        onChange={(event) =>
                          setDepartmentId(event.target.value)
                        }
                        className="form-input"
                      >
                        <option value="">All / Not selected</option>
                        {departments.map((department) => (
                          <option key={department.id} value={department.id}>
                            {department.name}
                          </option>
                        ))}
                      </select>
                      {departments.length === 0 && (
                        <p className="mt-1 text-xs text-amber-700">
                          No departments found.
                        </p>
                      )}
                    </Field>

                    <Field label="Location">
                      <select
                        value={locationId}
                        onChange={(event) => setLocationId(event.target.value)}
                        className="form-input"
                      >
                        <option value="">All / Not selected</option>
                        {locations.map((location) => (
                          <option key={location.id} value={location.id}>
                            {location.name}
                          </option>
                        ))}
                      </select>
                      {locations.length === 0 && (
                        <p className="mt-1 text-xs text-amber-700">
                          No active locations found.
                        </p>
                      )}
                    </Field>
                  </div>

                  <Field label="Assignment Notes">
                    <textarea
                      rows={2}
                      maxLength={2000}
                      value={assignmentNotes}
                      onChange={(event) =>
                        setAssignmentNotes(event.target.value)
                      }
                      className="form-input resize-y"
                      placeholder="Instructions for the inspector..."
                    />
                  </Field>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={
                        savingAssignment ||
                        inspectors.length === 0 ||
                        (categories.length === 0 &&
                          departments.length === 0 &&
                          locations.length === 0)
                      }
                      className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                      {savingAssignment ? "Saving..." : "Add Assignment"}
                    </button>
                  </div>
                </form>
              )}

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-semibold text-slate-900">
                    Assigned Inspectors
                  </h3>
                  <span className="text-sm text-slate-500">
                    {assignments.length} assignment(s)
                  </span>
                </div>

                {assignments.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                    No inspectors have been assigned to this exercise yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full min-w-[700px] text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Inspector</th>
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3">Department</th>
                          <th className="px-4 py-3">Location</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {assignments.map((assignment) => (
                          <tr key={assignment.id}>
                            <td className="px-4 py-3 font-medium text-slate-800">
                              {getInspectorName(assignment.inspector)}
                            </td>
                            <td className="px-4 py-3 text-slate-600">
                              {categories.find(
                                (item) => item.id === assignment.categoryId
                              )?.name || assignment.categoryId || "—"}
                            </td>
                            <td className="px-4 py-3 text-slate-600">
                              {departments.find(
                                (item) => item.id === assignment.departmentId
                              )?.name || assignment.departmentId || "—"}
                            </td>
                            <td className="px-4 py-3 text-slate-600">
                              {locations.find(
                                (item) => item.id === assignment.locationId
                              )?.name || assignment.locationId || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {selectedExercise.status === "DRAFT" && (
                <div className="flex justify-end border-t border-slate-100 pt-4">
                  <button
                    onClick={() => activateExercise(selectedExercise)}
                    disabled={
                      assignments.length === 0 ||
                      activatingId === selectedExercise.id
                    }
                    className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-50"
                  >
                    {activatingId === selectedExercise.id
                      ? "Activating..."
                      : "Activate Exercise"}
                  </button>
                </div>
              )}
            </div>
          )}
        </Modal>
      )}
    </main>
  );
}

function StatCard({
  title,
  value,
  icon,
  accent,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
  accent: "blue" | "green" | "amber" | "purple";
}) {
  const styles = {
    blue: "border-blue-200 bg-blue-50 text-blue-700",
    green: "border-green-200 bg-green-50 text-green-700",
    amber: "border-amber-200 bg-amber-50 text-amber-700",
    purple: "border-purple-200 bg-purple-50 text-purple-700",
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <div className={`rounded-lg border p-2 ${styles[accent]}`}>
          {icon}
        </div>
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
        {value}
      </p>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      {children}
    </label>
  );
}

function Modal({
  title,
  subtitle,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-6">
      <div
        className={`max-h-[92vh] w-full overflow-y-auto rounded-2xl bg-white shadow-2xl ${
          wide ? "max-w-5xl" : "max-w-2xl"
        }`}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{title}</h2>
            {subtitle && (
              <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
            )}
          </div>

          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close"
          >
            <X size={19} />
          </button>
        </div>

        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
