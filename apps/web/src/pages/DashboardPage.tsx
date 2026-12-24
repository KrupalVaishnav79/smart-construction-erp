import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Check,
  ClipboardCheck,
  FileWarning,
  HardHat,
  IndianRupee,
  Sparkles,
  Users,
} from "lucide-react";
import type {
  ContractorBill,
  DprReport,
  InternalNotification,
  PurchaseEntry,
  Site,
} from "@erp/shared";
import { apiRequest, formatInr } from "../api";
import { PageHeader, StatusBadge } from "../components/UiKit";

interface DashboardResponse {
  summary: {
    activeSitesCount: number;
    totalPurchaseSpend: number;
    pendingPurchases: number;
    boqAlertsCount: number;
    boqExcessCount: number;
    totalContractorPayable: number;
    incompleteTenders: number;
    expiringBgEmd: number;
    staffCheckedInToday: number;
    labourCountToday: number;
    dprsSubmittedToday: number;
    pendingDprApprovals: number;
    unreadNotifications: number;
  };
  sites: Site[];
  siteAnalytics: Array<{
    siteId: string;
    siteCode: string;
    siteName: string;
    city: string;
    budgetAmount: number;
    purchaseSpend: number;
    contractorBilling: number;
    labourToday: number;
    boqAlerts: number;
  }>;
  labourByCategory: Array<{ category: string; count: number }>;
  pendingApprovals: {
    purchases: PurchaseEntry[];
    dprs: DprReport[];
    bills: ContractorBill[];
  };
  boqAlerts: Array<{
    id: string;
    siteId: string;
    materialName: string;
    unit: string;
    approvedQty: number;
    consumedQty: number;
    remainingBoqBalance: number;
    utilizationPct: number;
    status: "OK" | "WARNING" | "EXCEEDED";
  }>;
  recentDprs: DprReport[];
  recentNotifications: InternalNotification[];
}

export function DashboardPage({
  siteId,
  onNavigate,
  onQuickAction,
}: {
  siteId: string;
  onNavigate: (tab: string) => void;
  onQuickAction?: (tab: string, modal?: string) => void;
}) {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [error, setError] = useState("");
  const [actionMsg, setActionMsg] = useState("");

  async function loadDashboard() {
    setError("");
    try {
      const res = await apiRequest<DashboardResponse>(
        `/api/dashboard?siteId=${siteId}`,
      );
      setData(res);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load dashboard");
    }
  }

  useEffect(() => {
    loadDashboard();
  }, [siteId]);

  async function quickPostPurchase(id: string) {
    setActionMsg("");
    try {
      await apiRequest(`/api/purchases/${id}/post`, { method: "POST" });
      setActionMsg("Purchase posted & synced across all 4 registers.");
      await loadDashboard();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to post purchase");
    }
  }

  async function quickApproveDpr(id: string) {
    setActionMsg("");
    try {
      await apiRequest(`/api/dprs/${id}/review`, {
        method: "POST",
        body: JSON.stringify({ status: "APPROVED" }),
      });
      setActionMsg("DPR approved by Head Office.");
      await loadDashboard();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to approve DPR");
    }
  }

  async function quickApproveBill(id: string) {
    setActionMsg("");
    try {
      await apiRequest(`/api/bills/${id}/approve`, { method: "POST" });
      setActionMsg("Contractor RA Bill approved.");
      await loadDashboard();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to approve bill");
    }
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {error}
      </div>
    );
  }
  if (!data) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Loading Head Office Executive Command Center...
      </div>
    );
  }

  const { summary, siteAnalytics, labourByCategory, pendingApprovals } = data;
  const maxSpend = Math.max(
    1,
    ...siteAnalytics.map((s) => s.purchaseSpend + s.contractorBilling),
  );
  const maxLabour = Math.max(1, ...labourByCategory.map((l) => l.count));

  const cards = [
    {
      label: "Active Project Sites",
      value: summary.activeSitesCount,
      sub: `${summary.staffCheckedInToday} staff GPS checked in today`,
      icon: Building2,
      color: "bg-blue-50 text-blue-700",
      tab: "sites",
    },
    {
      label: "Posted Purchase Spend",
      value: formatInr(summary.totalPurchaseSpend),
      sub: `${summary.pendingPurchases} awaiting verification`,
      icon: IndianRupee,
      color: "bg-emerald-50 text-emerald-700",
      tab: "purchase",
    },
    {
      label: "Contractor Payable",
      value: formatInr(summary.totalContractorPayable),
      sub: "Unpaid RA Bills (Net Payable)",
      icon: ClipboardCheck,
      color: "bg-amber-50 text-amber-700",
      tab: "billing",
    },
    {
      label: "BOQ Consumption Alerts",
      value: summary.boqAlertsCount,
      sub: `${summary.boqExcessCount} exceeded approved BOQ`,
      icon: AlertTriangle,
      color:
        summary.boqExcessCount > 0
          ? "bg-red-50 text-red-700"
          : "bg-amber-50 text-amber-700",
      tab: "boq",
    },
    {
      label: "Tenders & BG/EMD",
      value: `${summary.incompleteTenders} Incomplete`,
      sub: `${summary.expiringBgEmd} BG/EMD expiring <= 30d`,
      icon: FileWarning,
      color: "bg-orange-50 text-orange-700",
      tab: "tenders",
    },
    {
      label: "Field Workforce & DPR",
      value: `${summary.labourCountToday} Workers`,
      sub: `${summary.pendingDprApprovals} DPR awaiting HO approval`,
      icon: HardHat,
      color: "bg-indigo-50 text-indigo-700",
      tab: "dpr",
    },
  ];

  const totalPending =
    pendingApprovals.purchases.length +
    pendingApprovals.dprs.length +
    pendingApprovals.bills.length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Head Office Executive Command Center"
        subtitle="Real-time site spend, BOQ control, contractor billing, workforce deployment, and pending approvals across all sites."
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
            <Sparkles className="h-3.5 w-3.5" /> Phase 1 & 2 Deterministic Engine
          </span>
        }
      />

      {/* Quick Add Shortcuts Bar */}
      {onQuickAction && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs">
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-amber-900">
            Quick Add New Entry (Click to Create)
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              ["+ Purchase Invoice", "purchase", "purchase"],
              ["+ Site Measurement", "billing", "measurement"],
              ["+ BOQ Material", "boq", "boq"],
              ["+ Mark Labour", "dpr", "labour"],
              ["+ Submit DPR", "dpr", "dpr"],
              ["+ New Tender", "tenders", "tender"],
              ["+ Construction Site", "sites", "create"],
              ["+ Onboard User", "users", "create"],
              ["+ Custom Role", "roles", "create"],
            ].map(([label, tab, modal]) => (
              <button
                key={label}
                onClick={() => onQuickAction(tab, modal)}
                className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-xs transition hover:bg-slate-950 hover:text-amber-400"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {actionMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">
          {actionMsg}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.label}
              onClick={() => onNavigate(c.tab)}
              className="group flex items-start justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-amber-400 hover:shadow-md"
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {c.label}
                </div>
                <div className="mt-1.5 text-2xl font-extrabold text-slate-900 group-hover:text-amber-700">
                  {c.value}
                </div>
                <div className="mt-1 text-xs text-slate-500">{c.sub}</div>
              </div>
              <div className={`rounded-xl p-3 ${c.color}`}>
                <Icon className="h-5 w-5" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Analytics Row: Site Spend Chart + Workforce Distribution */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-amber-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Site-wise Material Spend & Contractor Billing
              </h3>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" /> Purchases
              </span>
              <span className="inline-flex items-center gap-1 text-amber-700">
                <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" /> Contractor Bills
              </span>
            </div>
          </div>
          <div className="space-y-4">
            {siteAnalytics.map((s) => {
              const purPct = Math.round((s.purchaseSpend / maxSpend) * 100);
              const billPct = Math.round((s.contractorBilling / maxSpend) * 100);
              return (
                <div key={s.siteId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">
                      {s.siteCode} · {s.siteName}
                    </span>
                    <span className="text-slate-600">
                      {formatInr(s.purchaseSpend + s.contractorBilling)} total
                    </span>
                  </div>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="bg-emerald-500"
                      style={{ width: `${purPct}%` }}
                      title={`Purchases: ${formatInr(s.purchaseSpend)}`}
                    />
                    <div
                      className="bg-amber-500"
                      style={{ width: `${billPct}%` }}
                      title={`Contractor Bills: ${formatInr(s.contractorBilling)}`}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>Budget: {formatInr(s.budgetAmount)}</span>
                    <span>
                      {s.labourToday} workers today · {s.boqAlerts} BOQ alerts
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Today's Labour Deployment by Trade
              </h3>
            </div>
            <button
              onClick={() => onNavigate("dpr")}
              className="text-xs font-semibold text-amber-700 hover:underline"
            >
              Muster Roll
            </button>
          </div>
          {labourByCategory.length === 0 ? (
            <p className="text-xs text-slate-500">
              No labour attendance marked today yet.
            </p>
          ) : (
            <div className="space-y-3">
              {labourByCategory.map((item) => (
                <div key={item.category} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold text-slate-700">
                    <span>{item.category}</span>
                    <span>{item.count} workers</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-600"
                      style={{
                        width: `${Math.round((item.count / maxLabour) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Action Center & BOQ Alerts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Head Office Pending Approvals ({totalPending})
            </h3>
          </div>
          {totalPending === 0 ? (
            <p className="text-sm text-slate-500">
              All purchases, contractor bills, and DPRs are cleared.
            </p>
          ) : (
            <div className="space-y-2.5">
              {pendingApprovals.purchases.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div>
                    <span className="font-bold text-amber-700">PURCHASE</span> ·{" "}
                    <strong>{p.invoiceNumber}</strong> ({p.vendorName}) —{" "}
                    {formatInr(p.grandTotal)}
                  </div>
                  <button
                    onClick={() => quickPostPurchase(p.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-700"
                  >
                    <Check className="h-3 w-3" /> Post & 4-Sync
                  </button>
                </div>
              ))}
              {pendingApprovals.bills.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div>
                    <span className="font-bold text-blue-700">RA BILL</span> ·{" "}
                    <strong>{b.billNumber}</strong> ({b.contractorName}) —{" "}
                    {formatInr(b.netPayable)}
                  </div>
                  <button
                    onClick={() => quickApproveBill(b.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 font-semibold text-white hover:bg-blue-700"
                  >
                    <Check className="h-3 w-3" /> Approve Bill
                  </button>
                </div>
              ))}
              {pendingApprovals.dprs.map((d) => (
                <div
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div>
                    <span className="font-bold text-indigo-700">DPR</span> ·{" "}
                    <strong>{d.siteName}</strong> ({d.reportDate})
                  </div>
                  <button
                    onClick={() => quickApproveDpr(d.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 font-semibold text-white hover:bg-indigo-700"
                  >
                    <Check className="h-3 w-3" /> Approve DPR
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* BOQ Excess Alerts */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              BOQ vs Actual Material Alerts
            </h3>
            <button
              onClick={() => onNavigate("boq")}
              className="text-xs font-semibold text-amber-700 hover:underline"
            >
              Open BOQ Control
            </button>
          </div>
          {data.boqAlerts.length === 0 ? (
            <p className="text-sm text-slate-500">
              All site materials are within BOQ limits.
            </p>
          ) : (
            <div className="space-y-3">
              {data.boqAlerts.map((b) => (
                <div
                  key={b.id}
                  className={`rounded-xl border p-3.5 ${
                    b.status === "EXCEEDED"
                      ? "border-red-200 bg-red-50"
                      : "border-amber-200 bg-amber-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      {b.materialName}
                    </span>
                    <StatusBadge
                      status={b.status}
                      label={`${b.status} (${b.utilizationPct}%)`}
                    />
                  </div>
                  <div className="mt-1.5 text-xs text-slate-700">
                    Consumed: <strong>{b.consumedQty} {b.unit}</strong> / Approved:{" "}
                    {b.approvedQty} {b.unit} · Remaining:{" "}
                    <strong className={b.remainingBoqBalance < 0 ? "text-red-700" : ""}>
                      {b.remainingBoqBalance} {b.unit}
                    </strong>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Site DPRs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            Recent Site Daily Progress Reports
          </h3>
          <button
            onClick={() => onNavigate("dpr")}
            className="text-xs font-semibold text-amber-700 hover:underline"
          >
            All DPRs
          </button>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {data.recentDprs.map((d) => (
            <div
              key={d.id}
              className="rounded-xl border border-slate-100 bg-slate-50 p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-slate-900">{d.siteName}</div>
                <StatusBadge status={d.status} />
              </div>
              <p className="mt-1 text-xs text-slate-600">{d.workSummary}</p>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  {d.reportDate} · {d.totalLabourCount} workers
                </span>
                <span>By {d.submittedByName}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
