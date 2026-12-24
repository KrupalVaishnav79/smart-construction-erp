import React, { useEffect, useState } from "react";
import {
  Activity,
  Bell,
  Building2,
  ChevronDown,
  ClipboardCheck,
  Database,
  FileSpreadsheet,
  HardHat,
  Layers,
  LayoutDashboard,
  LogOut,
  MapPin,
  Plus,
  Shield,
  ShoppingCart,
  Users,
  Zap,
} from "lucide-react";
import {
  hasPermission,
  type InternalNotification,
  type Permission,
  type Site,
  type User,
} from "@erp/shared";
import { apiRequest } from "./api";
import { DashboardPage } from "./pages/DashboardPage";
import { PurchasePage } from "./pages/PurchasePage";
import { BillingPage } from "./pages/BillingPage";
import { BoqPage } from "./pages/BoqPage";
import { TenderPage } from "./pages/TenderPage";
import { AttendancePage } from "./pages/AttendancePage";
import { DprLabourPage } from "./pages/DprLabourPage";
import { AdminSystemPage } from "./pages/AdminSystemPage";
import { RoleMasterPage } from "./pages/RoleMasterPage";
import { UserManagementPage } from "./pages/UserManagementPage";
import { SitesMasterPage } from "./pages/SitesMasterPage";
import { MasterTablesPage } from "./pages/MasterTablesPage";

const DEMO_ACCOUNTS = [
  { label: "Director / Admin", email: "admin@constructionerp.in" },
  { label: "Project Manager", email: "pm@constructionerp.in" },
  { label: "Accounts Head", email: "accounts@constructionerp.in" },
  { label: "Purchase Mgr", email: "purchase@constructionerp.in" },
  { label: "Site Engineer", email: "engineer@constructionerp.in" },
  { label: "Supervisor", email: "supervisor@constructionerp.in" },
  { label: "HR Manager", email: "hr@constructionerp.in" },
  { label: "Tender Exec", email: "tender@constructionerp.in" },
];

interface NavItem {
  id: string;
  label: string;
  section: string;
  icon: React.ComponentType<{ className?: string }>;
  requiredPermission?: Permission;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: "dashboard",
    label: "Executive Dashboard",
    section: "Overview",
    icon: LayoutDashboard,
  },
  {
    id: "purchase",
    label: "Purchase, GST & Ledger",
    section: "Procurement & Finance",
    icon: ShoppingCart,
    requiredPermission: "purchase:read",
  },
  {
    id: "billing",
    label: "Contractor Billing (RA)",
    section: "Procurement & Finance",
    icon: ClipboardCheck,
    requiredPermission: "contractor:read",
  },
  {
    id: "boq",
    label: "BOQ vs Material Control",
    section: "Engineering & Field",
    icon: Layers,
    requiredPermission: "boq:read",
  },
  {
    id: "dpr",
    label: "Labour Muster & DPR",
    section: "Engineering & Field",
    icon: HardHat,
    requiredPermission: "dpr:read",
  },
  {
    id: "tenders",
    label: "Tenders & BG / EMD",
    section: "Tenders & Workforce",
    icon: FileSpreadsheet,
    requiredPermission: "tender:read",
  },
  {
    id: "attendance",
    label: "Staff GPS & HR Reports",
    section: "Tenders & Workforce",
    icon: MapPin,
    requiredPermission: "attendance:self",
  },
  {
    id: "sites",
    label: "Project & Site Master",
    section: "Master & Governance",
    icon: Building2,
    requiredPermission: "sites:read",
  },
  {
    id: "masters",
    label: "Master Tables Hub",
    section: "Master & Governance",
    icon: Database,
    requiredPermission: "sites:read",
  },
  {
    id: "users",
    label: "User Management",
    section: "Master & Governance",
    icon: Users,
    requiredPermission: "users:read",
  },
  {
    id: "roles",
    label: "Role Master & Matrix",
    section: "Master & Governance",
    icon: Shield,
    requiredPermission: "roles:read",
  },
  {
    id: "admin",
    label: "Audit Logs & System",
    section: "Master & Governance",
    icon: Activity,
  },
];

export interface QuickActionSignal {
  tab: string;
  modal: string;
  nonce: number;
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [email, setEmail] = useState("admin@constructionerp.in");
  const [password, setPassword] = useState("Construction@2026");
  const [loginError, setLoginError] = useState("");

  const [activeTab, setActiveTab] = useState("dashboard");
  const [quickAction, setQuickAction] = useState<QuickActionSignal | null>(null);
  const [showQuickAddMenu, setShowQuickAddMenu] = useState(false);

  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState("ALL");
  const [notifications, setNotifications] = useState<
    Array<InternalNotification & { isRead?: boolean }>
  >([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [automationMsg, setAutomationMsg] = useState("");

  async function bootstrapSession() {
    try {
      const me = await apiRequest<{ user: User | null }>("/api/auth/session");
      if (me.user) {
        setUser(me.user);
        await loadHeaderData();
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setCheckingAuth(false);
    }
  }

  async function loadHeaderData() {
    const [sRes, nRes] = await Promise.all([
      apiRequest<{ sites: Site[] }>("/api/sites"),
      apiRequest<{
        notifications: Array<InternalNotification & { isRead?: boolean }>;
        unreadCount: number;
      }>("/api/notifications"),
    ]);
    setSites(sRes.sites);
    setNotifications(nRes.notifications);
    setUnreadCount(nRes.unreadCount);
  }

  useEffect(() => {
    bootstrapSession();
  }, []);

  function triggerQuickAdd(tab: string, modal = "create") {
    setActiveTab(tab);
    setQuickAction({ tab, modal, nonce: Date.now() });
    setShowQuickAddMenu(false);
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError("");
    try {
      const res = await apiRequest<{ token: string; user: User }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem("erp_token", res.token);
      setUser(res.user);
      setActiveTab("dashboard");
      await loadHeaderData();
    } catch (err: unknown) {
      setLoginError(err instanceof Error ? err.message : "Login failed");
    }
  }

  async function handleLogout() {
    await apiRequest("/api/auth/logout", { method: "POST" }).catch(() => {});
    localStorage.removeItem("erp_token");
    setUser(null);
  }

  async function handleRunAutomation() {
    setAutomationMsg("");
    try {
      const res = await apiRequest<{
        summary: { totalAlertsCreated: number };
      }>("/api/automation/run-checks", { method: "POST" });
      setAutomationMsg(
        `Automation scan complete: ${res.summary.totalAlertsCreated} new alert(s).`,
      );
      await loadHeaderData();
    } catch (err: unknown) {
      setAutomationMsg(err instanceof Error ? err.message : "Automation check skipped");
    }
  }

  async function handleMarkAllRead() {
    await apiRequest("/api/notifications/read-all", { method: "POST" });
    await loadHeaderData();
  }

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm font-medium text-slate-300">
        Initializing Smart Construction ERP Suite...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
        <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-800 bg-slate-900 shadow-2xl md:grid-cols-12">
          <div className="hidden flex-col justify-between bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/50 p-8 text-slate-200 md:col-span-6 md:flex">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-400">
                <Building2 className="h-3.5 w-3.5" /> ENTERPRISE CONSTRUCTION ERP
              </div>
              <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white">
                Smart Construction OS
              </h1>
              <p className="mt-2 text-sm text-slate-400">
                Centralized Head Office & Site Execution Platform covering Purchase 4-Register Sync, Contractor RA Billing, BOQ Control, Tenders & BG/EMD, GPS HR Attendance, Role Master & User Management.
              </p>
            </div>
            <div className="space-y-2 text-xs text-slate-400">
              <div>✓ Full Add / Edit / Delete CRUD across all Masters & Modules</div>
              <div>✓ Dynamic Role Master & Multi-Site Access Control</div>
              <div>✓ Zero External Financial/SMS APIs Required</div>
            </div>
          </div>

          <div className="p-8 text-slate-100 md:col-span-6">
            <h2 className="text-xl font-bold text-white">Sign In to ERP Portal</h2>
            <p className="mt-1 text-xs text-slate-400">
              Enter your Head Office or Site credentials
            </p>

            {loginError && (
              <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
                {loginError}
              </div>
            )}

            <form onSubmit={handleLogin} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
              >
                Sign In to ERP Portal
              </button>
            </form>

            <div className="mt-6 border-t border-slate-800 pt-4">
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Quick Role Demo Switcher
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword("Construction@2026");
                    }}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300 hover:border-amber-500 hover:text-white"
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const userPerms = user.permissions ?? [];
  const can = (p: Permission) =>
    hasPermission(userPerms.length > 0 ? userPerms : user.role, p);

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.requiredPermission || can(item.requiredPermission),
  );
  const sections = Array.from(new Set(visibleNav.map((n) => n.section)));

  const quickActionsList = [
    { label: "+ Purchase Invoice", tab: "purchase", modal: "purchase", perm: "purchase:create" as Permission },
    { label: "+ Supplier / Vendor", tab: "purchase", modal: "vendor", perm: "purchase:create" as Permission },
    { label: "+ Site Measurement", tab: "billing", modal: "measurement", perm: "measurement:create" as Permission },
    { label: "+ Contractor / Work Order", tab: "billing", modal: "contractor", perm: "contractor:write" as Permission },
    { label: "+ BOQ Item", tab: "boq", modal: "boq", perm: "boq:write" as Permission },
    { label: "+ Daily Labour Attendance", tab: "dpr", modal: "labour", perm: "labour:mark" as Permission },
    { label: "+ Daily Progress Report (DPR)", tab: "dpr", modal: "dpr", perm: "dpr:submit" as Permission },
    { label: "+ New Tender", tab: "tenders", modal: "tender", perm: "tender:write" as Permission },
    { label: "+ Manual Staff Attendance", tab: "attendance", modal: "manual", perm: "attendance:manage" as Permission },
    { label: "+ Construction Site", tab: "sites", modal: "create", perm: "sites:write" as Permission },
    { label: "+ Master Record (Catalog / UOM / Trade)", tab: "masters", modal: "create", perm: "sites:write" as Permission },
    { label: "+ Onboard Staff User", tab: "users", modal: "create", perm: "users:write" as Permission },
    { label: "+ Custom Role", tab: "roles", modal: "create", perm: "roles:write" as Permission },
  ].filter((q) => can(q.perm));

  return (
    <div className="flex min-h-screen bg-slate-100">
      {/* Enterprise Sidebar */}
      <aside className="no-print hidden w-68 shrink-0 flex-col bg-slate-950 text-slate-200 md:flex">
        <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-4">
          <div className="rounded-xl bg-amber-500 p-2 text-slate-950">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-extrabold tracking-tight text-white">
              Smart Construction ERP
            </div>
            <div className="text-[11px] text-amber-400">
              Enterprise Suite v2.1
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {sections.map((section) => (
            <div key={section}>
              <div className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                {section}
              </div>
              <div className="space-y-1">
                {visibleNav
                  .filter((i) => i.section === section)
                  .map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => setActiveTab(item.id)}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                          active
                            ? "bg-amber-500 text-slate-950 shadow-sm"
                            : "text-slate-300 hover:bg-slate-900 hover:text-white"
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-800 p-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-500/20 text-xs font-bold text-amber-400">
              {user.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold text-white">{user.name}</div>
              <div className="truncate font-mono text-[10px] text-amber-400">
                {user.role} · {user.employeeCode}
              </div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="no-print sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by Project Site"
              value={selectedSiteId}
              onChange={(e) => setSelectedSiteId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800"
            >
              <option value="ALL">All Construction Sites ({sites.length})</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>

            {can("automation:run") && (
              <button
                onClick={handleRunAutomation}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                <Zap className="h-3.5 w-3.5" /> Run Automation Rules
              </button>
            )}
            {automationMsg && (
              <span className="text-xs font-semibold text-emerald-700">
                {automationMsg}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {/* Global + Quick Add Menu */}
            {quickActionsList.length > 0 && (
              <div className="relative">
                <button
                  onClick={() => setShowQuickAddMenu(!showQuickAddMenu)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-xs hover:bg-amber-400"
                >
                  <Plus className="h-3.5 w-3.5" /> Quick Add
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
                {showQuickAddMenu && (
                  <div className="absolute right-0 z-40 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl">
                    <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Create New Entry Anywhere
                    </div>
                    {quickActionsList.map((item) => (
                      <button
                        key={item.label}
                        onClick={() => triggerQuickAdd(item.tab, item.modal)}
                        className="flex w-full items-center rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-amber-50 hover:text-slate-950"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <select
              value={activeTab}
              onChange={(e) => setActiveTab(e.target.value)}
              className="rounded-lg border border-slate-300 px-2 py-1 text-xs md:hidden"
            >
              {visibleNav.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>

            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative rounded-xl border border-slate-200 p-2 text-slate-700 hover:bg-slate-50"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 z-40 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xl">
                  <div className="mb-2 flex items-center justify-between border-b pb-2">
                    <span className="text-xs font-bold uppercase text-slate-600">
                      Internal Notifications
                    </span>
                    <button
                      onClick={handleMarkAllRead}
                      className="text-xs font-semibold text-blue-600 hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 space-y-2 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="text-xs text-slate-500">No alerts.</div>
                    ) : (
                      notifications.slice(0, 15).map((n) => (
                        <div
                          key={n.id}
                          className={`rounded-xl border p-2.5 text-xs ${
                            n.severity === "CRITICAL"
                              ? "border-red-200 bg-red-50"
                              : n.severity === "WARNING"
                                ? "border-amber-200 bg-amber-50"
                                : "border-slate-100 bg-slate-50"
                          }`}
                        >
                          <div className="font-bold text-slate-900">{n.title}</div>
                          <div className="mt-0.5 text-slate-600">{n.message}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-5 md:p-7">
          {activeTab === "dashboard" && (
            <DashboardPage
              siteId={selectedSiteId}
              onNavigate={setActiveTab}
              onQuickAction={triggerQuickAdd}
            />
          )}
          {activeTab === "purchase" && (
            <PurchasePage
              siteId={selectedSiteId}
              sites={sites}
              quickAction={quickAction}
            />
          )}
          {activeTab === "billing" && (
            <BillingPage
              siteId={selectedSiteId}
              sites={sites}
              quickAction={quickAction}
            />
          )}
          {activeTab === "boq" && (
            <BoqPage
              siteId={selectedSiteId}
              sites={sites}
              quickAction={quickAction}
            />
          )}
          {activeTab === "tenders" && <TenderPage quickAction={quickAction} />}
          {activeTab === "attendance" && (
            <AttendancePage
              siteId={selectedSiteId}
              sites={sites}
              currentUserId={user.id}
              quickAction={quickAction}
            />
          )}
          {activeTab === "dpr" && (
            <DprLabourPage
              siteId={selectedSiteId}
              sites={sites}
              quickAction={quickAction}
            />
          )}
          {activeTab === "sites" && (
            <SitesMasterPage
              sites={sites}
              onSitesChanged={loadHeaderData}
              quickAction={quickAction}
            />
          )}
          {activeTab === "masters" && (
            <MasterTablesPage sites={sites} quickAction={quickAction} />
          )}
          {activeTab === "users" && (
            <UserManagementPage sites={sites} quickAction={quickAction} />
          )}
          {activeTab === "roles" && (
            <RoleMasterPage
              onPermissionsChanged={bootstrapSession}
              quickAction={quickAction}
            />
          )}
          {activeTab === "admin" && <AdminSystemPage />}
        </main>
      </div>
    </div>
  );
}
