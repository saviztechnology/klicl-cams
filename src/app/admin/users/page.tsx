
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import {
  Search,
  Plus,
  Users,
  UserCheck,
  UserX,
  ShieldCheck,
  RefreshCw,
  X,
  Eye,
  EyeOff,
  UserPlus,
  AlertCircle,
  CheckCircle2,
  Building2,
  Crown,
  Pencil,
  Power,
  KeyRound,
  Trash2,
} from "lucide-react";

type UserRole =
  | "SYSTEM_ADMIN"
  | "MANAGING_DIRECTOR"
  | "HEAD_OF_ICT"
  | "HCAM"
  | "HEAD_OF_MAINTENANCE_SERVICE"
  | "HEAD_OF_FINANCE"
  | "FINANCE_OFFICER"
  | "SUBORDINATE";

type Employee = {
  id: string;
  employeeNo: string;
  fullName: string;
  jobTitle: string | null;
  department: { name: string } | null;
};

type ManagedUser = {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  managerId: string | null;
  employeeId: string | null;
  createdAt: string;
  manager: {
    id: string;
    fullName: string;
    role: UserRole;
  } | null;
  employee: {
    id: string;
    employeeNo: string;
    fullName: string;
    jobTitle: string | null;
    department: { id: string; name: string } | null;
  } | null;
  _count: { subordinates: number };
};

type ApiData = {
  success: boolean;
  message?: string;
  users?: ManagedUser[];
  employees?: Employee[];
  statistics?: {
    totalUsers: number;
    activeUsers: number;
    inactiveUsers: number;
    roleCounts: Record<string, number>;
    headCustodians: number;
  };
};

const roles: { value: UserRole; label: string }[] = [
  { value: "SYSTEM_ADMIN", label: "System Administrator" },
  { value: "MANAGING_DIRECTOR", label: "Managing Director" },
  { value: "HEAD_OF_ICT", label: "Head of ICT" },
  { value: "HCAM", label: "Human Resource & Capital Manager" },
  {
    value: "HEAD_OF_MAINTENANCE_SERVICE",
    label: "Head of Maintenance & Service",
  },
  { value: "HEAD_OF_FINANCE", label: "Head of Finance" },
  { value: "FINANCE_OFFICER", label: "Finance Officer" },
  { value: "SUBORDINATE", label: "Subordinate" },
];

const headRoles: UserRole[] = [
  "HEAD_OF_ICT",
  "HCAM",
  "HEAD_OF_MAINTENANCE_SERVICE",
];

function roleLabel(role: UserRole) {
  return roles.find((item) => item.value === role)?.label ?? role;
}

function roleBadge(role: UserRole) {
  if (role === "SYSTEM_ADMIN") return "bg-purple-100 text-purple-800";
  if (headRoles.includes(role)) return "bg-blue-100 text-blue-800";
  if (role === "MANAGING_DIRECTOR") return "bg-amber-100 text-amber-800";

  if (role === "HEAD_OF_FINANCE" || role === "FINANCE_OFFICER") {
    return "bg-emerald-100 text-emerald-800";
  }

  return "bg-gray-100 text-gray-700";
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [statistics, setStatistics] = useState<ApiData["statistics"]>();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [showForm, setShowForm] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [resetUser, setResetUser] = useState<ManagedUser | null>(null);

  const [newPassword, setNewPassword] = useState("");

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    username: "",
    fullName: "",
    password: "",
    role: "SUBORDINATE" as UserRole,
    employeeId: "",
    managerId: "",
  });

  const [editForm, setEditForm] = useState({
    username: "",
    fullName: "",
    role: "SUBORDINATE" as UserRole,
    employeeId: "",
    managerId: "",
  });

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/users", {
        method: "GET",
        cache: "no-store",
      });

      const data: ApiData = await response.json();

      if (response.status === 401 || response.status === 403) {
        setError(
          "Huna ruhusa ya kufungua ukurasa huu. Ingia kama System Admin."
        );
        setUsers([]);
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Imeshindikana kupata watumiaji.");
      }

      setUsers(data.users ?? []);
      setEmployees(data.employees ?? []);
      setStatistics(data.statistics);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Hitilafu imetokea."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const headCustodians = useMemo(
    () => users.filter((user) => headRoles.includes(user.role)),
    [users]
  );

  const availableManagers = headCustodians.filter(
    (head) => head.isActive
  );

  const employeeOptions = useMemo(() => {
    const linkedEmployees = users
      .filter((user) => user.employee)
      .map((user) => ({
        id: user.employee!.id,
        employeeNo: user.employee!.employeeNo,
        fullName: user.employee!.fullName,
        jobTitle: user.employee!.jobTitle,
        department: user.employee!.department
          ? { name: user.employee!.department.name }
          : null,
      }));

    const combined = [...employees, ...linkedEmployees];

    return Array.from(
      new Map(
        combined.map((employee) => [employee.id, employee])
      ).values()
    );
  }, [employees, users]);

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return users.filter((user) => {
      const matchesSearch =
        !query ||
        user.fullName.toLowerCase().includes(query) ||
        user.username.toLowerCase().includes(query) ||
        user.employee?.employeeNo.toLowerCase().includes(query);

      const matchesRole =
        roleFilter === "ALL" || user.role === roleFilter;

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && user.isActive) ||
        (statusFilter === "INACTIVE" && !user.isActive);

      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  const requiresManager = form.role === "SUBORDINATE";

  const selectedManager = availableManagers.find(
    (manager) => manager.id === form.managerId
  );

  const managerLimitReached =
    selectedManager !== undefined &&
    selectedManager._count.subordinates >= 5;

  function updateForm(
    field: keyof typeof form,
    value: string
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
      ...(field === "role" && value !== "SUBORDINATE"
        ? { managerId: "" }
        : {}),
    }));
  }

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setMessage("");
    setError("");

    if (requiresManager && !form.managerId) {
      setError("Chagua Head Custodian wa kusimamia Subordinate.");
      return;
    }

    if (requiresManager && managerLimitReached) {
      setError("Head Custodian huyu tayari ana Subordinates watano.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: form.username,
          fullName: form.fullName,
          password: form.password,
          role: form.role,
          employeeId: form.employeeId || null,
          managerId: requiresManager ? form.managerId : null,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Imeshindikana kuunda akaunti."
        );
      }

      setMessage(data.message || "Akaunti imeundwa kikamilifu.");

      setForm({
        username: "",
        fullName: "",
        password: "",
        role: "SUBORDINATE",
        employeeId: "",
        managerId: "",
      });

      setShowForm(false);
      await loadUsers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Hitilafu imetokea."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function openEdit(user: ManagedUser) {
    setError("");
    setMessage("");

    setEditingUser(user);

    setEditForm({
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      employeeId: user.employeeId ?? "",
      managerId: user.managerId ?? "",
    });
  }

  async function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!editingUser) return;

    setSubmitting(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: editingUser.id,
          action: "UPDATE_DETAILS",
          username: editForm.username,
          fullName: editForm.fullName,
          role: editForm.role,
          employeeId: editForm.employeeId || null,
          managerId:
            editForm.role === "SUBORDINATE"
              ? editForm.managerId || null
              : null,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Imeshindikana kubadilisha taarifa."
        );
      }

      setMessage(data.message || "Taarifa zimebadilishwa.");
      setEditingUser(null);
      await loadUsers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Hitilafu imetokea."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleUserStatus(user: ManagedUser) {
    const nextStatus = !user.isActive;

    const confirmed = window.confirm(
      nextStatus
        ? `Una uhakika unataka kuwezesha akaunti ya ${user.fullName}?`
        : `Una uhakika unataka kusimamisha akaunti ya ${user.fullName}?`
    );

    if (!confirmed) return;

    setError("");
    setMessage("");
    setSubmitting(true);

    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: user.id,
          action: "TOGGLE_STATUS",
          isActive: nextStatus,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Imeshindikana kubadilisha status."
        );
      }

      setMessage(data.message || "Status imebadilishwa.");
      await loadUsers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Hitilafu imetokea."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function submitPasswordReset(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!resetUser) return;

    if (newPassword.length < 8) {
      setError("Password lazima iwe na angalau herufi 8.");
      return;
    }

    setSubmitting(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: resetUser.id,
          action: "RESET_PASSWORD",
          password: newPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Imeshindikana kuweka password."
        );
      }

      setMessage(data.message || "Password imebadilishwa.");
      setResetUser(null);
      setNewPassword("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Hitilafu imetokea."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteUser(user: ManagedUser) {
    const confirmed = window.confirm(
      `TAHADHARI!\n\nUnataka kufuta akaunti ya ${user.fullName} (@${user.username})?\n\nKitendo hiki hakiwezi kurejeshwa.`
    );

    if (!confirmed) return;

    setError("");
    setMessage("");
    setSubmitting(true);

    try {
      const response = await fetch("/api/admin/users", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: user.id,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Imeshindikana kufuta akaunti."
        );
      }

      setMessage(data.message || "Akaunti imefutwa.");
      await loadUsers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Hitilafu imetokea."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f4f5f7] p-4 text-gray-900 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

        {/* PAGE HEADING */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#987044]">
              KLICL CAMS / SYSTEM ADMINISTRATION
            </p>

            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              User Management
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              Simamia akaunti, majukumu na mgawanyo wa watumiaji wa mfumo.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadUsers()}
              disabled={loading || submitting}
              className="inline-flex items-center gap-2 border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-gray-50 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={loading ? "animate-spin" : ""}
              />
              Refresh
            </button>

            <button
              type="button"
              onClick={() => {
                setError("");
                setMessage("");
                setShowPassword(false);
                setShowForm(true);
              }}
              className="inline-flex items-center gap-2 bg-[#35251d] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#513a2d]"
            >
              <Plus size={17} />
              Add User
            </button>
          </div>
        </div>

        {/* NOTIFICATIONS */}
        {message && (
          <div className="flex items-center gap-2 border border-green-200 bg-green-50 p-3 text-sm text-green-800">
            <CheckCircle2 size={18} />
            {message}

            <button
              type="button"
              onClick={() => setMessage("")}
              className="ml-auto"
            >
              <X size={17} />
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle size={18} />
            {error}

            <button
              type="button"
              onClick={() => setError("")}
              className="ml-auto"
            >
              <X size={17} />
            </button>
          </div>
        )}

        {/* STATISTICS */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Users"
            value={statistics?.totalUsers ?? 0}
            icon={<Users size={21} />}
            description="Akaunti zote zilizosajiliwa"
          />

          <StatCard
            title="Active Users"
            value={statistics?.activeUsers ?? 0}
            icon={<UserCheck size={21} />}
            description="Akaunti zinazoweza kuingia"
          />

          <StatCard
            title="Inactive Users"
            value={statistics?.inactiveUsers ?? 0}
            icon={<UserX size={21} />}
            description="Akaunti zisizotumika"
          />

          <StatCard
            title="Head Custodians"
            value={`${statistics?.headCustodians ?? 0} / 3`}
            icon={<Crown size={21} />}
            description="Nafasi tatu za usimamizi"
          />
        </section>

        {/* HEAD CUSTODIAN STRUCTURE */}
        <section className="border border-gray-200 bg-white">
          <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
            <div>
              <h2 className="font-bold">
                Head Custodian Structure
              </h2>

              <p className="mt-1 text-xs text-gray-500">
                Kila Head Custodian anaweza kusimamia Subordinates wasiozidi 5.
              </p>
            </div>

            <Crown size={20} className="text-[#987044]" />
          </div>

          <div className="grid grid-cols-1 divide-y divide-gray-100 md:grid-cols-3 md:divide-x md:divide-y-0">
            {headRoles.map((role) => {
              const head = headCustodians.find(
                (user) => user.role === role
              );

              return (
                <div key={role} className="p-5">
                  <p className="text-xs font-bold uppercase tracking-wide text-gray-500">
                    {roleLabel(role)}
                  </p>

                  {head ? (
                    <>
                      <p className="mt-3 font-semibold">
                        {head.fullName}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        @{head.username}
                      </p>

                      <div className="mt-4 flex items-center justify-between text-xs">
                        <span className="text-gray-500">
                          Subordinates
                        </span>

                        <span className="font-bold">
                          {head._count.subordinates} / 5
                        </span>
                      </div>

                      <div className="mt-2 h-1.5 bg-gray-100">
                        <div
                          className="h-1.5 bg-[#987044]"
                          style={{
                            width: `${Math.min(
                              (head._count.subordinates / 5) * 100,
                              100
                            )}%`,
                          }}
                        />
                      </div>

                      <p className="mt-2 text-xs">
                        <span
                          className={
                            head.isActive
                              ? "text-green-700"
                              : "text-red-600"
                          }
                        >
                          {head.isActive ? "Active" : "Inactive"}
                        </span>
                      </p>
                    </>
                  ) : (
                    <p className="mt-3 text-sm text-amber-700">
                      Nafasi hii bado haijajazwa.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* USERS TABLE */}
        <section className="border border-gray-200 bg-white">
          <div className="border-b border-gray-200 p-5">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div>
                <h2 className="font-bold">System Users</h2>

                <p className="mt-1 text-xs text-gray-500">
                  Watumiaji wote wa KLICL CAMS.
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative">
                  <Search
                    size={17}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                  />

                  <input
                    value={search}
                    onChange={(event) =>
                      setSearch(event.target.value)
                    }
                    placeholder="Search name, username..."
                    className="w-full border border-gray-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#987044] sm:w-64"
                  />
                </div>

                <select
                  value={roleFilter}
                  onChange={(event) =>
                    setRoleFilter(event.target.value)
                  }
                  className="border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#987044]"
                >
                  <option value="ALL">All Roles</option>

                  {roles.map((role) => (
                    <option key={role.value} value={role.value}>
                      {role.label}
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(event.target.value)
                  }
                  className="border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#987044]"
                >
                  <option value="ALL">All Status</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-4">User</th>
                  <th className="px-5 py-4">Role</th>
                  <th className="px-5 py-4">Employee</th>
                  <th className="px-5 py-4">Reports To</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Created</th>
                  <th className="px-5 py-4">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-12 text-center text-gray-500"
                    >
                      <RefreshCw
                        className="mx-auto mb-2 animate-spin"
                        size={20}
                      />
                      Inapakia watumiaji...
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-12 text-center text-gray-500"
                    >
                      Hakuna mtumiaji aliyepatikana.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => (
                    <tr key={user.id} className="hover:bg-gray-50">
                      <td className="px-5 py-4">
                        <div className="font-semibold">
                          {user.fullName}
                        </div>

                        <div className="mt-1 text-xs text-gray-500">
                          @{user.username}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-block px-2.5 py-1 text-xs font-semibold ${roleBadge(user.role)}`}
                        >
                          {roleLabel(user.role)}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        {user.employee ? (
                          <>
                            <div className="font-medium">
                              {user.employee.employeeNo}
                            </div>

                            <div className="mt-1 text-xs text-gray-500">
                              {user.employee.department?.name ??
                                "No department"}
                            </div>
                          </>
                        ) : (
                          <span className="text-xs text-gray-400">
                            Not linked
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        {user.manager ? (
                          <div>
                            <div className="font-medium">
                              {user.manager.fullName}
                            </div>

                            <div className="mt-1 text-xs text-gray-500">
                              {roleLabel(user.manager.role)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">
                            —
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            user.isActive
                              ? "text-green-700"
                              : "text-red-600"
                          }`}
                        >
                          <span
                            className={`h-2 w-2 ${
                              user.isActive
                                ? "bg-green-500"
                                : "bg-red-500"
                            }`}
                          />

                          {user.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-xs text-gray-500">
                        {new Date(
                          user.createdAt
                        ).toLocaleDateString()}
                      </td>

                      {/* ACTIONS */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            title="Edit User"
                            onClick={() => openEdit(user)}
                            disabled={submitting}
                            className="border border-blue-200 p-2 text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                          >
                            <Pencil size={16} />
                          </button>

                          <button
                            type="button"
                            title="Reset Password"
                            onClick={() => {
                              setError("");
                              setMessage("");
                              setNewPassword("");
                              setResetUser(user);
                            }}
                            disabled={submitting}
                            className="border border-amber-200 p-2 text-amber-700 hover:bg-amber-50 disabled:opacity-50"
                          >
                            <KeyRound size={16} />
                          </button>

                          <button
                            type="button"
                            title={
                              user.isActive
                                ? "Deactivate User"
                                : "Activate User"
                            }
                            onClick={() =>
                              void toggleUserStatus(user)
                            }
                            disabled={submitting}
                            className={`border p-2 disabled:opacity-50 ${
                              user.isActive
                                ? "border-red-200 text-red-600 hover:bg-red-50"
                                : "border-green-200 text-green-700 hover:bg-green-50"
                            }`}
                          >
                            <Power size={16} />
                          </button>

                          <button
                            type="button"
                            title="Delete User"
                            onClick={() => void deleteUser(user)}
                            disabled={submitting}
                            className="border border-red-200 p-2 text-red-700 hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="border-t border-gray-200 px-5 py-3 text-xs text-gray-500">
            Showing {filteredUsers.length} of {users.length} users
          </div>
        </section>

        {/* ADD USER MODAL */}
        {showForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
            <div className="my-6 w-full max-w-2xl border border-gray-200 bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
                <div>
                  <h2 className="text-lg font-bold">
                    Create User Account
                  </h2>

                  <p className="mt-1 text-xs text-gray-500">
                    Jaza taarifa za akaunti mpya.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="p-2 text-gray-500 hover:bg-gray-100"
                >
                  <X size={20} />
                </button>
              </div>

              <form
                onSubmit={createUser}
                className="space-y-4 p-5"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField label="Full Name">
                    <input
                      required
                      value={form.fullName}
                      onChange={(event) =>
                        updateForm("fullName", event.target.value)
                      }
                      placeholder="Enter full name"
                      className="form-input"
                    />
                  </FormField>

                  <FormField label="Username">
                    <input
                      required
                      minLength={3}
                      maxLength={50}
                      value={form.username}
                      onChange={(event) =>
                        updateForm("username", event.target.value)
                      }
                      placeholder="Enter username"
                      className="form-input"
                    />
                  </FormField>

                  <FormField label="Password">
                    <div className="relative">
                      <input
                        required
                        minLength={8}
                        type={showPassword ? "text" : "password"}
                        value={form.password}
                        onChange={(event) =>
                          updateForm("password", event.target.value)
                        }
                        placeholder="Minimum 8 characters"
                        className="form-input pr-11"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setShowPassword((value) => !value)
                        }
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500"
                      >
                        {showPassword ? (
                          <EyeOff size={17} />
                        ) : (
                          <Eye size={17} />
                        )}
                      </button>
                    </div>
                  </FormField>

                  <FormField label="System Role">
                    <select
                      required
                      value={form.role}
                      onChange={(event) =>
                        updateForm("role", event.target.value)
                      }
                      className="form-input"
                    >
                      {roles.map((role) => (
                        <option
                          key={role.value}
                          value={role.value}
                        >
                          {role.label}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <FormField label="Link Employee (Optional)">
                    <select
                      value={form.employeeId}
                      onChange={(event) =>
                        updateForm("employeeId", event.target.value)
                      }
                      className="form-input"
                    >
                      <option value="">No employee linked</option>

                      {employees.map((employee) => (
                        <option
                          key={employee.id}
                          value={employee.id}
                        >
                          {employee.employeeNo} — {employee.fullName}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  {requiresManager && (
                    <FormField label="Assign Head Custodian">
                      <select
                        required
                        value={form.managerId}
                        onChange={(event) =>
                          updateForm("managerId", event.target.value)
                        }
                        className="form-input"
                      >
                        <option value="">
                          Select Head Custodian
                        </option>

                        {availableManagers.map((manager) => (
                          <option
                            key={manager.id}
                            value={manager.id}
                            disabled={
                              manager._count.subordinates >= 5
                            }
                          >
                            {manager.fullName} (
                            {manager._count.subordinates}/5)
                          </option>
                        ))}
                      </select>

                      {managerLimitReached && (
                        <p className="mt-1 text-xs text-red-600">
                          Head Custodian huyu amefikisha Subordinates watano.
                        </p>
                      )}
                    </FormField>
                  )}
                </div>

                {headRoles.includes(form.role) && (
                  <div className="border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
                    <div className="flex items-center gap-2 font-semibold">
                      <ShieldCheck size={17} />
                      Head Custodian Account
                    </div>

                    <p className="mt-1 text-xs">
                      Mfumo utaunganisha categories zinazohusika na nafasi hii
                      moja kwa moja.
                    </p>
                  </div>
                )}

                {requiresManager &&
                  availableManagers.length === 0 && (
                    <div className="border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                      Hakuna Head Custodian active. Tengeneza akaunti za Head
                      Custodian kwanza kabla ya kuongeza Subordinate.
                    </div>
                  )}

                <div className="flex flex-col-reverse justify-end gap-2 border-t border-gray-200 pt-4 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="border border-gray-300 px-5 py-2.5 text-sm font-semibold hover:bg-gray-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      (requiresManager &&
                        (!form.managerId || managerLimitReached))
                    }
                    className="inline-flex items-center justify-center gap-2 bg-[#35251d] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#513a2d] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <UserPlus size={17} />
                    {submitting ? "Creating..." : "Create Account"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* EDIT USER MODAL */}
        {editingUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
            <div className="my-6 w-full max-w-2xl border border-gray-200 bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
                <div>
                  <h2 className="text-lg font-bold">
                    Edit User Account
                  </h2>

                  <p className="mt-1 text-xs text-gray-500">
                    Badilisha taarifa za {editingUser.fullName}.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="p-2 text-gray-500 hover:bg-gray-100"
                >
                  <X size={20} />
                </button>
              </div>

              <form
                onSubmit={submitEdit}
                className="space-y-4 p-5"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField label="Full Name">
                    <input
                      required
                      value={editForm.fullName}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          fullName: event.target.value,
                        }))
                      }
                      className="form-input"
                    />
                  </FormField>

                  <FormField label="Username">
                    <input
                      required
                      minLength={3}
                      maxLength={50}
                      value={editForm.username}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          username: event.target.value,
                        }))
                      }
                      className="form-input"
                    />
                  </FormField>

                  <FormField label="System Role">
                    <select
                      required
                      value={editForm.role}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          role: event.target.value as UserRole,
                          managerId: "",
                        }))
                      }
                      className="form-input"
                    >
                      {roles.map((role) => (
                        <option
                          key={role.value}
                          value={role.value}
                        >
                          {role.label}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <FormField label="Link Employee">
                    <select
                      value={editForm.employeeId}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          employeeId: event.target.value,
                        }))
                      }
                      className="form-input"
                    >
                      <option value="">No employee linked</option>

                      {employeeOptions.map((employee) => (
                        <option
                          key={employee.id}
                          value={employee.id}
                        >
                          {employee.employeeNo} — {employee.fullName}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  {editForm.role === "SUBORDINATE" && (
                    <FormField label="Assign Head Custodian">
                      <select
                        required
                        value={editForm.managerId}
                        onChange={(event) =>
                          setEditForm((current) => ({
                            ...current,
                            managerId: event.target.value,
                          }))
                        }
                        className="form-input"
                      >
                        <option value="">
                          Select Head Custodian
                        </option>

                        {availableManagers.map((manager) => (
                          <option
                            key={manager.id}
                            value={manager.id}
                            disabled={
                              manager._count.subordinates >= 5 &&
                              manager.id !== editingUser.managerId
                            }
                          >
                            {manager.fullName} (
                            {manager._count.subordinates}/5)
                          </option>
                        ))}
                      </select>
                    </FormField>
                  )}
                </div>

                {headRoles.includes(editForm.role) && (
                  <div className="border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">
                    Mfumo utaunganisha categories zinazohusika na Head Custodian
                    huyu.
                  </div>
                )}

                <div className="flex flex-col-reverse justify-end gap-2 border-t border-gray-200 pt-4 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setEditingUser(null)}
                    className="border border-gray-300 px-5 py-2.5 text-sm font-semibold hover:bg-gray-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="bg-[#35251d] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#513a2d] disabled:opacity-50"
                  >
                    {submitting ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* RESET PASSWORD MODAL */}
        {resetUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-md border border-gray-200 bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
                <div>
                  <h2 className="font-bold">
                    Reset Password
                  </h2>

                  <p className="mt-1 text-xs text-gray-500">
                    Akaunti: {resetUser.username}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setResetUser(null)}
                  className="p-2 text-gray-500 hover:bg-gray-100"
                >
                  <X size={20} />
                </button>
              </div>

              <form
                onSubmit={submitPasswordReset}
                className="space-y-4 p-5"
              >
                <FormField label="New Password">
                  <input
                    required
                    minLength={8}
                    type="password"
                    value={newPassword}
                    onChange={(event) =>
                      setNewPassword(event.target.value)
                    }
                    placeholder="Minimum 8 characters"
                    className="form-input"
                  />
                </FormField>

                <p className="text-xs text-gray-500">
                  Password mpya itatumika mtumiaji atakapoingia tena.
                </p>

                <div className="flex justify-end gap-2 border-t border-gray-200 pt-4">
                  <button
                    type="button"
                    onClick={() => setResetUser(null)}
                    className="border border-gray-300 px-4 py-2 text-sm font-semibold"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={submitting || newPassword.length < 8}
                    className="bg-[#35251d] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {submitting ? "Updating..." : "Reset Password"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* FOOTER */}
        <div className="flex items-center gap-2 border border-gray-200 bg-white p-4 text-xs text-gray-500">
          <Building2 size={17} />
          KILIMANJARO INTERNATIONAL LEATHER INDUSTRIES CO. LTD — KLICL CAMS
        </div>
      </div>

      <style jsx>{`
        .form-input {
          width: 100%;
          border: 1px solid #d1d5db;
          background: white;
          padding: 10px 12px;
          font-size: 13px;
          outline: none;
        }

        .form-input:focus {
          border-color: #987044;
          box-shadow: 0 0 0 1px #987044;
        }
      `}</style>
    </main>
  );
}

function StatCard({
  title,
  value,
  icon,
  description,
}: {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  description: string;
}) {
  return (
    <div className="border border-gray-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-gray-500">
          {title}
        </p>

        <span className="text-[#987044]">
          {icon}
        </span>
      </div>

      <p className="mt-3 text-3xl font-bold tracking-tight">
        {value}
      </p>

      <p className="mt-1 text-xs text-gray-400">
        {description}
      </p>
    </div>
  );
}

function FormField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-gray-600">
        {label}
      </span>

      {children}
    </label>
  );
}
