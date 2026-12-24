import React, { useEffect, useState } from "react";
import {
  ClipboardList,
  Database,
  Edit3,
  Hammer,
  HardHat,
  Package,
  Plus,
  Ruler,
  Trash2,
  Truck,
} from "lucide-react";
import type {
  Contractor,
  LabourTradeMaster,
  MachineryMaster,
  MaterialMaster,
  Site,
  UnitMaster,
  WorkActivityMaster,
  WorkerMaster,
} from "@erp/shared";
import { apiRequest, formatInr } from "../api";
import { Modal, PageHeader, StatusBadge } from "../components/UiKit";

type MasterTab =
  | "materials"
  | "units"
  | "trades"
  | "workers"
  | "machinery"
  | "activities";

interface MastersBundle {
  units: UnitMaster[];
  materials: MaterialMaster[];
  trades: LabourTradeMaster[];
  workers: WorkerMaster[];
  machinery: MachineryMaster[];
  activities: WorkActivityMaster[];
  contractors: Contractor[];
  sites: Site[];
}

export function MasterTablesPage({
  sites,
  quickAction,
}: {
  sites: Site[];
  quickAction?: { tab: string; modal: string; nonce: number } | null;
}) {
  const [subTab, setSubTab] = useState<MasterTab>("materials");
  const [data, setData] = useState<MastersBundle>({
    units: [],
    materials: [],
    trades: [],
    workers: [],
    machinery: [],
    activities: [],
    contractors: [],
    sites: [],
  });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Forms per tab
  const [matForm, setMatForm] = useState({
    materialCode: "",
    name: "",
    category: "Civil Structure",
    unit: "Bags",
    defaultRate: "400",
    gstRatePct: "18",
    hsnCode: "",
  });

  const [unitForm, setUnitForm] = useState({
    code: "",
    name: "",
  });

  const [tradeForm, setTradeForm] = useState({
    code: "",
    name: "",
    defaultDailyWage: "800",
    overtimeMultiplier: "1",
  });

  const [workerForm, setWorkerForm] = useState({
    workerCode: "",
    name: "",
    tradeCode: "MASON",
    contractorId: "",
    siteId: sites[0]?.id ?? "",
    phone: "+91 ",
    dailyWage: "850",
  });

  const [machForm, setMachForm] = useState({
    equipmentCode: "",
    name: "",
    category: "Concreting",
    ownership: "OWNED" as "OWNED" | "RENTED",
    dailyRate: "1500",
    siteId: sites[0]?.id ?? "",
    status: "OPERATIONAL" as "OPERATIONAL" | "MAINTENANCE" | "IDLE",
  });

  const [actForm, setActForm] = useState({
    code: "",
    name: "",
    defaultUnit: "Sq.m",
    category: "Civil Structure",
  });

  async function loadAll() {
    setErr("");
    try {
      const res = await apiRequest<MastersBundle>("/api/masters/all");
      setData(res);
      if (!workerForm.contractorId && res.contractors[0]) {
        setWorkerForm((prev) => ({
          ...prev,
          contractorId: res.contractors[0].id,
        }));
      }
      if (!workerForm.siteId && (res.sites[0] || sites[0])) {
        const defaultSite = res.sites[0]?.id || sites[0]?.id || "";
        setWorkerForm((prev) => ({ ...prev, siteId: defaultSite }));
        setMachForm((prev) => ({ ...prev, siteId: defaultSite }));
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load master tables");
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (quickAction?.tab === "masters") {
      openAddModal();
    }
  }, [quickAction?.nonce]);

  function openAddModal() {
    setEditingId(null);
    setMsg("");
    setErr("");
    if (subTab === "materials") {
      setMatForm({
        materialCode: `MAT-${String(data.materials.length + 101)}`,
        name: "",
        category: "Civil Structure",
        unit: data.units[0]?.code || "Bags",
        defaultRate: "400",
        gstRatePct: "18",
        hsnCode: "",
      });
    } else if (subTab === "units") {
      setUnitForm({ code: "", name: "" });
    } else if (subTab === "trades") {
      setTradeForm({
        code: "",
        name: "",
        defaultDailyWage: "800",
        overtimeMultiplier: "1",
      });
    } else if (subTab === "workers") {
      const defaultTrade = data.trades[0];
      setWorkerForm({
        workerCode: `WRK-${String(101 + data.workers.length)}`,
        name: "",
        tradeCode: defaultTrade?.code || "MASON",
        contractorId: data.contractors[0]?.id || "",
        siteId: data.sites[0]?.id || sites[0]?.id || "",
        phone: "+91 ",
        dailyWage: String(defaultTrade?.defaultDailyWage || 850),
      });
    } else if (subTab === "machinery") {
      setMachForm({
        equipmentCode: `EQ-${String(101 + data.machinery.length)}`,
        name: "",
        category: "Concreting",
        ownership: "OWNED",
        dailyRate: "1500",
        siteId: data.sites[0]?.id || sites[0]?.id || "",
        status: "OPERATIONAL",
      });
    } else if (subTab === "activities") {
      setActForm({
        code: `ACT-${String(101 + data.activities.length)}`,
        name: "",
        defaultUnit: data.units[0]?.code || "Sq.m",
        category: "Civil Structure",
      });
    }
    setShowModal(true);
  }

  function openEditModal(record: unknown) {
    setMsg("");
    setErr("");
    if (subTab === "materials") {
      const m = record as MaterialMaster;
      setEditingId(m.id);
      setMatForm({
        materialCode: m.materialCode,
        name: m.name,
        category: m.category,
        unit: m.unit,
        defaultRate: String(m.defaultRate),
        gstRatePct: String(m.gstRatePct),
        hsnCode: m.hsnCode || "",
      });
    } else if (subTab === "units") {
      const u = record as UnitMaster;
      setEditingId(u.id);
      setUnitForm({ code: u.code, name: u.name });
    } else if (subTab === "trades") {
      const t = record as LabourTradeMaster;
      setEditingId(t.id);
      setTradeForm({
        code: t.code,
        name: t.name,
        defaultDailyWage: String(t.defaultDailyWage),
        overtimeMultiplier: String(t.overtimeMultiplier),
      });
    } else if (subTab === "workers") {
      const w = record as WorkerMaster;
      setEditingId(w.id);
      setWorkerForm({
        workerCode: w.workerCode,
        name: w.name,
        tradeCode: w.tradeCode,
        contractorId: w.contractorId || "",
        siteId: w.siteId || "",
        phone: w.phone || "",
        dailyWage: String(w.dailyWage),
      });
    } else if (subTab === "machinery") {
      const eq = record as MachineryMaster;
      setEditingId(eq.id);
      setMachForm({
        equipmentCode: eq.equipmentCode,
        name: eq.name,
        category: eq.category,
        ownership: eq.ownership,
        dailyRate: String(eq.dailyRate),
        siteId: eq.siteId || "",
        status: eq.status,
      });
    } else if (subTab === "activities") {
      const a = record as WorkActivityMaster;
      setEditingId(a.id);
      setActForm({
        code: a.code,
        name: a.name,
        defaultUnit: a.defaultUnit,
        category: a.category,
      });
    }
    setShowModal(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");

    let endpoint = "";
    let body: Record<string, unknown> = {};

    if (subTab === "materials") {
      endpoint = "/api/masters/materials";
      body = {
        ...matForm,
        defaultRate: Number(matForm.defaultRate || 0),
        gstRatePct: Number(matForm.gstRatePct || 18),
      };
    } else if (subTab === "units") {
      endpoint = "/api/masters/units";
      body = unitForm;
    } else if (subTab === "trades") {
      endpoint = "/api/masters/trades";
      body = {
        ...tradeForm,
        defaultDailyWage: Number(tradeForm.defaultDailyWage || 0),
        overtimeMultiplier: Number(tradeForm.overtimeMultiplier || 1),
      };
    } else if (subTab === "workers") {
      endpoint = "/api/masters/workers";
      body = {
        ...workerForm,
        dailyWage: Number(workerForm.dailyWage || 0),
      };
    } else if (subTab === "machinery") {
      endpoint = "/api/masters/machinery";
      body = {
        ...machForm,
        dailyRate: Number(machForm.dailyRate || 0),
      };
    } else if (subTab === "activities") {
      endpoint = "/api/masters/activities";
      body = actForm;
    }

    try {
      if (editingId) {
        await apiRequest(`${endpoint}/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        setMsg("Master record updated and synced across dropdown references.");
      } else {
        await apiRequest(endpoint, {
          method: "POST",
          body: JSON.stringify(body),
        });
        setMsg("New master record added and available in dropdowns.");
      }
      setShowModal(false);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to save master record");
    }
  }

  async function handleDelete(tab: MasterTab, id: string, label: string) {
    setErr("");
    setMsg("");
    try {
      await apiRequest(`/api/masters/${tab}/${id}`, { method: "DELETE" });
      setMsg(`Deleted '${label}' from ${tab} master.`);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Delete failed");
    }
  }

  const tabs: Array<{
    id: MasterTab;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "materials", label: "Material Master", count: data.materials.length, icon: Package },
    { id: "units", label: "Unit (UOM) Master", count: data.units.length, icon: Ruler },
    { id: "trades", label: "Labour Trade Master", count: data.trades.length, icon: Hammer },
    { id: "workers", label: "Worker Master", count: data.workers.length, icon: HardHat },
    { id: "machinery", label: "Machinery Master", count: data.machinery.length, icon: Truck },
    { id: "activities", label: "Work Activity Master", count: data.activities.length, icon: ClipboardList },
  ];

  const modalTitles: Record<MasterTab, string> = {
    materials: editingId ? "Edit Material Master" : "Add Material Master",
    units: editingId ? "Edit Unit (UOM)" : "Add Unit (UOM)",
    trades: editingId ? "Edit Labour Trade" : "Add Labour Trade",
    workers: editingId ? "Edit Worker Profile" : "Add Worker to Master",
    machinery: editingId ? "Edit Equipment / Machinery" : "Add Machinery Master",
    activities: editingId ? "Edit Work Activity" : "Add Work Activity Master",
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Master Tables Hub (Central Reference Directory)"
        subtitle="Manage reusable Master Catalogs that populate dropdowns in Purchase, BOQ, Contractor Billing, Labour Muster & DPR."
        actions={
          <button
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-sm hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" /> Add {tabs.find((t) => t.id === subTab)?.label}
          </button>
        }
      />

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-800">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-medium text-red-700">
          {err}
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                active
                  ? "bg-slate-900 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  active ? "bg-amber-500 text-slate-950" : "bg-slate-100 text-slate-600"
                }`}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Material Master */}
      {subTab === "materials" && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Material Name</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">UOM</th>
                <th className="px-4 py-3 text-right">Default Rate</th>
                <th className="px-4 py-3 text-right">GST %</th>
                <th className="px-4 py-3">HSN</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.materials.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3 font-mono text-xs font-bold">{m.materialCode}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{m.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{m.category}</td>
                  <td className="px-4 py-3 font-semibold">{m.unit}</td>
                  <td className="px-4 py-3 text-right">{formatInr(m.defaultRate)}</td>
                  <td className="px-4 py-3 text-right">{m.gstRatePct}%</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{m.hsnCode || "—"}</td>
                  <td className="px-4 py-3 text-right space-x-1.5">
                    <button
                      onClick={() => openEditModal(m)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
                    >
                      <Edit3 className="h-3 w-3" /> Edit
                    </button>
                    <button
                      onClick={() => handleDelete("materials", m.id, m.name)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Unit Master */}
      {subTab === "units" && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Unit Code</th>
                <th className="px-4 py-3">Unit Description</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.units.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-mono font-bold text-slate-900">{u.code}</td>
                  <td className="px-4 py-3">{u.name}</td>
                  <td className="px-4 py-3 text-right space-x-1.5">
                    <button
                      onClick={() => openEditModal(u)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
                    >
                      <Edit3 className="h-3 w-3" /> Edit
                    </button>
                    <button
                      onClick={() => handleDelete("units", u.id, u.code)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Trade Master */}
      {subTab === "trades" && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Trade Code</th>
                <th className="px-4 py-3">Trade Display Name</th>
                <th className="px-4 py-3 text-right">Standard Daily Wage</th>
                <th className="px-4 py-3 text-right">OT Multiplier</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.trades.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3 font-mono text-xs font-bold">{t.code}</td>
                  <td className="px-4 py-3 font-semibold">{t.name}</td>
                  <td className="px-4 py-3 text-right font-bold">{formatInr(t.defaultDailyWage)}</td>
                  <td className="px-4 py-3 text-right">{t.overtimeMultiplier}x</td>
                  <td className="px-4 py-3 text-right space-x-1.5">
                    <button
                      onClick={() => openEditModal(t)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
                    >
                      <Edit3 className="h-3 w-3" /> Edit
                    </button>
                    <button
                      onClick={() => handleDelete("trades", t.id, t.name)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Worker Master */}
      {subTab === "workers" && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Worker Code</th>
                <th className="px-4 py-3">Full Name</th>
                <th className="px-4 py-3">Trade</th>
                <th className="px-4 py-3">Assigned Site</th>
                <th className="px-4 py-3">Contractor</th>
                <th className="px-4 py-3 text-right">Daily Wage</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.workers.map((w) => {
                const siteName =
                  sites.find((s) => s.id === w.siteId)?.name ||
                  data.sites.find((s) => s.id === w.siteId)?.name ||
                  "—";
                const ctrName =
                  data.contractors.find((c) => c.id === w.contractorId)?.name || "Direct Roll";
                return (
                  <tr key={w.id}>
                    <td className="px-4 py-3 font-mono text-xs font-bold">{w.workerCode}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {w.name}
                      <div className="text-xs font-normal text-slate-500">{w.phone}</div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-xs">{w.tradeCode}</td>
                    <td className="px-4 py-3 text-xs">{siteName}</td>
                    <td className="px-4 py-3 text-xs">{ctrName}</td>
                    <td className="px-4 py-3 text-right font-bold">{formatInr(w.dailyWage)}</td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      <button
                        onClick={() => openEditModal(w)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
                      >
                        <Edit3 className="h-3 w-3" /> Edit
                      </button>
                      <button
                        onClick={() => handleDelete("workers", w.id, w.name)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700"
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Machinery Master */}
      {subTab === "machinery" && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Eq. Code</th>
                <th className="px-4 py-3">Equipment / Plant Name</th>
                <th className="px-4 py-3">Category &amp; Ownership</th>
                <th className="px-4 py-3">Assigned Site</th>
                <th className="px-4 py-3 text-right">Daily Hire / Ops Rate</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.machinery.map((eq) => {
                const siteName =
                  sites.find((s) => s.id === eq.siteId)?.name ||
                  data.sites.find((s) => s.id === eq.siteId)?.name ||
                  "Pool";
                return (
                  <tr key={eq.id}>
                    <td className="px-4 py-3 font-mono text-xs font-bold">{eq.equipmentCode}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{eq.name}</td>
                    <td className="px-4 py-3 text-xs">
                      {eq.category} &middot; <strong>{eq.ownership}</strong>
                    </td>
                    <td className="px-4 py-3 text-xs">{siteName}</td>
                    <td className="px-4 py-3 text-right font-bold">{formatInr(eq.dailyRate)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={eq.status} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      <button
                        onClick={() => openEditModal(eq)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
                      >
                        <Edit3 className="h-3 w-3" /> Edit
                      </button>
                      <button
                        onClick={() => handleDelete("machinery", eq.id, eq.name)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700"
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Work Activity Master */}
      {subTab === "activities" && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Activity Code</th>
                <th className="px-4 py-3">Standard Work Description</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Default Unit</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.activities.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3 font-mono text-xs font-bold">{a.code}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{a.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{a.category}</td>
                  <td className="px-4 py-3 font-semibold">{a.defaultUnit}</td>
                  <td className="px-4 py-3 text-right space-x-1.5">
                    <button
                      onClick={() => openEditModal(a)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
                    >
                      <Edit3 className="h-3 w-3" /> Edit
                    </button>
                    <button
                      onClick={() => handleDelete("activities", a.id, a.name)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Dynamic Master Record Create / Edit Modal */}
      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title={modalTitles[subTab]}
        subtitle="Changes are immediately available across dropdowns in all ERP modules."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {subTab === "materials" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Material Code</label>
                  <input
                    value={matForm.materialCode}
                    onChange={(e) => setMatForm({ ...matForm, materialCode: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Category</label>
                  <input
                    value={matForm.category}
                    onChange={(e) => setMatForm({ ...matForm, category: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Material Name</label>
                <input
                  value={matForm.name}
                  onChange={(e) => setMatForm({ ...matForm, name: e.target.value })}
                  placeholder="e.g. Ultratech Ready Mix Concrete M30"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Unit (UOM)</label>
                  <select
                    value={matForm.unit}
                    onChange={(e) => setMatForm({ ...matForm, unit: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                  >
                    {data.units.map((u) => (
                      <option key={u.id} value={u.code}>
                        {u.code} ({u.name})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Default Rate</label>
                  <input
                    type="number"
                    value={matForm.defaultRate}
                    onChange={(e) => setMatForm({ ...matForm, defaultRate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">GST %</label>
                  <input
                    type="number"
                    value={matForm.gstRatePct}
                    onChange={(e) => setMatForm({ ...matForm, gstRatePct: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">HSN Code</label>
                  <input
                    value={matForm.hsnCode}
                    onChange={(e) => setMatForm({ ...matForm, hsnCode: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
            </>
          )}

          {subTab === "units" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Unit Code</label>
                <input
                  value={unitForm.code}
                  onChange={(e) => setUnitForm({ ...unitForm, code: e.target.value })}
                  placeholder="e.g. Rmt"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Unit Name</label>
                <input
                  value={unitForm.name}
                  onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })}
                  placeholder="e.g. Running Meter"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
            </div>
          )}

          {subTab === "trades" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Trade Code</label>
                <input
                  value={tradeForm.code}
                  onChange={(e) =>
                    setTradeForm({ ...tradeForm, code: e.target.value.toUpperCase() })
                  }
                  placeholder="e.g. TILE_FITTER"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Trade Display Name</label>
                <input
                  value={tradeForm.name}
                  onChange={(e) => setTradeForm({ ...tradeForm, name: e.target.value })}
                  placeholder="e.g. Ceramic Tile Fitter"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Default Daily Wage (INR)</label>
                <input
                  type="number"
                  value={tradeForm.defaultDailyWage}
                  onChange={(e) => setTradeForm({ ...tradeForm, defaultDailyWage: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Overtime Multiplier</label>
                <input
                  type="number"
                  step="0.1"
                  value={tradeForm.overtimeMultiplier}
                  onChange={(e) =>
                    setTradeForm({ ...tradeForm, overtimeMultiplier: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
            </div>
          )}

          {subTab === "workers" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Worker Code</label>
                <input
                  value={workerForm.workerCode}
                  onChange={(e) => setWorkerForm({ ...workerForm, workerCode: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Worker Name</label>
                <input
                  value={workerForm.name}
                  onChange={(e) => setWorkerForm({ ...workerForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Trade Master Reference</label>
                <select
                  value={workerForm.tradeCode}
                  onChange={(e) => {
                    const trade = data.trades.find((t) => t.code === e.target.value);
                    setWorkerForm({
                      ...workerForm,
                      tradeCode: e.target.value,
                      dailyWage: trade ? String(trade.defaultDailyWage) : workerForm.dailyWage,
                    });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {data.trades.map((t) => (
                    <option key={t.id} value={t.code}>
                      {t.name} ({t.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Assigned Site</label>
                <select
                  value={workerForm.siteId}
                  onChange={(e) => setWorkerForm({ ...workerForm, siteId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Contractor Agency</label>
                <select
                  value={workerForm.contractorId}
                  onChange={(e) => setWorkerForm({ ...workerForm, contractorId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Direct Company Roll</option>
                  {data.contractors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Daily Wage (INR)</label>
                <input
                  type="number"
                  value={workerForm.dailyWage}
                  onChange={(e) => setWorkerForm({ ...workerForm, dailyWage: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
            </div>
          )}

          {subTab === "machinery" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Equipment Code</label>
                <input
                  value={machForm.equipmentCode}
                  onChange={(e) => setMachForm({ ...machForm, equipmentCode: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Machine Name</label>
                <input
                  value={machForm.name}
                  onChange={(e) => setMachForm({ ...machForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Category</label>
                <input
                  value={machForm.category}
                  onChange={(e) => setMachForm({ ...machForm, category: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Assigned Site</label>
                <select
                  value={machForm.siteId}
                  onChange={(e) => setMachForm({ ...machForm, siteId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Central Plant Yard</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Ownership</label>
                <select
                  value={machForm.ownership}
                  onChange={(e) =>
                    setMachForm({ ...machForm, ownership: e.target.value as "OWNED" | "RENTED" })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="OWNED">Company Owned</option>
                  <option value="RENTED">Rented / Hired</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Daily Cost / Hire Rate</label>
                <input
                  type="number"
                  value={machForm.dailyRate}
                  onChange={(e) => setMachForm({ ...machForm, dailyRate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
            </div>
          )}

          {subTab === "activities" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Activity Code</label>
                <input
                  value={actForm.code}
                  onChange={(e) => setActForm({ ...actForm, code: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Default UOM</label>
                <select
                  value={actForm.defaultUnit}
                  onChange={(e) => setActForm({ ...actForm, defaultUnit: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {data.units.map((u) => (
                    <option key={u.id} value={u.code}>
                      {u.code} ({u.name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-semibold">Standard Activity Name</label>
                <input
                  value={actForm.name}
                  onChange={(e) => setActForm({ ...actForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-semibold">Work Category</label>
                <input
                  value={actForm.category}
                  onChange={(e) => setActForm({ ...actForm, category: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              <Database className="h-4 w-4" />
              {editingId ? "Update Master Record" : "Save Master Record"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
