
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
  Activity, AlertTriangle, BarChart3, Bell, Boxes, Building2,
  Calculator, CheckCircle2, ChevronRight, ClipboardList,
  Clock3, Database, FileSpreadsheet, FileText, FolderOpen, History,
  LayoutDashboard, Menu, Package, RefreshCw, ShieldCheck, Trash2,
  UserRound, UserCog, Wallet, Wrench, X, Users, Search, ArrowUpRight,
  TrendingUp
} from "lucide-react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  BarChart,
  Bar,
} from "recharts";

type Role =
  | "SYSTEM_ADMIN"
  | "MANAGING_DIRECTOR"
  | "HEAD_OF_FINANCE"
  | "FINANCE_OFFICER"
  | "HEAD_OF_ICT"
  | "HCAM"
  | "HEAD_OF_MAINTENANCE_SERVICE"
  | "SUBORDINATE";

type DashboardData = {
  success: boolean;
  user: {
    id: string;
    fullName: string;
    role: Role;
    isActive: boolean;
  };
  scope: string;
  stats: {
    totalAssets: number;
    availableAssets: number;
    assignedAssets: number;
    maintenanceAssets: number;
    disposedAssets: number;
    lostAssets: number;
    pendingRegistrations: number;
    pendingMaintenance: number;
    completionReviews: number;
    pendingDisposals: number;
  };
  categories: {
    id: string;
    name: string;
    code: string;
    totalAssets: number;
  }[];
  custodianSummary: {
    role: string;
    totalAssets: number;
  }[];
  registrationTrend: {
  month: string;
  total: number;
}[];
  recentAssets: {
    id: string;
    assetCode: string;
    name: string;
    status: string;
    createdAt: string;
    category: { name: string; code: string };
    department: { name: string } | null;
  }[];
  recentActivities: {
    id: string;
    action: string;
    entity: string;
    description: string;
    createdAt: string;
    performedByUser: { fullName: string } | null;
  }[];
};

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
    location: { id: string; name: string; code: string; type: string } | null;
  };
  notes: string | null;
  assignedAt: string;
  completedAt: string | null;
  readAt: string | null;
  verificationSummary: {
    totalVerificationRecords: number;
    verifiedAssets: number;
  };
};

type InspectorData = {
  inspector: { id: string; username: string; fullName: string };
  summary: { totalAssignments: number; unreadNotifications: number };
  assignments: Assignment[];
};

const HEADS = [
  "HEAD_OF_ICT",
  "HCAM",
  "HEAD_OF_MAINTENANCE_SERVICE",
];

const FINANCE = ["SYSTEM_ADMIN", "HEAD_OF_FINANCE", "FINANCE_OFFICER"];
const ADMIN = ["SYSTEM_ADMIN"];

const modules = [
  {
    section: "ASSET MANAGEMENT",
    title: "Asset Management",
    items: [
      { label: "All Assets", description: "View and manage assets under your authorized scope.", href: "/my-managed-assets", icon: Package },
      { label: "My Assets", description: "View assets assigned to your account.", href: "/my-assets", icon: Boxes },
      { label: "Asset Registration", description: "Register new company assets.", href: "/assets/register", icon: ClipboardList },
      { label: "Asset Registration Requests", description: "View submitted registration requests.", href: "/asset-registrations", icon: FileText, roleOnly: ["SYSTEM_ADMIN", ...HEADS] },
      { label: "Registration Approvals", description: "Review and approve asset registration requests.", href: "/asset-registrations/pending", icon: CheckCircle2, roleOnly: ["SYSTEM_ADMIN", ...HEADS] },
      { label: "Bulk Asset Import", description: "Import asset records in bulk.", href: "/assets/register/import", icon: FileSpreadsheet, roleOnly: ADMIN },
    ],
  },
  {
    section: "MAINTENANCE",
    title: "Maintenance",
    items: [
      { label: "Maintenance Requests", description: "Report and follow up asset maintenance.", href: "/maintenance/my-requests", icon: Wrench },
      { label: "Maintenance Approvals", description: "Review submitted maintenance requests.", href: "/maintenance/approvals", icon: ShieldCheck },
      { label: "Maintenance Completion", description: "Record maintenance completion information.", href: "/maintenance/completion", icon: CheckCircle2 },
      { label: "Completion Reviews", description: "Review completed maintenance work.", href: "/maintenance/completion-reviews", icon: CheckCircle2 },
      { label: "Return to Service", description: "Review assets awaiting return to service.", href: "/maintenance/return-to-service", icon: RefreshCw },
      { label: "Maintenance Reports", description: "View reported maintenance issues.", href: "/maintenance/report", icon: FileText },
    ],
  },
  {
    section: "DISPOSAL",
    title: "Asset Disposal",
    items: [
      { label: "Asset Disposal Reviews", description: "Review asset disposal requests.", href: "/disposal/reviews", icon: Trash2 },
      { label: "Final Disposal Approval", description: "Provide final disposal approval.", href: "/disposal/final-approval", icon: ShieldCheck, roleOnly: ["MANAGING_DIRECTOR"] },
    ],
  },
  {
    section: "REPORTS",
    title: "Reports",
    items: [
      { label: "My Assets", description: "View assets assigned to you.", href: "/my-assets", icon: Boxes },
      { label: "Maintenance Reports", description: "View maintenance reports.", href: "/maintenance/report", icon: FileText },
    ],
  },
  {
    section: "STOCKTAKING GOVERNANCE",
    title: "Stocktaking Governance",
    items: [
      { label: "Admin Stocktaking", description: "Manage company stocktaking exercises.", href: "/admin/stocktaking", icon: ClipboardList, roleOnly: ADMIN },
      { label: "Stocktaking Reconciliation", description: "Review and reconcile stocktaking discrepancies.", href: "/admin/stocktaking/reconciliation", icon: Database, roleOnly: ADMIN },
      { label: "Stocktaking Review Inbox", description: "Review and confirm stocktaking submissions.", href: "/head-custodian/stocktaking", icon: ShieldCheck, roleOnly: HEADS },
    ],
  },
  {
    section: "FINANCE",
    title: "Finance Management",
    items: [
      { label: "Finance Dashboard", description: "View the financial overview of company assets.", href: "/finance", icon: Wallet, roleOnly: FINANCE },
      { label: "Financial Asset Register", description: "View asset financial information and values.", href: "/finance/assets", icon: Package, roleOnly: FINANCE },
      { label: "Asset Categories", description: "View financial asset categories.", href: "/finance/categories", icon: FolderOpen, roleOnly: FINANCE },
      { label: "Depreciation Management", description: "Manage asset depreciation calculations.", href: "/finance/depreciation", icon: Calculator, roleOnly: FINANCE },
      { label: "Bulk Depreciation", description: "Process depreciation for multiple assets.", href: "/finance/depreciation/bulk", icon: FileSpreadsheet, roleOnly: FINANCE },
      { label: "Depreciation History", description: "Review previous depreciation records.", href: "/finance/depreciation/history", icon: History, roleOnly: FINANCE },
      { label: "Financial Reports", description: "Access asset financial reports.", href: "/finance/reports", icon: BarChart3, roleOnly: FINANCE },
      { label: "Financial Audit History", description: "Review financial changes and audit records.", href: "/finance/audit-history", icon: ClipboardList, roleOnly: FINANCE },
    ],
  },
  {
    section: "MANAGING DIRECTOR",
    title: "Managing Director",
    items: [
      { label: "Managing Director Dashboard", description: "Access the management overview.", href: "/managing-director", icon: LayoutDashboard, roleOnly: ["MANAGING_DIRECTOR"] },
      { label: "Management Reports", description: "Review management reports.", href: "/managing-director/reports", icon: FileSpreadsheet, roleOnly: ["MANAGING_DIRECTOR"] },
      { label: "Final Disposal Approval", description: "Review final asset disposal approvals.", href: "/disposal/final-approval", icon: ShieldCheck, roleOnly: ["MANAGING_DIRECTOR"] },
    ],
  },
  {
    section: "USER MANAGEMENT",
    title: "User Management",
    items: [
      { label: "Manage System Users", description: "Manage KLICL CAMS user accounts.", href: "/admin/users", icon: Users, roleOnly: ADMIN },
    ],
  },
];

const navItems = [
  { title: "OVERVIEW", icon: LayoutDashboard },

  // Inspector Workspace is displayed only to SUBORDINATE users.
  {
    title: "INSPECTOR WORKSPACE",
    icon: ClipboardList,
    roleOnly: ["SUBORDINATE"],
    href: "/inspector",
  },

  { title: "ASSET MANAGEMENT", icon: Package },
  { title: "MAINTENANCE", icon: Wrench },
  { title: "DISPOSAL", icon: Trash2 },
  { title: "REPORTS", icon: BarChart3 },
  { title: "STOCKTAKING GOVERNANCE", icon: ClipboardList, roleOnly: [...HEADS, "SYSTEM_ADMIN"] },
  { title: "FINANCE", icon: Wallet, roleOnly: FINANCE },
  { title: "MANAGING DIRECTOR", icon: Building2, roleOnly: ["MANAGING_DIRECTOR"] },
  { title: "USER MANAGEMENT", icon: UserCog, roleOnly: ADMIN },
];

const fmt = (n: number) => new Intl.NumberFormat("en-US").format(n || 0);

const dateFmt = (v: string) =>
  new Date(v).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

function roleName(role: string) {
  return role.replaceAll("_", " ");
}

function statusClass(status: string) {
  const styles: Record<string, string> = {
    AVAILABLE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    ASSIGNED: "bg-blue-50 text-blue-700 ring-blue-200",
    UNDER_MAINTENANCE: "bg-amber-50 text-amber-700 ring-amber-200",
    DISPOSED: "bg-slate-100 text-slate-600 ring-slate-200",
    LOST: "bg-red-50 text-red-700 ring-red-200",
  };

  return styles[status] || "bg-gray-100 text-gray-600 ring-gray-200";
}

function DashboardContent() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedSection, setSelectedSection] = useState("OVERVIEW");
  const [currentYear, setCurrentYear] = useState(2026);
  const [search, setSearch] = useState("");

  const [inspectorData, setInspectorData] = useState<InspectorData | null>(null);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [markingReadId, setMarkingReadId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/dashboard", {
        method: "GET",
        cache: "no-store",
      });

      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }

      if (response.status === 403) {
        setError("You do not have permission to access this dashboard.");
        setData(null);
        return;
      }

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to load dashboard.");
      }

      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadInspectorNotifications = useCallback(async () => {
    try {
      setNotificationLoading(true);
      setNotificationError("");

      const response = await fetch("/api/inspector/stocktaking", {
        method: "GET",
        cache: "no-store",
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || "Failed to load stocktaking notifications.");
      }

      setInspectorData(await response.json());
    } catch (err) {
      setNotificationError(
        err instanceof Error ? err.message : "Unable to load stocktaking notifications."
      );
    } finally {
      setNotificationLoading(false);
    }
  }, []);

  const handleOpenAssignment = async (assignmentId: string) => {
    try {
      setMarkingReadId(assignmentId);
      setNotificationError("");

      const response = await fetch(
        `/api/inspector/stocktaking/${assignmentId}/read`,
        { method: "POST" }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to update notification.");
      }

      await loadInspectorNotifications();
      router.push("/inspector");
    } catch (err) {
      setNotificationError(
        err instanceof Error ? err.message : "Unable to open this assignment."
      );
    } finally {
      setMarkingReadId(null);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    setCurrentYear(new Date().getFullYear());
  }, []);

  useEffect(() => {
    if (data?.user.role === "SUBORDINATE") {
      loadInspectorNotifications();
    } else {
      setInspectorData(null);
    }
  }, [data?.user.role, loadInspectorNotifications]);

  const userRole = data?.user.role ?? "";
  const stats = data?.stats;

  const visibleNav = navItems.filter(
    (item) => !item.roleOnly || item.roleOnly.includes(userRole)
  );

  const visibleGroups = useMemo(() => {
    return modules
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => {
          const allowed = "roleOnly" in item ? item.roleOnly : undefined;
          return !allowed || allowed.includes(userRole);
        }),
      }))
      .filter((group) => group.items.length > 0);
  }, [userRole]);

  const filteredGroups = visibleGroups
    .filter((group) => selectedSection === "OVERVIEW" || group.section === selectedSection)
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        `${item.label} ${item.description}`.toLowerCase().includes(search.toLowerCase())
      ),
    }))
    .filter((group) => group.items.length > 0);

  const unreadAssignments =
    inspectorData?.assignments.filter((a) => a.readAt === null) ?? [];

  const unreadCount =
    inspectorData?.summary.unreadNotifications ?? unreadAssignments.length;

  const pendingItems = [
    {
      label: "Registration Approvals",
      value: stats?.pendingRegistrations ?? 0,
      href: "/asset-registrations/pending",
      roles: ["SYSTEM_ADMIN", ...HEADS],
      icon: ClipboardList,
      color: "amber",
    },
    {
      label: "Maintenance Requests",
      value: stats?.pendingMaintenance ?? 0,
      href: "/maintenance/approvals",
      roles: ["SYSTEM_ADMIN", ...HEADS],
      icon: Wrench,
      color: "blue",
    },
    {
      label: "Completion Reviews",
      value: stats?.completionReviews ?? 0,
      href: "/maintenance/completion-reviews",
      roles: ["SYSTEM_ADMIN", ...HEADS],
      icon: CheckCircle2,
      color: "green",
    },
    {
      label: userRole === "MANAGING_DIRECTOR" ? "Final Disposal Approvals" : "Disposal Requests",
      value: stats?.pendingDisposals ?? 0,
      href: userRole === "MANAGING_DIRECTOR" ? "/disposal/final-approval" : "/disposal/reviews",
      roles: ["SYSTEM_ADMIN", "MANAGING_DIRECTOR", ...HEADS],
      icon: Trash2,
      color: "red",
    },
  ].filter((item) => item.roles.includes(userRole));

  const statusData = [
    { label: "Available", value: stats?.availableAssets ?? 0, color: "bg-emerald-500", text: "text-emerald-700" },
    { label: "Assigned", value: stats?.assignedAssets ?? 0, color: "bg-blue-500", text: "text-blue-700" },
    { label: "Maintenance", value: stats?.maintenanceAssets ?? 0, color: "bg-amber-500", text: "text-amber-700" },
    { label: "Disposed", value: stats?.disposedAssets ?? 0, color: "bg-slate-400", text: "text-slate-600" },
    { label: "Lost", value: stats?.lostAssets ?? 0, color: "bg-red-500", text: "text-red-700" },
  ];

const CHART_COLORS = [
  "#8a5a35",
  "#2563eb",
  "#059669",
  "#d97706",
  "#dc2626",
  "#7c3aed",
  "#0891b2",
  "#64748b",
];

const categoryChartData = (data?.categories ?? [])
  .filter((category) => category.totalAssets > 0)
  .map((category) => ({
    name: category.name,
    total: category.totalAssets,
  }));

const statusChartData = statusData
  .filter((item) => item.value > 0)
  .map((item) => ({
    name: item.label,
    total: item.value,
  }));

const registrationChartData = (
  data?.registrationTrend ?? []
).map((item) => ({
  month: new Date(`${item.month}-01T00:00:00`).toLocaleDateString(
    "en-US",
    { month: "short", year: "2-digit" }
  ),
  registrations: item.total,
}));

const custodianChartData = (
  data?.custodianSummary ?? []
).map((item) => ({
  name: roleName(item.role),
  assets: item.totalAssets,
}));


  const kpis = [
    { label: "Total Assets", value: stats?.totalAssets ?? 0, icon: Package, tone: "brown", note: "Registered assets" },
    { label: "Available", value: stats?.availableAssets ?? 0, icon: CheckCircle2, tone: "green", note: "Ready for use" },
    { label: "Assigned", value: stats?.assignedAssets ?? 0, icon: UserRound, tone: "blue", note: "Currently allocated" },
    { label: "Under Maintenance", value: stats?.maintenanceAssets ?? 0, icon: Wrench, tone: "amber", note: "Being serviced" },
  ];

  const toneStyles: Record<string, string> = {
    brown: "bg-[#f4ece5] text-[#805333]",
    green: "bg-emerald-50 text-emerald-700",
    blue: "bg-blue-50 text-blue-700",
    amber: "bg-amber-50 text-amber-700",
  };

  return (
    <div className="min-h-screen bg-[#f7f5f2] text-[#241812]">
      {sidebarOpen && (
        <button
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[270px] flex-col bg-[#241812] text-white shadow-2xl transition-transform duration-300 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="relative flex shrink-0 flex-col items-center border-b border-white/10 px-5 pb-6 pt-6">
          <div className="relative h-[76px] w-full max-w-[190px]">
            <Image
              src="/klicl-logo-transparent.png"
              alt="KLICL Logo"
              fill
              sizes="190px"
              className="object-contain"
              priority
            />
          </div>

          <h1 className="mt-3 text-2xl font-black tracking-[0.2em]">CAMS</h1>

          <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#c5a487]">
            Asset Management System
          </p>

          <button
            onClick={() => setSidebarOpen(false)}
            className="absolute right-4 top-4 rounded-lg p-2 text-white/70 hover:bg-white/10 lg:hidden"
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>

        <div className="px-5 pb-2 pt-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/35">
            Workspace
          </p>
        </div>

        <nav className="sidebar-scroll flex-1 space-y-1 overflow-y-auto px-3 pb-5">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const isInspectorLink = "href" in item;
            const active = !isInspectorLink && selectedSection === item.title;

            // Inspector Workspace navigates to its own page.
            if ("href" in item && item.href) {
              return (
                <Link
                  key={item.title}
                  href={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className="group flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-[#d6c9bf] transition hover:bg-white/[0.07] hover:text-white"
                >
                  <Icon size={18} className="text-[#c18a5b]" />

                  <span className="flex-1 text-[11px] font-bold tracking-wide">
                    {item.title}
                  </span>

                  <ArrowUpRight
                    size={15}
                    className="text-white/40 transition group-hover:text-white"
                  />
                </Link>
              );
            }

            // Other sidebar sections retain their existing behavior.
            return (
              <button
                key={item.title}
                type="button"
                onClick={() => {
                  setSelectedSection(item.title);
                  setSearch("");
                  setSidebarOpen(false);
                }}
                aria-pressed={active}
                className={`group flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left transition ${
                  active
                    ? "bg-[#8a5a35] text-white shadow-lg shadow-black/10"
                    : "text-[#d6c9bf] hover:bg-white/[0.07] hover:text-white"
                }`}
              >
                <Icon
                  size={18}
                  className={active ? "text-white" : "text-[#c18a5b]"}
                />

                <span className="flex-1 text-[11px] font-bold tracking-wide">
                  {item.title}
                </span>

                {active && <ChevronRight size={15} />}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-white/10 p-4">
          <div className="flex items-center gap-3 rounded-xl bg-white/[0.06] p-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#8a5a35] text-white">
              <UserRound size={19} />
            </div>

            <div className="min-w-0">
              <p className="truncate text-xs font-bold">
                {data?.user.fullName || (loading ? "Loading..." : "User")}
              </p>

              <p className="mt-1 truncate text-[9px] font-semibold uppercase tracking-wide text-[#c5a487]">
                {roleName(userRole)}
              </p>
            </div>
          </div>

          <p className="mt-4 text-center text-[9px] tracking-wide text-white/30">
            KLICL CAMS © {currentYear}
          </p>
        </div>
      </aside>

      <div className="min-h-screen lg:pl-[270px]">
        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-[#e9e2da] bg-white/95 px-4 backdrop-blur-xl md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-[#eee7df] p-2 text-[#6b4a32] hover:bg-[#f7f2ed] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu size={21} />
            </button>

            <div className="min-w-0">
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#a17a5a]">
                KLICL / Workspace
              </p>

              <h2 className="truncate text-base font-extrabold text-[#241812] md:text-lg">
                {selectedSection === "OVERVIEW" ? "Dashboard Overview" : roleName(selectedSection)}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 md:gap-3">
            {userRole === "SUBORDINATE" && (
              <a
                href="#stocktaking-notifications"
                title="Stocktaking notifications"
                aria-label={`${unreadCount} unread stocktaking notifications`}
                className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[#eee7df] text-[#6b4a32] hover:bg-[#f7f2ed]"
              >
                <Bell size={18} />

                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-bold text-white">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </a>
            )}

            <button
              onClick={() => {
                loadDashboard();
                if (userRole === "SUBORDINATE") loadInspectorNotifications();
              }}
              disabled={loading || notificationLoading}
              className="flex h-10 items-center gap-2 rounded-xl border border-[#eee7df] px-3 text-xs font-bold text-[#6b4a32] transition hover:bg-[#f7f2ed] disabled:opacity-50"
            >
              <RefreshCw
                size={15}
                className={loading || notificationLoading ? "animate-spin" : ""}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <div className="hidden border-l border-[#eee7df] pl-4 sm:block">
              <p className="max-w-[180px] truncate text-xs font-bold">
                {data?.user.fullName || "Loading..."}
              </p>

              <p className="mt-1 text-[9px] font-semibold uppercase tracking-wide text-[#9b704d]">
                {roleName(userRole)}
              </p>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1600px] space-y-7 p-4 md:p-7 xl:p-9">
          <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#241812] via-[#3b281d] to-[#805333] p-6 text-white shadow-xl shadow-[#4b3020]/10 md:p-9">
            <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full border-[35px] border-white/[0.04]" />
            <div className="pointer-events-none absolute -bottom-32 right-32 h-64 w-64 rounded-full border-[25px] border-white/[0.04]" />

            <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div>
                <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.18em] text-[#e4c5a7]">
                  <Activity size={12} /> KLICL Asset Management
                </div>

                <h1 className="max-w-2xl text-2xl font-black leading-tight md:text-4xl">
                  {data?.user.fullName
                    ? `Welcome back, ${data.user.fullName}`
                    : "Welcome to KLICL CAMS"}
                </h1>

                <p className="mt-3 max-w-xl text-xs leading-6 text-white/65 md:text-sm">
                  Your central workspace for asset accountability, maintenance,
                  governance and operational visibility.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-[10px] font-bold uppercase tracking-wide text-white/85">
                  {roleName(userRole)}
                </span>

                <span className="rounded-xl bg-white px-4 py-3 text-[10px] font-bold text-[#563820]">
                  {data?.scope === "COMPANY" ? "Company-wide access" : "Assigned scope"}
                </span>
              </div>
            </div>
          </section>

          {error && (
            <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <AlertTriangle size={19} className="mt-0.5 shrink-0" />
              <div>
                <p className="font-bold">Dashboard Error</p>
                <p className="mt-1">{error}</p>
              </div>
            </div>
          )}

          {userRole === "SUBORDINATE" && (
            <section id="stocktaking-notifications" className="space-y-4">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#a17a5a]">
                    Inspector Workspace
                  </p>

                  <h2 className="mt-1 text-lg font-extrabold">
                    Stocktaking Notifications
                  </h2>

                  <p className="mt-1 text-xs text-gray-500">
                    New assignments and instructions from the System Administrator.
                  </p>
                </div>

                <span className={`w-fit rounded-full px-3 py-1.5 text-[10px] font-bold ${
                  unreadCount > 0
                    ? "bg-red-50 text-red-700"
                    : "bg-emerald-50 text-emerald-700"
                }`}>
                  {unreadCount} unread
                </span>
              </div>

              {notificationError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {notificationError}
                </div>
              )}

              {notificationLoading && !inspectorData && (
                <div className="rounded-2xl border border-[#eee7df] bg-white p-8 text-center text-sm text-gray-400">
                  Loading stocktaking notifications...
                </div>
              )}

              {inspectorData && unreadAssignments.length > 0 && (
                <div className="grid gap-4 xl:grid-cols-2">
                  {unreadAssignments.map((assignment) => (
                    <div
                      key={assignment.id}
                      className="rounded-2xl border border-[#ead9c9] bg-white p-5 shadow-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full bg-amber-50 px-3 py-1 text-[9px] font-extrabold uppercase tracking-wide text-amber-800">
                          New assignment
                        </span>

                        <span className="text-[10px] text-gray-400">
                          {dateFmt(assignment.assignedAt)}
                        </span>
                      </div>

                      <h3 className="mt-4 text-base font-extrabold">
                        {assignment.exercise.title}
                      </h3>

                      <p className="mt-1 text-xs text-[#9b704d]">
                        Exercise: {assignment.exercise.exerciseNo}
                      </p>

                      {assignment.scope.location && (
                        <p className="mt-3 text-xs text-gray-600">
                          Location: {assignment.scope.location.name}
                        </p>
                      )}

                      {assignment.scope.category && (
                        <p className="mt-1 text-xs text-gray-600">
                          Category: {assignment.scope.category.name}
                        </p>
                      )}

                      {assignment.scope.department && (
                        <p className="mt-1 text-xs text-gray-600">
                          Department: {assignment.scope.department.name}
                        </p>
                      )}

                      {assignment.notes && (
                        <p className="mt-3 rounded-lg bg-[#faf7f3] p-3 text-xs leading-5 text-gray-600">
                          {assignment.notes}
                        </p>
                      )}

                      <button
                        type="button"
                        onClick={() => handleOpenAssignment(assignment.id)}
                        disabled={markingReadId !== null}
                        className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#241812] px-4 py-3 text-xs font-bold text-white transition hover:bg-[#805333] disabled:opacity-50"
                      >
                        {markingReadId === assignment.id ? "Opening..." : "View Assignment"}
                        <ArrowUpRight size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {inspectorData && unreadAssignments.length === 0 && (
                <div className="flex items-center gap-4 rounded-2xl border border-emerald-100 bg-white p-5">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <CheckCircle2 size={22} />
                  </div>

                  <div>
                    <p className="text-sm font-bold">You are all caught up</p>
                    <p className="mt-1 text-xs text-gray-500">
                      There are no new stocktaking notifications.
                    </p>
                  </div>
                </div>
              )}

              {!inspectorData && !notificationLoading && !notificationError && (
                <div className="rounded-2xl border border-[#eee7df] bg-white p-6 text-center text-xs text-gray-400">
                  No notification data available.
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#eee7df] bg-white px-4 py-3">
                <span className="text-xs text-gray-500">
                  Active assignments:{" "}
                  <strong className="text-[#241812]">
                    {inspectorData?.summary.totalAssignments ?? 0}
                  </strong>
                </span>

                <div className="flex gap-4">
                  <button
                    onClick={loadInspectorNotifications}
                    disabled={notificationLoading}
                    className="text-xs font-bold text-[#805333] hover:underline disabled:opacity-50"
                  >
                    Refresh notifications
                  </button>

                  <Link
                    href="/inspector"
                    className="text-xs font-bold text-[#805333] hover:underline"
                  >
                    Inspector Workspace →
                  </Link>
                </div>
              </div>
            </section>
          )}

          <section>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#a17a5a]">
                  Performance snapshot
                </p>
                <h2 className="mt-1 text-lg font-extrabold">Asset Overview</h2>
              </div>

              <span className="text-[10px] font-semibold text-gray-400">
                {loading ? "Updating data..." : "Live dashboard data"}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
              {kpis.map((item) => {
                const Icon = item.icon;

                return (
                  <div
                    key={item.label}
                    className="group rounded-2xl border border-[#eee7df] bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
                  >
                    <div className="flex items-start justify-between">
                      <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${toneStyles[item.tone]}`}>
                        <Icon size={21} />
                      </div>

                      <TrendingUp size={16} className="text-gray-300 transition group-hover:text-[#a17a5a]" />
                    </div>

                    <p className="mt-5 text-[10px] font-bold uppercase tracking-[0.12em] text-gray-400">
                      {item.label}
                    </p>

                    <p className="mt-1 text-3xl font-black tracking-tight text-[#241812] tabular-nums">
                      {loading ? "—" : fmt(item.value)}
                    </p>

                    <p className="mt-2 text-[10px] text-gray-400">{item.note}</p>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="grid gap-5 xl:grid-cols-5">

<div className="rounded-2xl border border-[#eee7df] bg-gradient-to-br from-white via-white to-[#faf6f1] p-5 shadow-sm transition-all duration-300 hover:shadow-lg xl:col-span-3">
  <div className="mb-6 flex items-center justify-between">
    <div>
      <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#a17a5a]">
        Asset composition
      </p>
      <h3 className="mt-1 text-lg font-extrabold text-[#241812]">
        Asset Status Overview
      </h3>
      <p className="mt-1 text-[10px] text-gray-400">
        Company asset status distribution
      </p>
    </div>

    <div className="rounded-xl bg-[#f7f2ed] p-3 text-[#805333] shadow-inner">
      <BarChart3 size={20} />
    </div>
  </div>

  {loading ? (
    <div className="py-14 text-center text-xs text-gray-400">
      Loading asset statistics...
    </div>
  ) : (
    <div className="grid items-center gap-6 md:grid-cols-2">
      {/* FLOATING 3D DONUT */}
      <div className="relative h-[285px] w-full">
        <div className="pointer-events-none absolute bottom-5 left-1/2 h-7 w-40 -translate-x-1/2 rounded-full bg-[#241812]/25 blur-xl" />

        <div className="relative z-10 h-full w-full drop-shadow-[0_15px_12px_rgba(36,24,18,0.20)]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              {/* LOWER LAYER - DONUT DEPTH */}
              <Pie
                data={statusData}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="51%"
                innerRadius={73}
                outerRadius={105}
                paddingAngle={3}
                stroke="none"
                isAnimationActive={false}
              >
                {statusData.map((item, index) => (
                  <Cell
                    key={`depth-${item.label}`}
                    fill={["#087f5b", "#1d4ed8", "#b45309", "#64748b", "#b91c1c"][index]}
                  />
                ))}
              </Pie>

              {/* TOP LAYER - MAIN DONUT */}
              <Pie
                data={statusData}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="44%"
                innerRadius={73}
                outerRadius={105}
                paddingAngle={3}
                stroke="#ffffff"
                strokeWidth={2}
                cornerRadius={5}
                isAnimationActive={true}
                animationDuration={1400}
              >
                {statusData.map((item, index) => (
                  <Cell
                    key={item.label}
                    fill={["#10b981", "#3b82f6", "#f59e0b", "#94a3b8", "#ef4444"][index]}
                  />
                ))}
              </Pie>

              <Tooltip
                formatter={(value) => [fmt(Number(value)), "Assets"]}
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid #eee7df",
                  boxShadow: "0 8px 25px rgba(0,0,0,0.10)",
                  fontSize: "12px",
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* CENTER TOTAL */}
        <div className="pointer-events-none absolute left-1/2 top-[44%] z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center">
          <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-gray-400">
            Total Assets
          </span>
          <span className="mt-1 text-3xl font-black tracking-tight text-[#241812]">
            {fmt(stats?.totalAssets ?? 0)}
          </span>
          <span className="mt-1 text-[9px] font-medium text-[#a17a5a]">
            Registered
          </span>
        </div>
      </div>

      {/* STATUS BREAKDOWN */}
      <div className="space-y-3">
        {statusData.map((item, index) => {
          const colors = [
            {
              dot: "bg-emerald-500",
              bg: "bg-emerald-50",
              text: "text-emerald-700",
              shadow: "hover:shadow-emerald-100",
            },
            {
              dot: "bg-blue-500",
              bg: "bg-blue-50",
              text: "text-blue-700",
              shadow: "hover:shadow-blue-100",
            },
            {
              dot: "bg-amber-500",
              bg: "bg-amber-50",
              text: "text-amber-700",
              shadow: "hover:shadow-amber-100",
            },
            {
              dot: "bg-slate-400",
              bg: "bg-slate-50",
              text: "text-slate-600",
              shadow: "hover:shadow-slate-100",
            },
            {
              dot: "bg-red-500",
              bg: "bg-red-50",
              text: "text-red-700",
              shadow: "hover:shadow-red-100",
            },
          ][index];

          return (
            <div
              key={item.label}
              className={`group flex items-center justify-between rounded-xl border border-[#f0ebe5] bg-white/80 p-3 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-md ${colors.shadow}`}
            >
              <div className="flex items-center gap-3">
                <span className={`h-3 w-3 rounded-full ${colors.dot} shadow-sm`} />
                <span className="text-xs font-semibold text-gray-600 transition group-hover:text-[#241812]">
                  {item.label}
                </span>
              </div>

              <span className={`rounded-lg px-3 py-1.5 text-sm font-black tabular-nums ${colors.bg} ${colors.text}`}>
                {fmt(item.value)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  )}

  <div className="mt-5 border-t border-[#f0ebe5] pt-4 text-[10px] text-gray-400">
    Asset records grouped by their current official status.
  </div>
</div>

<div className="rounded-2xl border border-[#eee7df] bg-white p-5 shadow-sm xl:col-span-2">
              <div className="mb-6 flex items-center justify-between">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#a17a5a]">
                    Operational health
                  </p>

                  <h3 className="mt-1 font-extrabold">System Status</h3>

                  <p className="mt-1 text-[10px] text-gray-400">
                    Current system overview
                  </p>
                </div>

                <div className="rounded-xl bg-emerald-50 p-3 text-emerald-700">
                  <Activity size={20} />
                </div>
              </div>

              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                      <CheckCircle2 size={17} />
                    </span>

                    <span className="text-xs font-semibold text-gray-600">
                      Dashboard API
                    </span>
                  </div>

                  <span className={`text-[9px] font-extrabold ${
                    loading
                      ? "text-amber-600"
                      : error
                        ? "text-red-600"
                        : "text-emerald-700"
                  }`}>
                    {loading ? "CHECKING" : error ? "ERROR" : "CONNECTED"}
                  </span>
                </div>

                {[
                  {
                    label: "Pending Actions",
                    value:
                      (stats?.pendingRegistrations ?? 0) +
                      (stats?.pendingMaintenance ?? 0) +
                      (stats?.completionReviews ?? 0) +
                      (stats?.pendingDisposals ?? 0),
                    icon: Clock3,
                  },
                  {
                    label: "Disposed Assets",
                    value: stats?.disposedAssets ?? 0,
                    icon: Trash2,
                  },
                  {
                    label: "Lost Assets",
                    value: stats?.lostAssets ?? 0,
                    icon: AlertTriangle,
                  },
                ].map((item) => {
                  const Icon = item.icon;

                  return (
                    <div key={item.label} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#f7f2ed] text-[#805333]">
                          <Icon size={17} />
                        </span>

                        <span className="text-xs font-semibold text-gray-600">
                          {item.label}
                        </span>
                      </div>

                      <span className="text-sm font-extrabold tabular-nums">
                        {fmt(item.value)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>


{/* DASHBOARD ANALYTICS */}
<section className="space-y-5">
  <div>
    <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#a17a5a]">
      Data intelligence
    </p>
    <h2 className="mt-1 text-lg font-extrabold">
      Asset Analytics
    </h2>
    <p className="mt-1 text-xs text-gray-500">
      Visual analysis of registered company assets.
    </p>
  </div>

  {/* Category and Status Donut Charts */}
  <div className="grid gap-5 xl:grid-cols-2">
    <div className="group rounded-2xl border border-[#eee7df] bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl">
      <h3 className="font-extrabold">Assets by Category</h3>
      <p className="mt-1 text-[10px] text-gray-400">
        Distribution across authorized asset categories
      </p>

      {loading ? (
        <p className="py-16 text-center text-xs text-gray-400">
          Loading chart...
        </p>
      ) : categoryChartData.length > 0 ? (
        <div className="relative h-[320px] w-full">
          {/* Soft shadow beneath the floating donut */}
          <div className="pointer-events-none absolute bottom-10 left-1/2 h-7 w-44 -translate-x-1/2 rounded-full bg-[#241812]/20 blur-xl" />

          <div className="relative z-10 h-full w-full drop-shadow-[0_15px_12px_rgba(36,24,18,0.18)]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                {/* Lower layer creates the 3D depth */}
                <Pie
                  data={categoryChartData}
                  dataKey="total"
                  nameKey="name"
                  cx="50%"
                  cy="43%"
                  innerRadius={66}
                  outerRadius={102}
                  paddingAngle={3}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {categoryChartData.map((entry, index) => (
                    <Cell
                      key={`category-depth-${entry.name}`}
                      fill={["#694329", "#1d4ed8", "#047857", "#b45309", "#b91c1c", "#6d28d9", "#0e7490", "#475569"][index % 8]}
                    />
                  ))}
                </Pie>

                {/* Main floating donut */}
                <Pie
                  data={categoryChartData}
                  dataKey="total"
                  nameKey="name"
                  cx="50%"
                  cy="37%"
                  innerRadius={66}
                  outerRadius={102}
                  paddingAngle={3}
                  stroke="#ffffff"
                  strokeWidth={2}
                  cornerRadius={5}
                  isAnimationActive={true}
                  animationDuration={1400}
                >
                  {categoryChartData.map((entry, index) => (
                    <Cell
                      key={entry.name}
                      fill={CHART_COLORS[index % CHART_COLORS.length]}
                    />
                  ))}
                </Pie>

                <Tooltip
                  formatter={(value) => [fmt(Number(value)), "Assets"]}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid #eee7df",
                    boxShadow: "0 8px 25px rgba(0,0,0,0.10)",
                    fontSize: "12px",
                  }}
                />
                <Legend verticalAlign="bottom" />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <p className="py-16 text-center text-xs text-gray-400">
          No category data available.
        </p>
      )}
    </div>

    <div className="group rounded-2xl border border-[#eee7df] bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl">
      <h3 className="font-extrabold">Assets by Status</h3>
      <p className="mt-1 text-[10px] text-gray-400">
        Current asset status distribution
      </p>

      {loading ? (
        <p className="py-16 text-center text-xs text-gray-400">
          Loading chart...
        </p>
      ) : statusChartData.length > 0 ? (
        <div className="relative h-[320px] w-full">
          {/* Soft shadow beneath the floating donut */}
          <div className="pointer-events-none absolute bottom-10 left-1/2 h-7 w-44 -translate-x-1/2 rounded-full bg-[#241812]/20 blur-xl" />

          <div className="relative z-10 h-full w-full drop-shadow-[0_15px_12px_rgba(36,24,18,0.18)]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                {/* Lower layer creates the 3D depth */}
                <Pie
                  data={statusChartData}
                  dataKey="total"
                  nameKey="name"
                  cx="50%"
                  cy="43%"
                  innerRadius={66}
                  outerRadius={102}
                  paddingAngle={3}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {statusChartData.map((entry, index) => (
                    <Cell
                      key={`status-depth-${entry.name}`}
                      fill={["#087f5b", "#1d4ed8", "#b45309", "#64748b", "#b91c1c"][index % 5]}
                    />
                  ))}
                </Pie>

                {/* Main floating donut */}
<Pie
  data={statusChartData}
  dataKey="total"
  nameKey="name"
  cx="50%"
  cy="37%"
  innerRadius={66}
  outerRadius={102}
  paddingAngle={3}
  stroke="#ffffff"
  strokeWidth={2}
  cornerRadius={5}
  isAnimationActive={true}
  animationDuration={1400}
>
  {statusChartData.map((entry, index) => (
    <Cell
      key={entry.name}
      fill={["#10b981", "#3b82f6", "#f59e0b", "#94a3b8", "#ef4444"][index % 5]}
    />
  ))}
</Pie>

                <Tooltip
                  formatter={(value) => [fmt(Number(value)), "Assets"]}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid #eee7df",
                    boxShadow: "0 8px 25px rgba(0,0,0,0.10)",
                    fontSize: "12px",
                  }}
                />
                <Legend verticalAlign="bottom" />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <p className="py-16 text-center text-xs text-gray-400">
          No status data available.
        </p>
      )}
    </div>
  </div>

  {/* Registration Trend */}
  <div className="rounded-2xl border border-[#eee7df] bg-white p-5 shadow-sm">
    <div className="mb-5">
      <h3 className="font-extrabold">Asset Registration Trend</h3>
      <p className="mt-1 text-[10px] text-gray-400">
        Monthly asset registrations over the last 12 months
      </p>
    </div>

    {loading ? (
      <p className="py-16 text-center text-xs text-gray-400">
        Loading registration trend...
      </p>
    ) : (
      <div className="h-[320px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={registrationChartData}
            margin={{ top: 10, right: 20, left: 0, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#eee7df" />
            <XAxis dataKey="month" tick={{ fontSize: 10 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
            <Tooltip />
            <Legend />
            <Line
              type="monotone"
              dataKey="registrations"
              name="Registered Assets"
              stroke="#8a5a35"
              strokeWidth={3}
              dot={{ r: 4 }}
              activeDot={{ r: 7 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    )}
  </div>

  {/* Head Custodian Chart - Admin Only */}
  {userRole === "SYSTEM_ADMIN" && (
    <div className="rounded-2xl border border-[#eee7df] bg-white p-5 shadow-sm">
      <div className="mb-5">
        <h3 className="font-extrabold">Assets by Head Custodian</h3>
        <p className="mt-1 text-[10px] text-gray-400">
          Asset distribution across Head Custodian responsibilities
        </p>
      </div>

      {loading ? (
        <p className="py-12 text-center text-xs text-gray-400">
          Loading custodian analytics...
        </p>
      ) : custodianChartData.length > 0 ? (
        <div className="h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={custodianChartData}
              margin={{ top: 10, right: 20, left: 0, bottom: 10 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#eee7df" />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 10 }}
                interval={0}
              />
              <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
              <Tooltip />
              <Bar
                dataKey="assets"
                name="Total Assets"
                fill="#8a5a35"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="py-12 text-center text-xs text-gray-400">
          No custodian data available.
        </p>
      )}
    </div>
  )}
</section>

          {pendingItems.length > 0 && (
            <section>
              <div className="mb-4">
                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#a17a5a]">
                  Workflow management
                </p>

                <h2 className="mt-1 text-lg font-extrabold">Pending Actions</h2>

                <p className="mt-1 text-xs text-gray-500">
                  Items waiting for your review or action.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
                {pendingItems.map((item) => {
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.label}
                      href={item.href}
                      className="group flex items-center justify-between rounded-2xl border border-[#eee7df] bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-[#c7a88d] hover:shadow-md"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f7f2ed] text-[#805333]">
                          <Icon size={19} />
                        </span>

                        <div>
                          <p className="text-[10px] font-semibold text-gray-500">
                            {item.label}
                          </p>

                          <p className="mt-1 text-2xl font-black tabular-nums">
                            {fmt(item.value)}
                          </p>
                        </div>
                      </div>

                      <ChevronRight size={18} className="text-gray-300 transition group-hover:text-[#805333]" />
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          <section>
            <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#a17a5a]">
                  Tools and services
                </p>

                <h2 className="mt-1 text-lg font-extrabold">
                  {selectedSection === "OVERVIEW" ? "System Modules" : roleName(selectedSection)}
                </h2>

                <p className="mt-1 text-xs text-gray-500">
                  Modules available according to your assigned system permissions.
                </p>
              </div>

              <div className="relative w-full sm:max-w-[250px]">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />

                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search modules..."
                  className="h-10 w-full rounded-xl border border-[#e9e2da] bg-white pl-9 pr-3 text-xs outline-none transition focus:border-[#9b704d] focus:ring-2 focus:ring-[#9b704d]/10"
                />
              </div>
            </div>

            {filteredGroups.length > 0 ? (
              <div className="space-y-7">
                {filteredGroups.map((group) => (
                  <div key={group.section}>
                    <div className="mb-3 flex items-center justify-between border-b border-[#e9e2da] pb-3">
                      <h3 className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#805333]">
                        {group.title}
                      </h3>

                      <span className="rounded-full bg-white px-3 py-1 text-[9px] font-bold text-gray-400">
                        {group.items.length} modules
                      </span>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {group.items.map((item) => {
                        const Icon = item.icon;

                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            className="group rounded-2xl border border-[#eee7df] bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:border-[#c5a487] hover:shadow-lg"
                          >
                            <div className="mb-5 flex items-center justify-between">
                              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#f7f2ed] text-[#805333] transition group-hover:bg-[#805333] group-hover:text-white">
                                <Icon size={22} />
                              </div>

                              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#faf8f5] text-gray-400 transition group-hover:bg-[#f1e6dc] group-hover:text-[#805333]">
                                <ArrowUpRight size={16} />
                              </span>
                            </div>

                            <h4 className="text-sm font-extrabold text-[#241812]">
                              {item.label}
                            </h4>

                            <p className="mt-2 text-[11px] leading-5 text-gray-500">
                              {item.description}
                            </p>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[#d9c9bb] bg-white p-12 text-center">
                <FolderOpen size={30} className="mx-auto text-[#a17a5a]" />

                <p className="mt-3 text-sm font-bold">No modules found</p>

                <p className="mt-1 text-xs text-gray-400">
                  Try another search or select a different section.
                </p>
              </div>
            )}
          </section>

          <section className="grid gap-5 xl:grid-cols-2">
            <div className="rounded-2xl border border-[#eee7df] bg-white p-5 shadow-sm">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#a17a5a]">
                    Asset portfolio
                  </p>

                  <h3 className="mt-1 font-extrabold">Asset Distribution</h3>

                  <p className="mt-1 text-[10px] text-gray-400">
                    Assets grouped by category
                  </p>
                </div>

                <div className="rounded-xl bg-[#f7f2ed] p-3 text-[#805333]">
                  <BarChart3 size={20} />
                </div>
              </div>

              {loading ? (
                <p className="py-8 text-center text-xs text-gray-400">
                  Loading distribution...
                </p>
              ) : data?.categories.length ? (
                <div className="space-y-5">
                  {data.categories.map((category) => {
                    const percent = stats?.totalAssets
                      ? (category.totalAssets / stats.totalAssets) * 100
                      : 0;

                    return (
                      <div key={category.id}>
                        <div className="mb-2 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold">
                              {category.name}
                            </p>

                            <p className="mt-1 text-[9px] uppercase tracking-wide text-gray-400">
                              {category.code}
                            </p>
                          </div>

                          <span className="text-xs font-extrabold tabular-nums">
                            {fmt(category.totalAssets)}
                          </span>
                        </div>

                        <div className="h-2 overflow-hidden rounded-full bg-[#f2eee9]">
                          <div
                            className="h-full rounded-full bg-[#8a5a35] transition-all duration-700"
                            style={{ width: `${Math.min(percent, 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="py-8 text-center text-xs text-gray-400">
                  No active asset categories found.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-[#eee7df] bg-white p-5 shadow-sm">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#a17a5a]">
                    Latest records
                  </p>

                  <h3 className="mt-1 font-extrabold">Recent Asset Registrations</h3>

                  <p className="mt-1 text-[10px] text-gray-400">
                    Recently added assets
                  </p>
                </div>

                <Link
                  href="/my-managed-assets"
                  className="text-[10px] font-bold text-[#805333] hover:underline"
                >
                  View all →
                </Link>
              </div>

              <div className="space-y-3">
                {loading ? (
                  <p className="py-8 text-center text-xs text-gray-400">
                    Loading recent assets...
                  </p>
                ) : data?.recentAssets.length ? (
                  data.recentAssets.slice(0, 5).map((asset) => (
                    <div
                      key={asset.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#f0ebe5] p-3 transition hover:bg-[#faf8f5]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f7f2ed] text-[#805333]">
                          <Package size={17} />
                        </div>

                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold">
                            {asset.name}
                          </p>

                          <p className="mt-1 truncate text-[9px] text-gray-400">
                            {asset.assetCode} · {asset.category.name}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <span className={`inline-flex rounded-full px-2 py-1 text-[8px] font-bold ring-1 ${statusClass(asset.status)}`}>
                          {asset.status.replaceAll("_", " ")}
                        </span>

                        <p className="mt-1 text-[9px] text-gray-400">
                          {dateFmt(asset.createdAt)}
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="py-8 text-center text-xs text-gray-400">
                    No registered assets found.
                  </p>
                )}
              </div>
            </div>
          </section>

          {data?.scope === "COMPANY" && (
            <section className="rounded-2xl border border-[#eee7df] bg-white shadow-sm">
              <div className="flex flex-col justify-between gap-2 border-b border-[#f0ebe5] p-5 sm:flex-row sm:items-center">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#a17a5a]">
                    Audit trail
                  </p>

                  <h3 className="mt-1 font-extrabold">Recent System Activities</h3>

                  <p className="mt-1 text-[10px] text-gray-400">
                    Latest recorded system events
                  </p>
                </div>

                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f7f2ed] text-[#805333]">
                  <History size={18} />
                </div>
              </div>

              <div className="divide-y divide-[#f0ebe5]">
                {data.recentActivities.length ? (
                  data.recentActivities.map((activity) => (
                    <div
                      key={activity.id}
                      className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f7f2ed] text-[#805333]">
                          <Activity size={15} />
                        </div>

                        <div>
                          <p className="text-xs font-bold">
                            {activity.description || activity.action}
                          </p>

                          <p className="mt-1 text-[10px] text-gray-400">
                            {activity.performedByUser?.fullName || "System / Unknown User"} · {activity.entity}
                          </p>
                        </div>
                      </div>

                      <span className="pl-11 text-[10px] text-gray-400 sm:pl-0">
                        {dateFmt(activity.createdAt)}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="p-6 text-center text-xs text-gray-400">
                    No recent activities found.
                  </p>
                )}
              </div>
            </section>
          )}

          <footer className="border-t border-[#e9e2da] py-6 text-center">
            <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-gray-400">
              KILIMANJARO INTERNATIONAL LEATHER INDUSTRIES CO. LTD
            </p>

            <p className="mt-2 text-[9px] font-semibold tracking-wide text-[#a17a5a]">
              KLICL CAMS · NGOZI ZETU, BIDHAA ZETU
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}

export default function Home() {
  return <DashboardContent />;
}
