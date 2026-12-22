export const USER_ROLES = [
  "ADMIN",
  "PROJECT_MANAGER",
  "ACCOUNTS",
  "PURCHASE_MANAGER",
  "SITE_ENGINEER",
  "SUPERVISOR",
  "HR_MANAGER",
  "TENDER_EXECUTIVE",
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const PERMISSIONS = [
  "sites:read",
  "sites:write",
  "users:read",
  "users:write",
  "purchase:read",
  "purchase:create",
  "purchase:approve",
  "gst:read",
  "accounts:read",
  "inventory:read",
  "inventory:consume",
  "boq:read",
  "boq:write",
  "contractor:read",
  "contractor:write",
  "measurement:create",
  "billing:generate",
  "billing:approve",
  "tender:read",
  "tender:write",
  "tender:verify",
  "attendance:self",
  "attendance:read_all",
  "attendance:manage",
  "labour:read",
  "labour:mark",
  "dpr:read",
  "dpr:submit",
  "dpr:approve",
  "reports:read",
  "automation:run",
  "notifications:read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  ADMIN: PERMISSIONS,
  PROJECT_MANAGER: [
    "sites:read",
    "sites:write",
    "users:read",
    "purchase:read",
    "purchase:create",
    "purchase:approve",
    "inventory:read",
    "inventory:consume",
    "boq:read",
    "boq:write",
    "contractor:read",
    "contractor:write",
    "measurement:create",
    "billing:generate",
    "billing:approve",
    "tender:read",
    "attendance:self",
    "attendance:read_all",
    "labour:read",
    "labour:mark",
    "dpr:read",
    "dpr:submit",
    "dpr:approve",
    "reports:read",
    "automation:run",
    "notifications:read",
  ],
  ACCOUNTS: [
    "sites:read",
    "purchase:read",
    "purchase:create",
    "purchase:approve",
    "gst:read",
    "accounts:read",
    "inventory:read",
    "boq:read",
    "contractor:read",
    "billing:generate",
    "billing:approve",
    "tender:read",
    "attendance:self",
    "reports:read",
    "automation:run",
    "notifications:read",
  ],
  PURCHASE_MANAGER: [
    "sites:read",
    "purchase:read",
    "purchase:create",
    "purchase:approve",
    "gst:read",
    "inventory:read",
    "inventory:consume",
    "boq:read",
    "contractor:read",
    "attendance:self",
    "reports:read",
    "notifications:read",
  ],
  SITE_ENGINEER: [
    "sites:read",
    "purchase:read",
    "purchase:create",
    "inventory:read",
    "inventory:consume",
    "boq:read",
    "contractor:read",
    "measurement:create",
    "attendance:self",
    "labour:read",
    "labour:mark",
    "dpr:read",
    "dpr:submit",
    "notifications:read",
  ],
  SUPERVISOR: [
    "sites:read",
    "inventory:read",
    "inventory:consume",
    "attendance:self",
    "labour:read",
    "labour:mark",
    "dpr:read",
    "dpr:submit",
    "notifications:read",
  ],
  HR_MANAGER: [
    "sites:read",
    "users:read",
    "users:write",
    "attendance:self",
    "attendance:read_all",
    "attendance:manage",
    "labour:read",
    "dpr:read",
    "reports:read",
    "automation:run",
    "notifications:read",
  ],
  TENDER_EXECUTIVE: [
    "sites:read",
    "tender:read",
    "tender:write",
    "tender:verify",
    "attendance:self",
    "reports:read",
    "automation:run",
    "notifications:read",
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function canAccessSite(
  user: { role: UserRole; assignedSiteIds: string[] },
  siteId: string,
): boolean {
  if (
    user.role === "ADMIN" ||
    user.role === "ACCOUNTS" ||
    user.role === "PURCHASE_MANAGER" ||
    user.role === "HR_MANAGER" ||
    user.role === "TENDER_EXECUTIVE"
  ) {
    return true;
  }
  if (user.assignedSiteIds.length === 0) {
    return user.role === "PROJECT_MANAGER";
  }
  return user.assignedSiteIds.includes(siteId);
}
