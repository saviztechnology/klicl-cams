
"use client";

import Image from "next/image";
import Link from "next/link";
import { createContext, useContext, useState } from "react";
import type { UserRole } from "@/generated/prisma/client";
import {
  getFinancePermissions,
  type FinancePermission,
} from "@/lib/finance-permissions";
import {
  LayoutDashboard,
  Boxes,
  TrendingDown,
  History,
  Layers,
  FileBarChart,
  Menu,
  X,
  ChevronRight,
  Wallet,
  ClipboardList,
} from "lucide-react";

// Share the logged-in user's role with Finance pages.
const FinanceRoleContext = createContext<UserRole | null>(null);

export function useFinanceRole() {
  return useContext(FinanceRoleContext);
}

const financeNavigation: {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  permission: FinancePermission;
}[] = [
  {
    label: "Dashboard",
    href: "/finance",
    icon: LayoutDashboard,
    permission: "VIEW_DASHBOARD",
  },
  {
    label: "Asset Financial Register",
    href: "/finance/assets",
    icon: Boxes,
    permission: "VIEW_FINANCIAL_ASSETS",
  },
  {
    label: "Depreciation Overview",
    href: "/finance/depreciation",
    icon: TrendingDown,
    permission: "VIEW_DEPRECIATION_SETTINGS",
  },
  {
    label: "Depreciation History",
    href: "/finance/depreciation/history",
    icon: History,
    permission: "VIEW_DEPRECIATION_HISTORY",
  },
  {
    label: "Finance Audit History",
    href: "/finance/audit-history",
    icon: ClipboardList,
    permission: "VIEW_AUDIT_HISTORY",
  },
  {
    label: "Bulk Depreciation",
    href: "/finance/depreciation/bulk",
    icon: Layers,
    permission: "RUN_BULK_DEPRECIATION",
  },
  {
    label: "Category Analysis",
    href: "/finance/categories",
    icon: FileBarChart,
    permission: "VIEW_FINANCIAL_REPORTS",
  },
  {
    label: "Financial Reports",
    href: "/finance/reports",
    icon: FileBarChart,
    permission: "VIEW_FINANCIAL_REPORTS",
  },
];

const roleLabels: Record<UserRole, string> = {
  SYSTEM_ADMIN: "System Administrator",
  MANAGING_DIRECTOR: "Managing Director",
  HEAD_OF_ICT: "Head of ICT",
  HCAM: "Human Resource and Capital Manager",
  HEAD_OF_MAINTENANCE_SERVICE: "Head of Maintenance and Service",
  HEAD_OF_FINANCE: "Head of Finance",
  FINANCE_OFFICER: "Finance Officer",
  SUBORDINATE: "Subordinate",
};

export default function FinanceShell({
  children,
  role,
}: {
  children: React.ReactNode;
  role: UserRole;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const permissions = getFinancePermissions(role);

  const visibleNavigation = financeNavigation.filter((item) =>
    permissions.includes(item.permission)
  );

  return (
    <FinanceRoleContext.Provider value={role}>
      <div className="flex min-h-screen bg-[#f5f1eb] text-[#241812]">
        {sidebarOpen && (
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          />
        )}

        <aside
          className={`fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col bg-[#241812] text-white transition-transform duration-300 lg:static lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="relative flex shrink-0 flex-col items-center border-b border-white/10 px-5 pb-6 pt-6">
            <div className="relative h-[82px] w-full max-w-[190px]">
              <Image
                src="/klicl-logo-transparent.png"
                alt="KLICL Logo"
                fill
                sizes="190px"
                className="object-contain"
                priority
              />
            </div>

            <h1 className="mt-3 text-xl font-extrabold tracking-[0.18em]">
              CAMS
            </h1>

            <p className="mt-1 text-center text-[11px] font-semibold uppercase tracking-[0.15em] text-[#c5a487]">
              Asset Financial Management
            </p>

            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close menu"
              className="absolute right-4 top-4 lg:hidden"
            >
              <X size={22} />
            </button>
          </div>

          <div className="px-5 pb-2 pt-7">
            <p className="text-[11px] font-bold tracking-[0.18em] text-[#9d8069]">
              FINANCE WORKSPACE
            </p>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-3">
            {visibleNavigation.map((item) => {
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className="mb-2 flex min-h-[52px] items-center gap-3 border-l-[4px] border-transparent px-3 py-3 text-[#d0c3b8] transition-colors hover:border-[#c18a5b] hover:bg-white/10 hover:text-white"
                >
                  <Icon size={21} className="shrink-0 text-[#c18a5b]" />

                  <span className="text-[14px] font-semibold leading-5">
                    {item.label}
                  </span>

                  <ChevronRight
                    size={16}
                    className="ml-auto shrink-0 text-white/30"
                  />
                </Link>
              );
            })}
          </nav>

          <div className="shrink-0 border-t border-white/10 px-5 py-5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center bg-[#8a5a35]">
                <Wallet size={22} />
              </div>

              <div className="min-w-0">
                <p className="text-sm font-bold">Finance Module</p>
                <p className="mt-1 text-[11px] text-[#c5a487]">
                  {roleLabels[role]}
                </p>
              </div>
            </div>

            <p className="mt-4 border-t border-white/10 pt-3 text-[10px] text-white/40">
              KLICL CAMS
            </p>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-[76px] shrink-0 items-center justify-between border-b border-[#dfd2c5] bg-white px-5 md:px-8">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open menu"
                className="text-[#6b4a32] lg:hidden"
              >
                <Menu size={25} />
              </button>

              <div>
                <h2 className="text-lg font-bold">Finance Dashboard</h2>
                <p className="text-xs text-gray-500">
                  KLICL Asset Financial Management
                </p>
              </div>
            </div>
          </header>

          <main className="min-w-0 flex-1 p-5 md:p-8">
            {children}
          </main>
        </div>
      </div>
    </FinanceRoleContext.Provider>
  );
}
