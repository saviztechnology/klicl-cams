
import type { UserRole } from "@/generated/prisma/client";

export type FinancePermission =
  | "VIEW_DASHBOARD"
  | "VIEW_FINANCIAL_ASSETS"
  | "VIEW_DEPRECIATION_HISTORY"
  | "VIEW_FINANCIAL_REPORTS"
  | "VIEW_AUDIT_HISTORY"
  | "CONFIGURE_DEPRECIATION"
  | "RUN_MONTHLY_DEPRECIATION"
  | "RUN_BULK_DEPRECIATION"
  | "IMPORT_EXCEL"
  | "EXPORT_EXCEL"
  | "VIEW_DEPRECIATION_SETTINGS"
  | "MANAGE_FINANCE_USERS"
  | "MANAGE_SYSTEM_SETTINGS"
  | "DELETE_USER_ACCOUNTS"
  | "DELETE_ASSET_RECORDS";

const financePermissions: Record<UserRole, FinancePermission[]> = {
  SYSTEM_ADMIN: [
    "VIEW_DASHBOARD",
    "VIEW_FINANCIAL_ASSETS",
    "VIEW_DEPRECIATION_HISTORY",
    "VIEW_FINANCIAL_REPORTS",
    "VIEW_AUDIT_HISTORY",
    "CONFIGURE_DEPRECIATION",
    "RUN_MONTHLY_DEPRECIATION",
    "RUN_BULK_DEPRECIATION",
    "IMPORT_EXCEL",
    "EXPORT_EXCEL",
    "VIEW_DEPRECIATION_SETTINGS",
    "MANAGE_FINANCE_USERS",
    "MANAGE_SYSTEM_SETTINGS",
    "DELETE_USER_ACCOUNTS",
    "DELETE_ASSET_RECORDS",
  ],

  MANAGING_DIRECTOR: [
    "VIEW_DASHBOARD",
    "VIEW_FINANCIAL_ASSETS",
    "VIEW_DEPRECIATION_HISTORY",
    "VIEW_FINANCIAL_REPORTS",
    "VIEW_AUDIT_HISTORY",
    "VIEW_DEPRECIATION_SETTINGS",
  ],

  HEAD_OF_FINANCE: [
    "VIEW_DASHBOARD",
    "VIEW_FINANCIAL_ASSETS",
    "VIEW_DEPRECIATION_HISTORY",
    "VIEW_FINANCIAL_REPORTS",
    "VIEW_AUDIT_HISTORY",
    "VIEW_DEPRECIATION_SETTINGS",
    "EXPORT_EXCEL",
  ],

  FINANCE_OFFICER: [
    "VIEW_DASHBOARD",
    "VIEW_FINANCIAL_ASSETS",
    "VIEW_DEPRECIATION_HISTORY",
    "VIEW_FINANCIAL_REPORTS",
    "CONFIGURE_DEPRECIATION",
    "RUN_MONTHLY_DEPRECIATION",
    "RUN_BULK_DEPRECIATION",
    "IMPORT_EXCEL",
    "EXPORT_EXCEL",
    "VIEW_DEPRECIATION_SETTINGS",
  ],

  HEAD_OF_ICT: [],
  HCAM: [],
  HEAD_OF_MAINTENANCE_SERVICE: [],
  SUBORDINATE: [],
};

export function hasFinancePermission(
  role: UserRole,
  permission: FinancePermission
): boolean {
  return financePermissions[role]?.includes(permission) ?? false;
}

export function getFinancePermissions(
  role: UserRole
): FinancePermission[] {
  return [...(financePermissions[role] ?? [])];
}

export function canAccessFinance(role: UserRole): boolean {
  return hasFinancePermission(role, "VIEW_DASHBOARD");
}
