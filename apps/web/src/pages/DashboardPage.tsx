import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Building2,
  ClipboardCheck,
  FileWarning,
  IndianRupee,
  HardHat,
  Sparkles,
  Users,
} from "lucide-react";
import type { DprReport, InternalNotification, Site } from "@erp/shared";
import { apiRequest, formatInr } from "../api";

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
}: {
  siteId: string;
  onNavigate: (tab: string) => void;
}) {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest<DashboardResponse>(`/api/dashboard?siteId=${siteId}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [siteId]);

  if (error) {
    return <div className="rounded-lg bg-red-50 p-4 text-red-700">{error}</div>;
  }
  if (!data) {
    return <div className="p-8 text-slate-500">Loading Head Office Command Center...</div>;
  }

  const { summary } = data;

  const cards = [
    {
      label: "Active Sites",
      value: summary.activeSitesCount,
      sub: `${summary.staffCheckedInToday} staff checked in today`,
      icon: Building2,
      color: "bg-blue-50 text-blue-700",
      tab: "admin",
    },
    {
      label: "Posted Purchases",
      value: formatInr(summary.totalPurchaseSpend),
      sub: `${summary.pendingPurchases} pending approval`,
      icon: IndianRupee,
      color: "bg-emerald-50 text-emerald-700",
      tab: "purchase",
    },
    {
      label: "Contractor Payable",
      value: formatInr(summary.totalContractorPayable),
      sub: "Generated & Approved RA Bills",
      icon: ClipboardCheck,
      color: "bg-amber-50 text-amber-700",
      tab: "billing",
    },
    {
      label: "BOQ Consumption Alerts",
      value: summary.boqAlertsCount,
      sub: `${summary.boqExcessCount} exceeded approved BOQ`,
      icon: AlertTriangle,
      color: summary.boqExcessCount > 0 ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700",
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
      label: "Site Labour & DPRs",
      value: `${summary.labourCountToday} Workers`,
      sub: `${summary.pendingDprApprovals} DPR awaiting HO review`,
      icon: HardHat,
      color: "bg-indigo-50 text-indigo-700",
      tab: "dpr",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Head Office Executive Dashboard
          </h2>
          <p className="text-sm text-slate-500">
            Centralized real-time status across Purchases, Billing, BOQ, Tenders, HR & Site DPRs (Zero AI / Zero External API Mode)
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
          <Sparkles className="h-3.5 w-3.5" />
          Phase 1 + Phase 2 Deterministic Automation Active
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.label}
              onClick={() => onNavigate(c.tab)}
              className="flex items-start justify-between rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-amber-400 hover:shadow"
            >
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {c.label}
                </div>
                <div className="mt-1.5 text-2xl font-bold text-slate-900">
                  {c.value}
                </div>
                <div className="mt-1 text-xs text-slate-500">{c.sub}</div>
              </div>
              <div className={`rounded-lg p-2.5 ${c.color}`}>
                <Icon className="h-5 w-5" />
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* BOQ Excess Alerts */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">
              BOQ vs Actual Material Alerts
            </h3>
            <button
              onClick={() => onNavigate("boq")}
              className="text-xs font-medium text-amber-700 hover:underline"
            >
              Open BOQ Control
            </button>
          </div>
          {data.boqAlerts.length === 0 ? (
            <p className="text-sm text-slate-500">All site materials are within BOQ limits.</p>
          ) : (
            <div className="space-y-3">
              {data.boqAlerts.map((b) => (
                <div
                  key={b.id}
                  className={`rounded-lg border p-3 ${
                    b.status === "EXCEEDED"
                      ? "border-red-200 bg-red-50"
                      : "border-amber-200 bg-amber-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-900">{b.materialName}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                        b.status === "EXCEEDED"
                          ? "bg-red-200 text-red-900"
                          : "bg-amber-200 text-amber-900"
                      }`}
                    >
                      {b.status} ({b.utilizationPct}%)
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-700">
                    Consumed: {b.consumedQty} {b.unit} / Approved: {b.approvedQty} {b.unit} · Remaining:{" "}
                    <strong>{b.remainingBoqBalance} {b.unit}</strong>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent DPR Feed */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">
              Latest Site Daily Progress Reports (DPR)
            </h3>
            <button
              onClick={() => onNavigate("dpr")}
              className="text-xs font-medium text-amber-700 hover:underline"
            >
              View All DPRs
            </button>
          </div>
          {data.recentDprs.length === 0 ? (
            <p className="text-sm text-slate-500">No DPRs submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {data.recentDprs.map((d) => (
                <div key={d.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <div className="flex items-center justify-between">
                    <div className="font-medium text-slate-900">{d.siteName}</div>
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      {d.reportDate} · {d.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{d.workSummary}</p>
                  <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" /> {d.totalLabourCount} workers
                    </span>
                    <span>By {d.submittedByName}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Active Sites Overview */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 font-semibold text-slate-900">Active Project Sites</h3>
        <div className="grid gap-3 md:grid-cols-3">
          {data.sites.map((s) => (
            <div key={s.id} className="rounded-lg border border-slate-200 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-semibold text-amber-700">
                  {s.code}
                </span>
                <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  {s.status}
                </span>
              </div>
              <div className="mt-1 font-semibold text-slate-900">{s.name}</div>
              <div className="text-xs text-slate-500">
                {s.city} · Client: {s.clientName}
              </div>
              <div className="mt-2 text-xs text-slate-600">
                Budget: <strong>{formatInr(s.budgetAmount)}</strong> · Geofence:{" "}
                {s.geofenceRadiusMeters}m
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
