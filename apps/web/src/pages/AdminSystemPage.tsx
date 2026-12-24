import React, { useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  Search,
  ShieldCheck,
} from "lucide-react";
import type { AuditLog } from "@erp/shared";
import { apiRequest } from "../api";
import { PageHeader } from "../components/UiKit";

interface SystemStatus {
  databaseMode: "sqlite" | "mongodb";
  externalApisUsed: {
    gstApi: boolean;
    eWayBillApi: boolean;
    bankApi: boolean;
    smsOrWhatsappApi: boolean;
  };
  phase3Ai: {
    phase1Complete: boolean;
    phase2Complete: boolean;
    aiEnabled: boolean;
    mode: string;
    note: string;
    modules: Array<{
      key: string;
      name: string;
      phase: string;
      status: string;
      description: string;
    }>;
  };
}

export function AdminSystemPage() {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [modFilter, setModFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  async function loadAll() {
    const params = new URLSearchParams();
    if (modFilter !== "ALL") params.set("module", modFilter);
    if (search.trim()) params.set("search", search.trim());

    const [sRes, aRes] = await Promise.all([
      apiRequest<SystemStatus>("/api/system/status"),
      apiRequest<{ logs: AuditLog[] }>(
        `/api/audit-logs?${params.toString()}`,
      ).catch(() => ({ logs: [] })),
    ]);
    setStatus(sRes);
    setLogs(aRes.logs);
  }

  useEffect(() => {
    loadAll();
  }, [modFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Architecture, Audit Trail & Phase 3 AI Readiness"
        subtitle="Centralized database health, compliance proof (Zero external APIs), full enterprise audit log, and optional Phase 3 AI modules."
      />

      {/* System Compliance & DB Card */}
      {status && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Database className="h-5 w-5 text-amber-600" /> Centralized Architecture & Compliance
            </div>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-700">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Active Database Mode:{" "}
                <strong className="uppercase">{status.databaseMode}</strong>
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                GST / E-Way Bill External API: <strong>Not Used (Internal Only)</strong>
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Bank API Integration: <strong>Not Used</strong>
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                SMS / WhatsApp API: <strong>Not Used (In-App Notifications)</strong>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Cpu className="h-5 w-5 text-indigo-600" /> Phase 3 AI Integration (Optional)
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                {status.phase3Ai.mode}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">{status.phase3Ai.note}</p>
            <div className="mt-3 space-y-1.5">
              {status.phase3Ai.modules.map((m) => (
                <div
                  key={m.key}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs"
                >
                  <span className="font-semibold text-slate-800">{m.name}</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {m.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Enterprise Audit Trail */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Activity className="h-4 w-4 text-amber-600" /> Enterprise Audit Trail ({logs.length})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && loadAll()}
                placeholder="Search user or action..."
                className="rounded-lg border border-slate-300 pl-8 pr-3 py-1 text-xs"
              />
            </div>
            <select
              value={modFilter}
              onChange={(e) => setModFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
            >
              <option value="ALL">All Modules</option>
              <option value="ROLE_MASTER">Role Master</option>
              <option value="USER_MANAGEMENT">User Management</option>
              <option value="SITE_MASTER">Site Master</option>
              <option value="PURCHASE">Purchase</option>
              <option value="BILLING">Contractor Billing</option>
              <option value="BOQ">BOQ</option>
              <option value="DPR">DPR</option>
              <option value="AUTOMATION">Automation</option>
            </select>
            <button
              onClick={loadAll}
              className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-semibold text-white"
            >
              Filter
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Timestamp</th>
                <th className="px-3 py-2.5">Actor</th>
                <th className="px-3 py-2.5">Module</th>
                <th className="px-3 py-2.5">Action</th>
                <th className="px-3 py-2.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2 font-mono text-slate-500">
                    {new Date(l.createdAt).toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-semibold text-slate-800">
                    {l.userName}
                  </td>
                  <td className="px-3 py-2 font-mono text-amber-700">{l.module}</td>
                  <td className="px-3 py-2 font-semibold">{l.action}</td>
                  <td className="px-3 py-2 text-slate-600">{l.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
