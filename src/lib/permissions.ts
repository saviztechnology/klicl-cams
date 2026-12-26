
import type { UserRole } from "@/generated/prisma/client";

/**
 * KLICL CAMS - CENTRAL PERMISSION SYSTEM
 *
 * Every permission must be checked on the server
 * before performing a protected operation.
 */

export type Permission =
  // Dashboard
  | "dashboard:view"
  | "dashboard:view_company"

  // Assets
  | "assets:view_company"
  | "assets:view_assigned"
  | "assets:submit_registration"
  | "assets:review_registration"
  | "assets:update"
  | "assets:delete"

  // Maintenance
  | "maintenance:view"
  | "maintenance:submit"
  | "maintenance:review"
  | "maintenance:submit_completion"
  | "maintenance:review_completion"
  | "maintenance:return_to_service"

  // Asset movements
  | "movements:view"
  | "movements:submit"
  | "movements:review"

  // Disposal
  | "disposal:view"
  | "disposal:submit"
  | "disposal:review"
  | "disposal:final_approval"

  // Finance
  | "finance:view"
  | "finance:view_company_assets"
  | "finance:view_reports"
  | "finance:view_audit"
  | "finance:configure_depreciation"
  | "finance:run_depreciation"
  | "finance:import"
  | "finance:export"

  // Organization
  | "employees:view"
  | "departments:view"
  | "locations:view"

  // User management
  | "users:view"
  | "users:create"
  | "users:update"
  | "users:activate"
  | "users:deactivate"
  | "users:assign_role"
  | "users:assign_custodian"
  | "users:delete"

  // System
  | "system:view_settings"
  | "system:manage_settings"
  | "system:view_audit";

const permissions: Record<UserRole, Permission[]> = {
  SYSTEM_ADMIN: [
    "dashboard:view",
    "dashboard:view_company",

    "assets:view_company",
    "assets:view_assigned",
    "assets:submit_registration",
    "assets:review_registration",
    "assets:update",
    "assets:delete",

    "maintenance:view",
    "maintenance:submit",
    "maintenance:review",
    "maintenance:submit_completion",
    "maintenance:review_completion",
    "maintenance:return_to_service",

    "movements:view",
    "movements:submit",
    "movements:review",

    "disposal:view",
    "disposal:submit",
    "disposal:review",

    "finance:view",
    "finance:view_company_assets",
    "finance:view_reports",
    "finance:view_audit",
    "finance:configure_depreciation",
    "finance:run_depreciation",
    "finance:import",
    "finance:export",

    "employees:view",
    "departments:view",
    "locations:view",

    "users:view",
    "users:create",
    "users:update",
    "users:activate",
    "users:deactivate",
    "users:assign_role",
    "users:assign_custodian",
    "users:delete",

    "system:view_settings",
    "system:manage_settings",
    "system:view_audit",
  ],

  MANAGING_DIRECTOR: [
    "dashboard:view",
    "dashboard:view_company",

    "assets:view_company",

    "maintenance:view",
    "movements:view",
    "disposal:view",
    "disposal:final_approval",

    "finance:view",
    "finance:view_company_assets",
    "finance:view_reports",
    "finance:view_audit",

    "employees:view",
    "departments:view",
    "locations:view",

    "system:view_audit",
  ],

  HEAD_OF_ICT: [
    "dashboard:view",

    "assets:view_assigned",
    "assets:submit_registration",
    "assets:review_registration",

    "maintenance:view",

    "movements:view",
    "movements:submit",

    "employees:view",
    "departments:view",
    "locations:view",
  ],

  HCAM: [
    "dashboard:view",

    "assets:view_assigned",
    "assets:submit_registration",
    "assets:review_registration",

    "maintenance:view",

    "movements:view",
    "movements:submit",

    "employees:view",
    "departments:view",
    "locations:view",
  ],

  HEAD_OF_MAINTENANCE_SERVICE: [
    "dashboard:view",

    "assets:view_assigned",
    "assets:submit_registration",
    "assets:review_registration",

    "maintenance:view",
    "maintenance:submit",
    "maintenance:review",
    "maintenance:submit_completion",
    "maintenance:review_completion",
    "maintenance:return_to_service",

    "movements:view",
    "movements:submit",

    "employees:view",
    "departments:view",
    "locations:view",
  ],

  HEAD_OF_FINANCE: [
    "dashboard:view",

    "finance:view",
    "finance:view_company_assets",
    "finance:view_reports",
    "finance:view_audit",
    "finance:export",
  ],

  FINANCE_OFFICER: [
    "dashboard:view",

    "finance:view",
    "finance:view_company_assets",
    "finance:view_reports",
    "finance:configure_depreciation",
    "finance:run_depreciation",
    "finance:import",
    "finance:export",
  ],

  SUBORDINATE: [
    "dashboard:view",

    "assets:view_assigned",
    "assets:submit_registration",

    "maintenance:view",
    "maintenance:submit",
    "maintenance:submit_completion",

    "movements:view",
    "movements:submit",

    "employees:view",
    "departments:view",
    "locations:view",
  ],
};

/**
 * Check whether a role has a particular permission.
 */
export function hasPermission(
  role: UserRole,
  permission: Permission
): boolean {
  return permissions[role]?.includes(permission) ?? false;
}

/**
 * Return all permissions belonging to a role.
 */
export function getPermissions(role: UserRole): Permission[] {
  return [...(permissions[role] ?? [])];
}

/**
 * Check whether a role has at least one permission
 * from a supplied list.
 */
export function hasAnyPermission(
  role: UserRole,
  required: Permission[]
): boolean {
  return required.some((permission) =>
    hasPermission(role, permission)
  );
}

/**
 * Check whether a role has every permission
 * from a supplied list.
 */
export function hasAllPermissions(
  role: UserRole,
  required: Permission[]
): boolean {
  return required.every((permission) =>
    hasPermission(role, permission)
  );
}

/**
 * Only SYSTEM_ADMIN can delete user accounts.
 */
export function canDeleteUserAccount(role: UserRole): boolean {
  return role === "SYSTEM_ADMIN";
}

/**
 * Check whether a role is a Head Custodian.
 */
export function isHeadCustodian(role: UserRole): boolean {
  return (
    role === "HEAD_OF_ICT" ||
    role === "HCAM" ||
    role === "HEAD_OF_MAINTENANCE_SERVICE"
  );
}

/**
 * Check whether a role belongs to Finance.
 */
export function isFinanceRole(role: UserRole): boolean {
  return (
    role === "HEAD_OF_FINANCE" ||
    role === "FINANCE_OFFICER"
  );
}

/**
 * Get the asset categories assigned to each Head Custodian.
 */
export const CUSTODIAN_CATEGORY_CODES = {
  HEAD_OF_ICT: [
    "ICT_EQUIPMENT",
  ],

  HCAM: [
    "FURNITURE",
    "BUILDINGS_AND_STRUCTURES",
    "VEHICLES_AND_TRANSPORT",
  ],

  HEAD_OF_MAINTENANCE_SERVICE: [
    "ELECTRICAL_AND_POWER_EQUIPMENT",
    "MACHINERY",
    "PRODUCTION_EQUIPMENT_AND_TOOLS",
  ],
} as const;
