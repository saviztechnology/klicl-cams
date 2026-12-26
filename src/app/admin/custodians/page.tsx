
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Users,
  UserPlus,
  RefreshCw,
  History,
  ShieldCheck,
  UserRound,
  AlertCircle,
  CheckCircle2,
  Clock,
  X,
} from "lucide-react";

type Manager = {
  id: string;
  fullName: string;
  role: string;
  isActive: boolean;
  _count?: { subordinates: number };
};

type Subordinate = {
  id: string;
  fullName: string;
  username: string;
  role: string;
  isActive: boolean;
  managerId: string | null;
  manager?: Manager | null;
};

type UserRecord = Manager | Subordinate;

type HistoryRecord = {
  id: string;
  action: string;
  entityId: string | null;
  description: string | null;
  metadata: {
    assignment?: {
      subordinateName?: string;
      previousManagerName?: string | null;
      newManagerName?: string | null;
      recordType?: string;
    };
  } | null;
  createdAt: string;
  performedByUser?: { fullName: string } | null;
};

const HEAD_ROLES = [
  "HEAD_OF_ICT",
  "HCAM",
  "HEAD_OF_MAINTENANCE_SERVICE",
];

const ROLE_LABELS: Record<string, string> = {
  HEAD_OF_ICT: "Head of ICT",
  HCAM: "Head Custodian – Administration",
  HEAD_OF_MAINTENANCE_SERVICE: "Head of Maintenance & Service",
};

export default function CustodianManagementPage() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [selectedUser, setSelectedUser] = useState("");
  const [selectedManager, setSelectedManager] = useState("");
  const [activeTab, setActiveTab] = useState<"teams" | "history">("teams");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [usersResponse, historyResponse] = await Promise.all([
        fetch("/api/admin/users", { cache: "no-store" }),
        fetch("/api/admin/custodians/history", { cache: "no-store" }),
      ]);

      if (usersResponse.status === 401 || historyResponse.status === 401) {
        window.location.href = "/login";
        return;
      }

      if (!usersResponse.ok || !historyResponse.ok) {
        throw new Error("Imeshindikana kupata taarifa za custodians.");
      }

      const usersData = await usersResponse.json();
      const historyData = await historyResponse.json();

      if (!usersData.success || !historyData.success) {
        throw new Error("API imerudisha taarifa zisizokamilika.");
      }

      setUsers(usersData.users);
      setHistory(historyData.history);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Hitilafu imetokea."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const managers = users.filter(
    (user): user is Manager =>
      HEAD_ROLES.includes(user.role)
  );

  const subordinates = users.filter(
    (user): user is Subordinate =>
      user.role === "SUBORDINATE"
  );

  async function saveAssignment() {
    if (!selectedUser || !selectedManager) {
      setError("Chagua subordinate na Head Custodian.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedUser,
          managerId: selectedManager,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || result.error || "Assignment imeshindikana.");
      }

      setSuccess("Subordinate assignment imehifadhiwa kikamilifu.");
      setShowForm(false);
      setSelectedUser("");
      setSelectedManager("");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Imeshindikana kuhifadhi assignment."
      );
    } finally {
      setSaving(false);
    }
  }

  async function unassignSubordinate(user: Subordinate) {
    if (!window.confirm(`Una uhakika unataka kumuondoa ${user.fullName} kwa Head Custodian wake?`)) {
      return;
    }

    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: user.id,
          managerId: null,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || result.error || "Unassignment imeshindikana.");
      }

      setSuccess("Subordinate ameondolewa kwenye assignment.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hitilafu imetokea.");
    }
  }

  function formatDate(value: string) {
    return new Date(value).toLocaleString("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/admin"
              className="mb-3 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-blue-700"
            >
              <ArrowLeft size={16} /> Back to Admin Dashboard
            </Link>

            <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
              Custodian Management
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage Head Custodians, subordinate assignments and assignment history.
            </p>
          </div>

          <button
            onClick={loadData}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle size={18} /> {error}
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
            <CheckCircle2 size={18} /> {success}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard label="Head Custodians" value={managers.length} icon={<ShieldCheck />} />
          <StatCard label="Subordinates" value={subordinates.length} icon={<Users />} />
          <StatCard label="Assignment History" value={history.length} icon={<History />} />
        </div>

        <div className="flex gap-2 border-b border-slate-200">
          <button
            onClick={() => setActiveTab("teams")}
            className={`border-b-2 px-4 py-3 text-sm font-semibold ${
              activeTab === "teams"
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-500"
            }`}
          >
            <Users className="mr-2 inline" size={16} /> Custodian Teams
          </button>

          <button
            onClick={() => setActiveTab("history")}
            className={`border-b-2 px-4 py-3 text-sm font-semibold ${
              activeTab === "history"
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-500"
            }`}
          >
            <History className="mr-2 inline" size={16} /> Assignment History
          </button>
        </div>

        {loading ? (
          <div className="rounded-xl border bg-white p-12 text-center text-slate-500">
            Loading custodian information...
          </div>
        ) : activeTab === "teams" ? (
          <section className="space-y-5">

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Custodian Teams</h2>
                <p className="text-sm text-slate-500">
                  Each Head Custodian may manage a maximum of five subordinates.
                </p>
              </div>

              <button
                onClick={() => {
                  setError("");
                  setSuccess("");
                  setShowForm(true);
                }}
                className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
              >
                <UserPlus size={17} /> Assign Subordinate
              </button>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {managers.map((manager) => {
                const team = subordinates.filter(
                  (user) => user.managerId === manager.id
                );
                const remaining = Math.max(0, 5 - team.length);

                return (
                  <article key={manager.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
                      <div className="flex gap-3">
                        <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
                          <ShieldCheck size={24} />
                        </div>
                        <div>
                          <h3 className="font-bold text-slate-900">{manager.fullName}</h3>
                          <p className="mt-1 text-xs text-slate-500">
                            {ROLE_LABELS[manager.role] || manager.role}
                          </p>
                          <span className={`mt-2 inline-block rounded-full px-2 py-1 text-xs font-semibold ${
                            manager.isActive
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}>
                            {manager.isActive ? "Active" : "Inactive"}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-2xl font-bold text-slate-900">{team.length}/5</p>
                        <p className="text-xs text-slate-500">Team capacity</p>
                      </div>
                    </div>

                    <div className="px-5 py-3">
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-blue-600"
                          style={{ width: `${Math.min(100, team.length * 20)}%` }}
                        />
                      </div>
                      <p className="mt-2 text-xs text-slate-500">
                        {remaining} assignment slot{remaining === 1 ? "" : "s"} remaining
                      </p>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {team.length === 0 ? (
                        <p className="p-5 text-sm text-slate-400">
                          No subordinate assigned.
                        </p>
                      ) : (
                        team.map((user) => (
                          <div key={user.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                            <div className="flex items-center gap-3">
                              <div className="rounded-full bg-slate-100 p-2 text-slate-600">
                                <UserRound size={18} />
                              </div>
                              <div>
                                <p className="text-sm font-semibold text-slate-800">{user.fullName}</p>
                                <p className="text-xs text-slate-500">{user.username}</p>
                                <p className="text-xs text-slate-400">
                                  {user.isActive ? "Active" : "Inactive"}
                                </p>
                              </div>
                            </div>
                            <button
                              onClick={() => unassignSubordinate(user)}
                              className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                            >
                              Unassign
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {managers.length !== 3 && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                Expected 3 Head Custodians, but the API returned {managers.length}. Verify account roles before making assignments.
              </p>
            )}
          </section>
        ) : (
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b p-5">
              <h2 className="font-bold text-slate-900">Assignment Audit History</h2>
              <p className="mt-1 text-sm text-slate-500">
                Historical assignment, transfer and unassignment records.
              </p>
            </div>

            {history.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No assignment history available.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Date</th>
                      <th className="px-5 py-3">Action</th>
                      <th className="px-5 py-3">Subordinate</th>
                      <th className="px-5 py-3">Previous Head</th>
                      <th className="px-5 py-3">New Head</th>
                      <th className="px-5 py-3">Recorded By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {history.map((record) => {
                      const assignment = record.metadata?.assignment;
                      return (
                        <tr key={record.id}>
                          <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                            {formatDate(record.createdAt)}
                          </td>
                          <td className="px-5 py-4">
                            <span className="rounded-full bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700">
                              {record.action.replaceAll("_", " ")}
                            </span>
                            {assignment?.recordType === "INITIAL_BASELINE" && (
                              <p className="mt-1 text-xs text-amber-600">Baseline record</p>
                            )}
                          </td>
                          <td className="px-5 py-4 font-medium text-slate-800">
                            {assignment?.subordinateName || record.entityId || "—"}
                          </td>
                          <td className="px-5 py-4 text-slate-600">
                            {assignment?.previousManagerName || "—"}
                          </td>
                          <td className="px-5 py-4 text-slate-600">
                            {assignment?.newManagerName || "—"}
                          </td>
                          <td className="px-5 py-4 text-slate-600">
                            {record.performedByUser?.fullName || "System / Baseline"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {showForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
              <div className="mb-5 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">Assign Subordinate</h2>
                <button onClick={() => setShowForm(false)} className="rounded-lg p-2 hover:bg-slate-100">
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">Subordinate</label>
                  <select
                    value={selectedUser}
                    onChange={(event) => setSelectedUser(event.target.value)}
                    className="w-full rounded-lg border border-slate-300 p-3 text-sm"
                  >
                    <option value="">Select subordinate</option>
                    {subordinates.filter((user) => !user.managerId).map((user) => (
                      <option key={user.id} value={user.id}>
                        {user.fullName} ({user.username})
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-slate-500">
                    Only currently unassigned subordinates are shown here.
                  </p>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">Head Custodian</label>
                  <select
                    value={selectedManager}
                    onChange={(event) => setSelectedManager(event.target.value)}
                    className="w-full rounded-lg border border-slate-300 p-3 text-sm"
                  >
                    <option value="">Select Head Custodian</option>
                    {managers.filter((manager) => {
                      const count = subordinates.filter((user) => user.managerId === manager.id).length;
                      return manager.isActive && count < 5;
                    }).map((manager) => (
                      <option key={manager.id} value={manager.id}>
                        {manager.fullName} ({subordinates.filter((user) => user.managerId === manager.id).length}/5)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex justify-end gap-3 pt-3">
                  <button
                    onClick={() => setShowForm(false)}
                    className="rounded-lg border px-4 py-2 text-sm font-semibold text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={saveAssignment}
                    disabled={saving || !selectedUser || !selectedManager}
                    className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {saving ? "Saving..." : "Save Assignment"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </main>
  );
}

function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-500">{label}</p>
          <p className="mt-1 text-3xl font-bold text-slate-900">{value}</p>
        </div>
        <div className="rounded-xl bg-blue-50 p-3 text-blue-700">{icon}</div>
      </div>
    </div>
  );
}
