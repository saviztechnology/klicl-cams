
"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  LayoutDashboard,
  Package,
  Users,
  ClipboardCheck,
  Wallet,
  Wrench,
  Trash2,
  FileBarChart,
  ShieldCheck,
  Activity,
  CheckCircle2,
  Clock3,
  AlertTriangle,
  RefreshCw,
  Menu,
  X,
  ChevronRight,
  Settings,
  Database,
  History,
  FolderOpen,
  Calculator,
  FileSpreadsheet,
  Building2,
  Boxes,
  ClipboardList,
  UserRound,
  ArrowUpRight,
  MapPin,
  Layers3,
} from "lucide-react";

type DashboardData = {
  success: boolean;
  user: {
    id: string;
    fullName: string;
    role: string;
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
  recentAssets: {
    id: string;
    assetCode: string;
    name: string;
    status: string;
    createdAt: string;
    category: {
      name: string;
      code: string;
    };
    department: {
      name: string;
    } | null;
  }[];
  recentActivities: {
    id: string;
    action: string;
    entity: string;
    description: string;
    createdAt: string;
    performedByUser: {
  fullName: string;
} | null;
  }[];
};


type AdminModuleGroup = {
  section: string;
  items: {
    title: string;
    description: string;
    href: string;
    icon: typeof Package;
  }[];
};

const adminModules: AdminModuleGroup[] = [
  {
    section: "ASSET GOVERNANCE",
    items: [
      {
        title: "Asset Register",
        description: "View and manage company assets.",
        href: "/my-managed-assets",
        icon: Package,
      },
      {
        title: "Asset Registration",
        description: "Register new company assets.",
        href: "/assets/register",
        icon: ClipboardList,
      },
      {
        title: "Registration Requests",
        description: "Review submitted registration requests.",
        href: "/asset-registrations",
        icon: FileSpreadsheet,
      },
      {
        title: "Registration Approvals",
        description: "Review and approve pending registrations.",
        href: "/asset-registrations/pending",
        icon: CheckCircle2,
      },
      {
        title: "Bulk Asset Import",
        description: "Import asset records in bulk.",
        href: "/assets/register/import",
        icon: Database,
      },
    ],
  },
  {
    section: "USER & ORGANIZATION MANAGEMENT",
    items: [
      {
        title: "User Management",
        description: "Create accounts, manage roles and assignments.",
        href: "/admin/users",
        icon: Users,
      },
      {
        title: "Custodian Management",
        description:
          "Manage Head Custodians, subordinate teams and assignment history.",
        href: "/admin/custodians",
        icon: ShieldCheck,
      },
    ],
  },
  {
    section: "STOCKTAKING GOVERNANCE",
    items: [
      {
        title: "Stocktaking Management",
        description: "Create and manage company stocktaking exercises.",
        href: "/admin/stocktaking",
        icon: ClipboardCheck,
      },
      {
        title: "Stocktaking Reconciliation",
        description: "Review and resolve verification discrepancies.",
        href: "/admin/stocktaking/reconciliation",
        icon: History,
      },
    ],
  },
  {
    section: "MAINTENANCE MANAGEMENT",
    items: [
      {
        title: "Maintenance Requests",
        description: "Review submitted maintenance requests.",
        href: "/maintenance/approvals",
        icon: Wrench,
      },
      {
        title: "Completion Reviews",
        description: "Review completed maintenance work.",
        href: "/maintenance/completion-reviews",
        icon: CheckCircle2,
      },
      {
        title: "Maintenance Reports",
        description: "View maintenance reports.",
        href: "/maintenance/report",
        icon: FileBarChart,
      },
    ],
  },
  {
    section: "DISPOSAL MANAGEMENT",
    items: [
      {
        title: "Disposal Reviews",
        description: "Review asset disposal requests.",
        href: "/disposal/reviews",
        icon: Trash2,
      },
    ],
  },
  {
    section: "FINANCIAL OVERSIGHT",
    items: [
      {
        title: "Finance Dashboard",
        description: "View the financial overview of company assets.",
        href: "/finance",
        icon: Wallet,
      },
      {
        title: "Financial Asset Register",
        description: "Review asset financial records.",
        href: "/finance/assets",
        icon: Calculator,
      },
      {
        title: "Depreciation Management",
        description: "Manage asset depreciation.",
        href: "/finance/depreciation",
        icon: Calculator,
      },
      {
        title: "Financial Reports",
        description: "Access financial reports and audit history.",
        href: "/finance/reports",
        icon: FileSpreadsheet,
      },
    ],
  },
];


function formatNumber(value: number) {
  return new Intl.NumberFormat("en-US").format(value || 0);
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function statusClass(status: string) {
  switch (status) {
    case "AVAILABLE":
      return "bg-emerald-50 text-emerald-700";
    case "ASSIGNED":
      return "bg-blue-50 text-blue-700";
    case "UNDER_MAINTENANCE":
      return "bg-amber-50 text-amber-700";
    case "DISPOSED":
      return "bg-slate-100 text-slate-600";
    case "LOST":
      return "bg-red-50 text-red-700";
    default:
      return "bg-gray-100 text-gray-600";
  }
}

export default function AdminHomePage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);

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
        setData(null);
        setError("You do not have permission to access the Admin Dashboard.");
        return;
      }

      const result: DashboardData = await response.json();

      if (!response.ok || !result.success) {
        throw new Error("Unable to retrieve dashboard information.");
      }

      if (result.user.role !== "SYSTEM_ADMIN") {
        setData(null);
        setError("Access denied. This dashboard is reserved for System Administrators.");
        return;
      }

      setData(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred while loading the dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const stats = data?.stats;

  const pendingTotal =
    (stats?.pendingRegistrations ?? 0) +
    (stats?.pendingMaintenance ?? 0) +
    (stats?.completionReviews ?? 0) +
    (stats?.pendingDisposals ?? 0);

  const statusItems = [
    {
      label: "Available",
      value: stats?.availableAssets ?? 0,
      color: "bg-emerald-500",
      text: "text-emerald-700",
    },
    {
      label: "Assigned",
      value: stats?.assignedAssets ?? 0,
      color: "bg-blue-500",
      text: "text-blue-700",
    },
    {
      label: "Under Maintenance",
      value: stats?.maintenanceAssets ?? 0,
      color: "bg-amber-500",
      text: "text-amber-700",
    },
    {
      label: "Disposed",
      value: stats?.disposedAssets ?? 0,
      color: "bg-slate-400",
      text: "text-slate-600",
    },
    {
      label: "Lost",
      value: stats?.lostAssets ?? 0,
      color: "bg-red-500",
      text: "text-red-700",
    },
  ];

  const maxStatus = Math.max(
    1,
    ...statusItems.map((item) => item.value)
  );

  const summaryCards = [
    {
      title: "Total Assets",
      value: stats?.totalAssets ?? 0,
      description: "Registered company assets",
      icon: Package,
      iconBg: "bg-blue-50",
      iconColor: "text-blue-700",
    },
    {
      title: "Available Assets",
      value: stats?.availableAssets ?? 0,
      description: "Currently available",
      icon: CheckCircle2,
      iconBg: "bg-emerald-50",
      iconColor: "text-emerald-700",
    },
    {
      title: "Assigned Assets",
      value: stats?.assignedAssets ?? 0,
      description: "Currently assigned",
      icon: Boxes,
      iconBg: "bg-violet-50",
      iconColor: "text-violet-700",
    },
    {
      title: "Pending Actions",
      value: pendingTotal,
      description: "Awaiting administrative action",
      icon: Clock3,
      iconBg: "bg-amber-50",
      iconColor: "text-amber-700",
    },
  ];

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
        <div className="w-full max-w-lg rounded-2xl border border-red-100 bg-white p-8 shadow-sm">
          <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-xl bg-red-50 text-red-600">
            <ShieldCheck size={28} />
          </div>

          <h1 className="text-xl font-bold text-slate-900">
            Admin Dashboard Access
          </h1>

          <p className="mt-3 text-sm leading-6 text-slate-600">
            {error}
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              onClick={loadDashboard}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-700"
            >
              <RefreshCw size={16} />
              Try Again
            </button>

            <Link
              href="/"
              className="rounded-lg border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Main Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#f3f5f9] text-slate-800">
      {sidebarOpen && (
        <button
          aria-label="Close sidebar"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
        />
      )}

      {/* ADMIN SIDEBAR */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[270px] flex-col bg-[#111d35] text-white transition-transform duration-300 lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-[86px] shrink-0 items-center gap-3 border-b border-white/10 px-6">
          <div className="relative h-12 w-14 shrink-0">
            <Image
              src="/klicl-logo.png"
              alt="KLICL Logo"
              fill
              sizes="56px"
              className="object-contain"
            />
          </div>

          <div>
            <h1 className="text-lg font-extrabold tracking-wider">
              KLICL CAMS
            </h1>
            <p className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.18em] text-blue-300">
              Administration
            </p>
          </div>

          <button
            onClick={() => setSidebarOpen(false)}
            className="ml-auto lg:hidden"
            aria-label="Close menu"
          >
            <X size={21} />
          </button>
        </div>

        <div className="border-b border-white/10 px-5 py-5">
          <div className="flex items-center gap-3 rounded-xl bg-white/5 p-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-500/20 text-blue-300">
              <ShieldCheck size={21} />
            </div>

            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-blue-300">
                Control Center
              </p>
              <p className="mt-1 text-xs font-semibold text-white">
                System Administrator
              </p>
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-4 py-5">
          <p className="mb-3 px-3 text-[9px] font-bold uppercase tracking-[0.18em] text-slate-500">
            Main Navigation
          </p>

          <Link
            href="/admin"
            onClick={() => setSidebarOpen(false)}
            className="mb-2 flex items-center gap-3 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-950/20"
          >
            <LayoutDashboard size={18} />
            Admin Overview
          </Link>

          {adminModules.map((group) => (
            <div key={group.section} className="mt-7">
              <p className="mb-3 px-3 text-[9px] font-bold uppercase tracking-[0.16em] text-slate-500">
                {group.section}
              </p>

              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setSidebarOpen(false)}
                      className="flex items-center gap-3 rounded-lg px-3 py-3 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
                    >
                      <Icon size={17} className="shrink-0 text-slate-400" />
                      <span>{item.title}</span>
                      <ChevronRight size={14} className="ml-auto text-slate-600" />
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-white/10 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-500/20 text-blue-300">
              <UserRound size={20} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">
                {data?.user.fullName || "Loading administrator..."}
              </p>
              <p className="mt-1 text-[9px] uppercase tracking-wider text-blue-300">
                SYSTEM ADMIN
              </p>
            </div>
          </div>

          <p className="mt-5 text-[9px] text-slate-500">
           KLICL CAMS © 2027
          </p>
        </div>
      </aside>

      {/* MAIN ADMIN WORKSPACE */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[76px] shrink-0 items-center justify-between border-b border-slate-200 bg-white px-5 md:px-8">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setSidebarOpen(true)}
              className="text-slate-600 lg:hidden"
              aria-label="Open menu"
            >
              <Menu size={24} />
            </button>

            <div className="flex items-center gap-3">
  <div className="relative h-18 w-22 shrink-0">
  <Image
    src="/klicl-logo.png"
    alt="KLICL Logo"
    fill
    sizes="92px"
    className="object-contain"
  />
</div>
</div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 rounded-full border border-emerald-100 bg-emerald-50 px-3 py-2 sm:flex">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span className="text-[10px] font-semibold text-emerald-700">
                Dashboard API
              </span>
            </div>

            <button
              onClick={loadDashboard}
              disabled={loading}
              className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                size={15}
                className={loading ? "animate-spin" : ""}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <div className="hidden border-l border-slate-200 pl-4 md:block">
              <p className="text-xs font-bold text-slate-800">
                {data?.user.fullName || "Loading..."}
              </p>
              <p className="mt-1 text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                System Administrator
              </p>
            </div>
          </div>
        </header>

        <main className="flex-1 p-5 md:p-8">
          {/* PAGE INTRODUCTION */}
          <section className="mb-8 overflow-hidden rounded-2xl bg-[#142746] p-6 text-white shadow-sm md:p-8">
            <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
              <div className="max-w-2xl">
                <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.22em] text-blue-300">
                  KLICL · SYSTEM CONTROL CENTER
                </p>

                <h1 className="text-2xl font-extrabold leading-tight md:text-3xl">
                  Welcome back,{" "}
                  {data?.user.fullName?.split(" ")[0] || "Administrator"}
                </h1>

                <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">
                  Centralized administration of company assets, users,
                  stocktaking, maintenance and financial oversight.
                </p>

                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    href="/admin/users"
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-500 px-5 py-3 text-xs font-bold text-white transition hover:bg-blue-400"
                  >
                    <Users size={16} />
                    Manage Users
                    <ArrowUpRight size={14} />
                  </Link>

                  <Link
                    href="/admin/stocktaking"
                    className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-5 py-3 text-xs font-bold text-white transition hover:bg-white/10"
                  >
                    <ClipboardCheck size={16} />
                    Stocktaking Control
                  </Link>
                </div>
              </div>

              <div className="hidden h-36 w-36 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 md:flex">
                <div className="flex h-24 w-24 items-center justify-center rounded-full bg-blue-500/15">
                  <Building2 size={48} className="text-blue-300" />
                </div>
              </div>
            </div>
          </section>

          {/* SUMMARY CARDS */}
          <section className="mb-8">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  Executive Overview
                </h2>
                <p className="mt-1 text-[11px] text-slate-500">
                  Company asset position and administrative workload
                </p>
              </div>
              <span className="text-[10px] font-medium text-slate-400">
                Live dashboard data
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {summaryCards.map((card) => {
                const Icon = card.icon;

                return (
                  <div
                    key={card.title}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-[11px] font-semibold text-slate-500">
                          {card.title}
                        </p>
                        <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">
                          {loading ? "—" : formatNumber(card.value)}
                        </p>
                      </div>

                      <div className={`rounded-xl p-3 ${card.iconBg} ${card.iconColor}`}>
                        <Icon size={21} />
                      </div>
                    </div>

                    <p className="mt-4 text-[10px] text-slate-400">
                      {card.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* ADMINISTRATIVE WORKLOAD */}
          <section className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: "Registration Approvals",
                value: stats?.pendingRegistrations ?? 0,
                href: "/asset-registrations/pending",
                icon: ClipboardList,
                color: "text-blue-700",
              },
              {
                label: "Maintenance Requests",
                value: stats?.pendingMaintenance ?? 0,
                href: "/maintenance/approvals",
                icon: Wrench,
                color: "text-amber-700",
              },
              {
                label: "Completion Reviews",
                value: stats?.completionReviews ?? 0,
                href: "/maintenance/completion-reviews",
                icon: CheckCircle2,
                color: "text-emerald-700",
              },
              {
                label: "Disposal Requests",
                value: stats?.pendingDisposals ?? 0,
                href: "/disposal/reviews",
                icon: Trash2,
                color: "text-rose-700",
              },
            ].map((item) => {
              const Icon = item.icon;

              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className="group flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-blue-300 hover:shadow-md"
                >
                  <div>
                    <p className="text-[10px] font-semibold text-slate-500">
                      {item.label}
                    </p>
                    <p className="mt-2 text-2xl font-extrabold text-slate-900">
                      {loading ? "—" : formatNumber(item.value)}
                    </p>
                    <p className="mt-1 text-[9px] text-slate-400">
                      Awaiting action
                    </p>
                  </div>

                  <div className={`rounded-xl bg-slate-50 p-3 ${item.color}`}>
                    <Icon size={21} />
                  </div>
                </Link>
              );
            })}
          </section>

          {/* ASSET STATUS AND DISTRIBUTION */}
          <section className="mb-8 grid gap-6 xl:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-3">
              <div className="mb-6 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Asset Status Overview
                  </h2>
                  <p className="mt-1 text-[10px] text-slate-500">
                    Distribution by official asset status
                  </p>
                </div>
                <Activity size={20} className="text-blue-600" />
              </div>

              {loading ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Loading asset statistics...
                </div>
              ) : (
                <div className="space-y-5">
                  {statusItems.map((item) => {
                    const percentage =
                      stats?.totalAssets && stats.totalAssets > 0
                        ? (item.value / stats.totalAssets) * 100
                        : 0;

                    return (
                      <div key={item.label}>
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-600">
                            {item.label}
                          </span>
                          <span className={`text-xs font-bold ${item.text}`}>
                            {formatNumber(item.value)}
                          </span>
                        </div>

                        <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${item.color} transition-all duration-500`}
                            style={{
                              width: `${Math.min(percentage, 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="mt-7 flex flex-wrap gap-5 border-t border-slate-100 pt-5">
                <div>
                  <p className="text-[9px] font-semibold uppercase text-slate-400">
                    Total Assets
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-slate-900">
                    {formatNumber(stats?.totalAssets ?? 0)}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] font-semibold uppercase text-slate-400">
                    Disposed
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-slate-600">
                    {formatNumber(stats?.disposedAssets ?? 0)}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] font-semibold uppercase text-slate-400">
                    Lost
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-red-600">
                    {formatNumber(stats?.lostAssets ?? 0)}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
              <div className="mb-6 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Asset Categories
                  </h2>
                  <p className="mt-1 text-[10px] text-slate-500">
                    Registered assets by category
                  </p>
                </div>
                <Layers3 size={20} className="text-blue-600" />
              </div>

              {loading ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  Loading categories...
                </p>
              ) : data?.categories.length ? (
                <div className="max-h-[300px] space-y-4 overflow-y-auto pr-1">
                  {data.categories.map((category) => {
                    const percentage =
                      stats?.totalAssets && stats.totalAssets > 0
                        ? (category.totalAssets / stats.totalAssets) * 100
                        : 0;

                    return (
                      <div key={category.id}>
                        <div className="mb-2 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-700">
                              {category.name}
                            </p>
                            <p className="mt-0.5 text-[9px] text-slate-400">
                              {category.code}
                            </p>
                          </div>
                          <span className="text-xs font-bold text-slate-800">
                            {formatNumber(category.totalAssets)}
                          </span>
                        </div>

                        <div className="h-1.5 rounded-full bg-slate-100">
                          <div
                            className="h-1.5 rounded-full bg-blue-600"
                            style={{
                              width: `${Math.min(percentage, 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-slate-400">
                  No asset categories found.
                </div>
              )}

              <Link
                href="/finance/categories"
                className="mt-5 inline-flex items-center gap-1 border-t border-slate-100 pt-4 text-[10px] font-bold text-blue-700 hover:underline"
              >
                View Categories
                <ChevronRight size={13} />
              </Link>
            </div>
          </section>

          {/* ADMIN MODULES */}
          <section className="mb-8">
            <div className="mb-5">
              <h2 className="text-sm font-extrabold text-slate-900">
                Administrative Control Modules
              </h2>
              <p className="mt-1 text-[11px] text-slate-500">
                Central access to KLICL CAMS administrative functions
              </p>
            </div>

            <div className="space-y-7">
              {adminModules.map((group) => (
                <div key={group.section}>
                  <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-3">
                    <h3 className="text-[10px] font-extrabold tracking-[0.15em] text-slate-500">
                      {group.section}
                    </h3>
                    <span className="text-[9px] text-slate-400">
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
                          className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
                        >
                          <div className="mb-4 flex items-center justify-between">
                            <div className="rounded-xl bg-blue-50 p-3 text-blue-700 transition group-hover:bg-blue-600 group-hover:text-white">
                              <Icon size={21} />
                            </div>
                            <ArrowUpRight
                              size={17}
                              className="text-slate-300 transition group-hover:text-blue-600"
                            />
                          </div>

                          <h4 className="text-xs font-bold text-slate-900">
                            {item.title}
                          </h4>
                          <p className="mt-2 text-[10px] leading-5 text-slate-500">
                            {item.description}
                          </p>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* RECENT ASSETS */}
          <section className="mb-8 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Recent Asset Registrations
                </h2>
                <p className="mt-1 text-[10px] text-slate-500">
                  Latest entries in the company asset register
                </p>
              </div>

              <Link
                href="/my-managed-assets"
                className="text-[10px] font-bold text-blue-700 hover:underline"
              >
                View All Assets →
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left">
                <thead className="bg-slate-50">
                  <tr className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-4">Asset Code</th>
                    <th className="px-5 py-4">Asset Name</th>
                    <th className="px-5 py-4">Category</th>
                    <th className="px-5 py-4">Department</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4">Date</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {data?.recentAssets.map((asset) => (
                    <tr key={asset.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4 text-[10px] font-bold text-blue-700">
                        {asset.assetCode}
                      </td>
                      <td className="px-5 py-4 text-xs font-semibold text-slate-800">
                        {asset.name}
                      </td>
                      <td className="px-5 py-4 text-[10px] text-slate-500">
                        {asset.category.name}
                      </td>
                      <td className="px-5 py-4 text-[10px] text-slate-500">
                        {asset.department?.name || "—"}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-md px-2 py-1 text-[9px] font-bold ${statusClass(asset.status)}`}
                        >
                          {asset.status.replaceAll("_", " ")}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-[10px] text-slate-500">
                        {formatDate(asset.createdAt)}
                      </td>
                    </tr>
                  ))}

                  {!loading && !data?.recentAssets.length && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-10 text-center text-xs text-slate-400"
                      >
                        No recent asset registrations found.
                      </td>
                    </tr>
                  )}

                  {loading && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-10 text-center text-xs text-slate-400"
                      >
                        Loading asset records...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* RECENT ACTIVITIES */}
          <section className="mb-8 rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Recent System Activities
                  </h2>
                  <p className="mt-1 text-[10px] text-slate-500">
                    Latest recorded actions across the system
                  </p>
                </div>
                <History size={20} className="text-blue-600" />
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {data?.recentActivities.map((activity) => (
                <div
                  key={activity.id}
                  className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                      <Activity size={15} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800">
                        {activity.description || activity.action}
                      </p>
                      <p className="mt-1 text-[10px] text-slate-500">
  {activity.performedByUser?.fullName || "System / Unknown User"} ·{" "}
  {activity.entity}
</p>
                    </div>
                  </div>

                  <span className="shrink-0 text-[10px] text-slate-400">
                    {formatDate(activity.createdAt)}
                  </span>
                </div>
              ))}

              {!loading && !data?.recentActivities.length && (
                <p className="p-8 text-center text-xs text-slate-400">
                  No recent system activities found.
                </p>
              )}

              {loading && (
                <p className="p-8 text-center text-xs text-slate-400">
                  Loading system activities...
                </p>
              )}
            </div>
          </section>

          {/* SYSTEM INFORMATION */}
          <section className="mb-8 grid gap-4 md:grid-cols-3">
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="rounded-lg bg-emerald-50 p-3 text-emerald-700">
                <Database size={20} />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-slate-500">
                  Dashboard Data
                </p>
                <p className="mt-1 text-xs font-bold text-slate-800">
                  {loading ? "Checking..." : "Successfully retrieved"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="rounded-lg bg-blue-50 p-3 text-blue-700">
                <ShieldCheck size={20} />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-slate-500">
                  Access Role
                </p>
                <p className="mt-1 text-xs font-bold text-slate-800">
                  SYSTEM ADMIN
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="rounded-lg bg-amber-50 p-3 text-amber-700">
                <Clock3 size={20} />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-slate-500">
                  Pending Actions
                </p>
                <p className="mt-1 text-xs font-bold text-slate-800">
                  {formatNumber(pendingTotal)} awaiting action
                </p>
              </div>
            </div>
          </section>

          <footer className="border-t border-slate-200 py-6 text-center">
            <p className="text-[9px] font-semibold tracking-wider text-slate-500">
              KILIMANJARO INTERNATIONAL LEATHER INDUSTRIES CO. LTD
            </p>
            <p className="mt-2 text-[9px] text-slate-400">
              KLICL CAMS · NGOZI ZETU, BIDHAA ZETU · © 2026
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}
