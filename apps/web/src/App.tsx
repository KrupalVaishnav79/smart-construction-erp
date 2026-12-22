import React, { useEffect, useState } from "react";
import {
  Bell,
  Building2,
  ClipboardCheck,
  FileSpreadsheet,
  HardHat,
  Layers,
  LayoutDashboard,
  LogOut,
  MapPin,
  Settings,
  ShoppingCart,
  Zap,
} from "lucide-react";
import type { InternalNotification, Site, User } from "@erp/shared";
import { apiRequest } from "./api";
import { DashboardPage } from "./pages/DashboardPage";
import { PurchasePage } from "./pages/PurchasePage";
import { BillingPage } from "./pages/BillingPage";
import { BoqPage } from "./pages/BoqPage";
import { TenderPage } from "./pages/TenderPage";
import { AttendancePage } from "./pages/AttendancePage";
import { DprLabourPage } from "./pages/DprLabourPage";
import { AdminSystemPage } from "./pages/AdminSystemPage";

const DEMO_ACCOUNTS = [
  { label: "Director / Admin", email: "admin@constructionerp.in" },
  { label: "Project Manager", email: "pm@constructionerp.in" },
  { label: "Accounts Head", email: "accounts@constructionerp.in" },
  { label: "Site Engineer", email: "engineer@constructionerp.in" },
  { label: "Tender Executive", email: "tender@constructionerp.in" },
  { label: "HR Manager", email: "hr@constructionerp.in" },
];

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [email, setEmail] = useState("admin@constructionerp.in");
  const [password, setPassword] = useState("Construction@2026");
  const [loginError, setLoginError] = useState("");

  const [activeTab, setActiveTab] = useState("dashboard");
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
        `Automation scan complete: ${res.summary.totalAlertsCreated} new alert(s) generated.`,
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
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-200">
        Initializing Smart Construction ERP...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-7 text-slate-100 shadow-2xl">
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-xl bg-amber-500 p-2.5 text-slate-950">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Smart Construction ERP</h1>
              <p className="text-xs text-slate-400">
                Head Office & Site Operations Portal
              </p>
            </div>
          </div>

          {loginError && (
            <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-amber-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              Sign In to ERP Portal
            </button>
          </form>

          <div className="mt-6 border-t border-slate-800 pt-4">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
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
                  className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:border-amber-500"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const navItems = [
    { id: "dashboard", label: "HO Dashboard", icon: LayoutDashboard },
    { id: "purchase", label: "1. Purchase & 4-Sync", icon: ShoppingCart },
    { id: "billing", label: "2. Contractor Billing", icon: ClipboardCheck },
    { id: "boq", label: "3. BOQ vs Actual", icon: Layers },
    { id: "tenders", label: "4. Tenders & BG/EMD", icon: FileSpreadsheet },
    { id: "attendance", label: "5. Staff GPS & HR", icon: MapPin },
    { id: "dpr", label: "6. Labour & DPR", icon: HardHat },
    { id: "admin", label: "System, Users & AI", icon: Settings },
  ];

  return (
    <div className="flex min-h-screen bg-slate-100">
      {/* Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 flex-col bg-slate-950 text-slate-200 md:flex">
        <div className="flex items-center gap-2.5 border-b border-slate-800 px-5 py-4">
          <div className="rounded-lg bg-amber-500 p-2 text-slate-950">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-white">Construction ERP</div>
            <div className="text-[11px] text-slate-400">Phase 1 & 2 Ready</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition ${
                  active
                    ? "bg-amber-500 text-slate-950 font-semibold"
                    : "text-slate-300 hover:bg-slate-900 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-4">
          <div className="text-xs font-semibold text-white">{user.name}</div>
          <div className="text-[11px] text-amber-400">{user.role}</div>
          <button
            onClick={handleLogout}
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 py-1.5 text-xs text-slate-300 hover:bg-slate-900"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex flex-1 flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by Project Site"
              value={selectedSiteId}
              onChange={(e) => setSelectedSiteId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-800"
            >
              <option value="ALL">All Construction Sites</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>

            <button
              onClick={handleRunAutomation}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              <Zap className="h-3.5 w-3.5" /> Run Automation Rules
            </button>
            {automationMsg && (
              <span className="text-xs font-medium text-emerald-700">
                {automationMsg}
              </span>
            )}
          </div>

          {/* Mobile Tabs fallback */}
          <div className="flex items-center gap-3">
            <select
              value={activeTab}
              onChange={(e) => setActiveTab(e.target.value)}
              className="rounded-lg border border-slate-300 px-2 py-1 text-xs md:hidden"
            >
              {navItems.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>

            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-xl z-40">
                  <div className="mb-2 flex items-center justify-between border-b pb-2">
                    <span className="text-xs font-bold uppercase text-slate-600">
                      Internal Notifications
                    </span>
                    <button
                      onClick={handleMarkAllRead}
                      className="text-xs text-blue-600 hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 space-y-2 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="text-xs text-slate-500">No alerts.</div>
                    ) : (
                      notifications.slice(0, 12).map((n) => (
                        <div
                          key={n.id}
                          className={`rounded-lg border p-2 text-xs ${
                            n.severity === "CRITICAL"
                              ? "border-red-200 bg-red-50"
                              : n.severity === "WARNING"
                                ? "border-amber-200 bg-amber-50"
                                : "border-slate-100 bg-slate-50"
                          }`}
                        >
                          <div className="font-semibold text-slate-900">{n.title}</div>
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

        {/* Active Module Content */}
        <main className="flex-1 p-5 md:p-7">
          {activeTab === "dashboard" && (
            <DashboardPage siteId={selectedSiteId} onNavigate={setActiveTab} />
          )}
          {activeTab === "purchase" && (
            <PurchasePage siteId={selectedSiteId} sites={sites} />
          )}
          {activeTab === "billing" && (
            <BillingPage siteId={selectedSiteId} sites={sites} />
          )}
          {activeTab === "boq" && (
            <BoqPage siteId={selectedSiteId} sites={sites} />
          )}
          {activeTab === "tenders" && <TenderPage />}
          {activeTab === "attendance" && (
            <AttendancePage
              siteId={selectedSiteId}
              sites={sites}
              currentUserId={user.id}
            />
          )}
          {activeTab === "dpr" && (
            <DprLabourPage siteId={selectedSiteId} sites={sites} />
          )}
          {activeTab === "admin" && (
            <AdminSystemPage sites={sites} onSitesUpdated={loadHeaderData} />
          )}
        </main>
      </div>
    </div>
  );
}
