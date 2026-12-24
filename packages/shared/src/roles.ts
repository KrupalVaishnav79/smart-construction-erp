export const BUILTIN_USER_ROLES = [
  "ADMIN",
  "PROJECT_MANAGER",
  "ACCOUNTS",
  "PURCHASE_MANAGER",
  "SITE_ENGINEER",
  "SUPERVISOR",
  "HR_MANAGER",
  "TENDER_EXECUTIVE",
] as const;

export const USER_ROLES = BUILTIN_USER_ROLES;

export type BuiltinUserRole = (typeof BUILTIN_USER_ROLES)[number];
export type UserRole = string;

export const PERMISSIONS = [
  "sites:read",
  "sites:write",
  "users:read",
  "users:write",
  "roles:read",
  "roles:write",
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

export interface PermissionGroup {
  group: string;
  items: Array<{ key: Permission; label: string }>;
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    group: "Administration & Governance",
    items: [
      { key: "sites:read", label: "View Project Sites" },
      { key: "sites:write", label: "Create & Edit Sites" },
      { key: "users:read", label: "View Users & Staff" },
      { key: "users:write", label: "Create, Edit & Suspend Users" },
      { key: "roles:read", label: "View Role Master" },
      { key: "roles:write", label: "Manage Roles & Permissions" },
      { key: "automation:run", label: "Run Phase 2 Automation Engine" },
      { key: "reports:read", label: "View Reports & Audit Logs" },
      { key: "notifications:read", label: "Receive Internal Alerts" },
    ],
  },
  {
    group: "Purchase, GST, Inventory & Accounts",
    items: [
      { key: "purchase:read", label: "View Purchases & Vendors" },
      { key: "purchase:create", label: "Create Purchase Entries & Vendors" },
      { key: "purchase:approve", label: "Post Purchases (4-Way Register Sync)" },
      { key: "gst:read", label: "View & Export Internal GST Register" },
      { key: "accounts:read", label: "View Accounts Double-Entry Ledger" },
      { key: "inventory:read", label: "View Site Inventory & Stock" },
      { key: "inventory:consume", label: "Record Material Consumption" },
    ],
  },
  {
    group: "BOQ & Contractor Billing",
    items: [
      { key: "boq:read", label: "View BOQ vs Actual Reports" },
      { key: "boq:write", label: "Create & Revise Approved BOQ" },
      { key: "contractor:read", label: "View Contractors, Work Orders & Bills" },
      { key: "contractor:write", label: "Create Contractors & Work Orders" },
      { key: "measurement:create", label: "Submit Site Measurements (MB)" },
      { key: "billing:generate", label: "Generate Contractor RA Bills" },
      { key: "billing:approve", label: "Approve & Mark Bills Paid" },
    ],
  },
  {
    group: "Tender & BG/EMD",
    items: [
      { key: "tender:read", label: "View Tenders & BG/EMD Register" },
      { key: "tender:write", label: "Create Tenders & Add BG/EMD" },
      { key: "tender:verify", label: "Upload & Verify Checklist Docs" },
    ],
  },
  {
    group: "Staff GPS, Labour & DPR",
    items: [
      { key: "attendance:self", label: "Self GPS Punch-In / Punch-Out" },
      { key: "attendance:read_all", label: "View All Staff GPS & HR Reports" },
      { key: "attendance:manage", label: "Regularize / Manage Staff Attendance" },
      { key: "labour:read", label: "View Labour Muster & Summaries" },
      { key: "labour:mark", label: "Mark Daily Labour Attendance" },
      { key: "dpr:read", label: "View Site DPR Feed & History" },
      { key: "dpr:submit", label: "Submit Daily Progress Reports" },
      { key: "dpr:approve", label: "Approve / Return Site DPRs" },
    ],
  },
];

export const ROLE_PERMISSIONS: Record<BuiltinUserRole, readonly Permission[]> = {
  ADMIN: PERMISSIONS,
  PROJECT_MANAGER: [
    "sites:read",
    "sites:write",
    "users:read",
    "roles:read",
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
    "contractor:write",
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
    "roles:read",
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

export const BUILTIN_ROLE_DESCRIPTIONS: Record<
  BuiltinUserRole,
  { name: string; description: string }
> = {
  ADMIN: {
    name: "Director / Super Admin",
    description: "Unrestricted Head Office control across all sites, finance, HR, tenders, and Role Master.",
  },
  PROJECT_MANAGER: {
    name: "Project Manager",
    description: "Site execution oversight, BOQ management, DPR approvals, and contractor billing clearance.",
  },
  ACCOUNTS: {
    name: "Accounts & Finance Head",
    description: "Purchase verification (4-register sync), GST Register, Accounts Ledger, and RA Bill payments.",
  },
  PURCHASE_MANAGER: {
    name: "Procurement & Store Head",
    description: "Vendor management, material procurement, purchase approvals, and site stock monitoring.",
  },
  SITE_ENGINEER: {
    name: "Site Engineer",
    description: "On-site measurements, DPRs, daily material consumption, challan uploads, and GPS check-in.",
  },
  SUPERVISOR: {
    name: "Site Supervisor",
    description: "Daily labour muster roll, DPR assistance, site stock issue, and GPS shift attendance.",
  },
  HR_MANAGER: {
    name: "HR & Workforce Manager",
    description: "User onboarding, attendance regularization, working-hour GPS audit, and HR reports.",
  },
  TENDER_EXECUTIVE: {
    name: "Tender & Bidding Executive",
    description: "Tender document checklists, missing document tracking, and BG/EMD expiry management.",
  },
};

export function hasPermission(
  roleOrPermissions: string | readonly Permission[],
  permission: Permission,
): boolean {
  if (Array.isArray(roleOrPermissions)) {
    return roleOrPermissions.includes(permission);
  }
  const builtIn = ROLE_PERMISSIONS[roleOrPermissions as BuiltinUserRole];
  return builtIn ? builtIn.includes(permission) : false;
}

export function canAccessSite(
  user: {
    role: UserRole;
    assignedSiteIds: string[];
    permissions?: readonly Permission[];
  },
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
    return (
      user.role === "PROJECT_MANAGER" ||
      (user.permissions?.includes("sites:write") ?? false)
    );
  }
  return user.assignedSiteIds.includes(siteId);
}
