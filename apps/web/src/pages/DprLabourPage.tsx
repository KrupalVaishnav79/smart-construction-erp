import React, { useEffect, useState } from "react";
import { Check, Edit3, FileUp, Plus, Printer, Trash2, X } from "lucide-react";
import {
  LABOUR_CATEGORIES,
  type BoqItem,
  type DprReport,
  type LabourAttendanceRecord,
  type LabourCategory,
  type LabourTradeMaster,
  type MachineryMaster,
  type Site,
  type UnitMaster,
  type WorkActivityMaster,
  type WorkerMaster,
} from "@erp/shared";
import { apiRequest, formatInr, uploadFileToErp } from "../api";
import { Modal, PageHeader, StatusBadge } from "../components/UiKit";
import { PrintableDprReport } from "../components/PrintDocuments";

export function DprLabourPage({
  siteId,
  sites,
  quickAction,
}: {
  siteId: string;
  sites: Site[];
  quickAction?: { tab: string; modal: string; nonce: number } | null;
}) {
  const [labour, setLabour] = useState<LabourAttendanceRecord[]>([]);
  const [summary, setSummary] = useState<{
    totalWorkers: number;
    totalWage: number;
    byCategory: Record<string, { count: number; totalWage: number }>;
  }>({ totalWorkers: 0, totalWage: 0, byCategory: {} });
  const [dprs, setDprs] = useState<DprReport[]>([]);
  const [boqItems, setBoqItems] = useState<BoqItem[]>([]);
  const [tradesMaster, setTradesMaster] = useState<LabourTradeMaster[]>([]);
  const [workersMaster, setWorkersMaster] = useState<WorkerMaster[]>([]);
  const [machineryMaster, setMachineryMaster] = useState<MachineryMaster[]>([]);
  const [activitiesMaster, setActivitiesMaster] = useState<WorkActivityMaster[]>([]);
  const [unitsMaster, setUnitsMaster] = useState<UnitMaster[]>([]);
  const [printDpr, setPrintDpr] = useState<DprReport | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Modals (Create & Edit)
  const [showLabourModal, setShowLabourModal] = useState(false);
  const [editingLabour, setEditingLabour] =
    useState<LabourAttendanceRecord | null>(null);
  const [showDprModal, setShowDprModal] = useState(false);
  const [editingDpr, setEditingDpr] = useState<DprReport | null>(null);

  // Mark labour form
  const [targetSiteId, setTargetSiteId] = useState(
    siteId !== "ALL" ? siteId : sites[0]?.id ?? "",
  );
  const [selectedWorkerId, setSelectedWorkerId] = useState("");
  const [workerName, setWorkerName] = useState("");
  const [category, setCategory] = useState<LabourCategory>("MASON");
  const [shift, setShift] = useState<"FULL_DAY" | "HALF_DAY" | "ABSENT">("FULL_DAY");
  const [dailyWage, setDailyWage] = useState("850");
  const [overtimeHours, setOvertimeHours] = useState("0");

  // DPR form
  const [workSummary, setWorkSummary] = useState("");
  const [weather, setWeather] = useState<"CLEAR" | "CLOUDY" | "RAINY">("CLEAR");
  const [activityName, setActivityName] = useState("M25 Grade RCC Slab Casting & Shuttering");
  const [locationArea, setLocationArea] = useState("Wing B");
  const [quantityDone, setQuantityDone] = useState("450");
  const [unit, setUnit] = useState("Sq.ft");
  const [dprBoqId, setDprBoqId] = useState("");
  const [dprMatQty, setDprMatQty] = useState("");
  const [selectedMachineryNames, setSelectedMachineryNames] = useState<string[]>([]);
  const [machineryInput, setMachineryInput] = useState("");
  const [hindrances, setHindrances] = useState("");
  const [photoFileIds, setPhotoFileIds] = useState<string[]>([]);

  async function loadAll() {
    setErr("");
    try {
      const today = new Date().toISOString().slice(0, 10);
      const [lRes, lsRes, dRes, bRes, mRes] = await Promise.all([
        apiRequest<{ records: LabourAttendanceRecord[] }>(
          `/api/labour?siteId=${siteId}&date=${today}`,
        ),
        apiRequest<typeof summary>(`/api/labour/summary?siteId=${siteId}&date=${today}`),
        apiRequest<{ dprs: DprReport[] }>(`/api/dprs?siteId=${siteId}`),
        apiRequest<{ items: BoqItem[] }>(`/api/boq?siteId=${siteId}`),
        apiRequest<{
          trades: LabourTradeMaster[];
          workers: WorkerMaster[];
          machinery: MachineryMaster[];
          activities: WorkActivityMaster[];
          units: UnitMaster[];
        }>("/api/masters/all").catch(() => ({
          trades: [],
          workers: [],
          machinery: [],
          activities: [],
          units: [],
        })),
      ]);
      setLabour(lRes.records);
      setSummary(lsRes);
      setDprs(dRes.dprs);
      setBoqItems(bRes.items);
      setTradesMaster(mRes.trades);
      setWorkersMaster(mRes.workers);
      setMachineryMaster(mRes.machinery);
      setActivitiesMaster(mRes.activities);
      setUnitsMaster(mRes.units);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load Labour & DPR");
    }
  }

  useEffect(() => {
    if (siteId !== "ALL") setTargetSiteId(siteId);
    else if (!targetSiteId && sites[0]) setTargetSiteId(sites[0].id);
    loadAll();
  }, [siteId, sites.length]);

  useEffect(() => {
    if (quickAction?.tab === "dpr") {
      if (quickAction.modal === "labour") {
        openNewLabour();
      } else {
        openNewDpr();
      }
    }
  }, [quickAction?.nonce]);

  function openNewLabour() {
    setEditingLabour(null);
    setSelectedWorkerId("");
    setWorkerName("");
    setCategory("MASON");
    setShift("FULL_DAY");
    setDailyWage("850");
    setOvertimeHours("0");
    setShowLabourModal(true);
  }

  function openEditLabour(l: LabourAttendanceRecord) {
    setEditingLabour(l);
    setTargetSiteId(l.siteId);
    setSelectedWorkerId("");
    setWorkerName(l.workerName);
    setCategory(l.category);
    setShift(l.shift);
    setDailyWage(String(l.dailyWage));
    setOvertimeHours(String(l.overtimeHours));
    setShowLabourModal(true);
  }

  function openNewDpr() {
    setEditingDpr(null);
    setWorkSummary("");
    setWeather("CLEAR");
    setSelectedMachineryNames(
      machineryMaster.slice(0, 2).map((eq) => eq.name),
    );
    setMachineryInput("");
    setHindrances("");
    setPhotoFileIds([]);
    setShowDprModal(true);
  }

  function openEditDpr(d: DprReport) {
    setEditingDpr(d);
    setTargetSiteId(d.siteId);
    setWorkSummary(d.workSummary);
    setWeather(d.weather === "EXTREME_HEAT" ? "CLEAR" : d.weather);
    setHindrances(d.hindrances ?? "");
    setShowDprModal(true);
  }

  async function handleSaveLabour(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      if (editingLabour) {
        await apiRequest(`/api/labour/${editingLabour.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            workerName,
            category,
            shift,
            overtimeHours: Number(overtimeHours || 0),
            dailyWage: Number(dailyWage),
          }),
        });
        setMsg(`Updated labour record for ${workerName}.`);
      } else {
        await apiRequest("/api/labour/mark", {
          method: "POST",
          body: JSON.stringify({
            siteId: targetSiteId || sites[0]?.id,
            entries: [
              {
                workerName,
                category,
                shift,
                overtimeHours: Number(overtimeHours || 0),
                dailyWage: Number(dailyWage),
              },
            ],
          }),
        });
        setMsg("Labour attendance marked & category summary updated.");
      }
      setShowLabourModal(false);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to save labour");
    }
  }

  async function handleDeleteLabour(l: LabourAttendanceRecord) {
    await apiRequest(`/api/labour/${l.id}`, { method: "DELETE" });
    setMsg(`Deleted labour record for ${l.workerName}.`);
    await loadAll();
  }

  async function handleDprPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await uploadFileToErp(file);
      setPhotoFileIds((prev) => [...prev, uploaded.id]);
    } catch (err: unknown) {
      setErr(err instanceof Error ? err.message : "Photo upload failed");
    }
  }

  async function handleSaveDpr(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const linkedBoq = boqItems.find((b) => b.id === dprBoqId);
    try {
      if (editingDpr) {
        await apiRequest(`/api/dprs/${editingDpr.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            weather,
            workSummary,
            hindrances: hindrances || undefined,
          }),
        });
        setMsg("DPR updated.");
      } else {
        const res = await apiRequest<{ dpr: DprReport }>("/api/dprs", {
          method: "POST",
          body: JSON.stringify({
            siteId: targetSiteId || sites[0]?.id,
            weather,
            workSummary,
            activities: [
              {
                activityName,
                locationArea,
                quantityDone: Number(quantityDone || 0),
                unit,
                progressPct: 80,
              },
            ],
            materialsUsed:
              linkedBoq && Number(dprMatQty) > 0
                ? [
                    {
                      boqItemId: linkedBoq.id,
                      materialName: linkedBoq.materialName,
                      qty: Number(dprMatQty),
                      unit: linkedBoq.unit,
                    },
                  ]
                : [],
            machineryUsed: Array.from(
              new Set([
                ...selectedMachineryNames,
                ...machineryInput
                  .split(",")
                  .map((x) => x.trim())
                  .filter(Boolean),
              ]),
            ),
            hindrances: hindrances || undefined,
            photoFileIds,
          }),
        });
        setMsg(
          `DPR submitted for ${res.dpr.siteName} (${res.dpr.totalLabourCount} deployed workers) — instantly visible at Head Office!`,
        );
      }
      setShowDprModal(false);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "DPR save failed");
    }
  }

  async function handleDeleteDpr(id: string) {
    await apiRequest(`/api/dprs/${id}`, { method: "DELETE" });
    setMsg("Deleted DPR entry.");
    await loadAll();
  }

  async function handleReviewDpr(id: string, status: "APPROVED" | "RETURNED") {
    try {
      await apiRequest(`/api/dprs/${id}/review`, {
        method: "POST",
        body: JSON.stringify({ status }),
      });
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "DPR review failed");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="6. Labour Attendance & Daily Progress Report (DPR)"
        subtitle="Add, edit, or delete category-wise labour muster entries and site DPRs with instant Head Office availability."
        actions={
          <>
            <button
              onClick={openNewLabour}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800"
            >
              <Plus className="h-4 w-4" /> Mark Labour
            </button>
            <button
              onClick={openNewDpr}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-sm hover:bg-amber-400"
            >
              <Plus className="h-4 w-4" /> Submit Site DPR
            </button>
          </>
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

      {/* Category-wise Labour Summary */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="mb-3 text-sm font-bold text-slate-900">
          Today's Labour Deployment ({summary.totalWorkers} Workers · Total Wages:{" "}
          {formatInr(summary.totalWage)})
        </h3>
        <div className="mb-4 flex flex-wrap gap-2">
          {Object.entries(summary.byCategory).map(([cat, info]) => (
            <div
              key={cat}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
            >
              <strong>{cat}:</strong> {info.count} ({formatInr(info.totalWage)})
            </div>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Worker</th>
                <th className="px-3 py-2.5">Category</th>
                <th className="px-3 py-2.5">Shift</th>
                <th className="px-3 py-2.5 text-right">OT Hrs</th>
                <th className="px-3 py-2.5 text-right">Total Wage</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {labour.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2.5 font-semibold">{l.workerName}</td>
                  <td className="px-3 py-2.5">{l.category}</td>
                  <td className="px-3 py-2.5">{l.shift}</td>
                  <td className="px-3 py-2.5 text-right">{l.overtimeHours}</td>
                  <td className="px-3 py-2.5 text-right font-bold">
                    {formatInr(l.totalWage)}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex gap-1.5">
                      <button
                        onClick={() => openEditLabour(l)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700"
                      >
                        <Edit3 className="h-3 w-3" /> Edit
                      </button>
                      <button
                        onClick={() => handleDeleteLabour(l)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700"
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* DPR History & HO Review */}
      <div className="space-y-3">
        {dprs.map((d) => (
          <div
            key={d.id}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-slate-900">
                  {d.siteName} — {d.reportDate}
                </div>
                <div className="text-xs text-slate-500">
                  Submitted by {d.submittedByName} · Weather: {d.weather} · Workers:{" "}
                  {d.totalLabourCount}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={d.status} />
                <button
                  onClick={() => setPrintDpr(d)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold"
                >
                  <Printer className="h-3 w-3" /> Print DPR
                </button>
                <button
                  onClick={() => openEditDpr(d)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold"
                >
                  <Edit3 className="h-3 w-3" /> Edit
                </button>
                <button
                  onClick={() => handleDeleteDpr(d.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700"
                >
                  <Trash2 className="h-3 w-3" /> Delete
                </button>
                {d.status === "SUBMITTED" && (
                  <>
                    <button
                      onClick={() => handleReviewDpr(d.id, "APPROVED")}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      <Check className="h-3 w-3" /> Approve
                    </button>
                    <button
                      onClick={() => handleReviewDpr(d.id, "RETURNED")}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      <X className="h-3 w-3" /> Return
                    </button>
                  </>
                )}
              </div>
            </div>
            <p className="mt-2 text-sm text-slate-700">{d.workSummary}</p>
            {d.activities.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-600">
                {d.activities.map((a, idx) => (
                  <span key={idx} className="rounded-lg bg-slate-100 px-2.5 py-1">
                    {a.activityName} ({a.locationArea}): {a.quantityDone} {a.unit}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Mark / Edit Labour Modal */}
      <Modal
        open={showLabourModal}
        onClose={() => setShowLabourModal(false)}
        title={
          editingLabour
            ? `Edit Labour Record — ${editingLabour.workerName}`
            : "Mark Daily Labour Attendance"
        }
      >
        <form onSubmit={handleSaveLabour} className="space-y-3">
          {!editingLabour && workersMaster.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5">
              <label className="mb-1 block text-[11px] font-bold uppercase text-amber-900">
                Pick from Worker Master (Auto-Fills Name, Trade &amp; Wage)
              </label>
              <select
                value={selectedWorkerId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedWorkerId(id);
                  const w = workersMaster.find((x) => x.id === id);
                  if (w) {
                    setWorkerName(w.name);
                    setCategory(w.tradeCode as LabourCategory);
                    setDailyWage(String(w.dailyWage));
                    if (w.siteId) setTargetSiteId(w.siteId);
                  }
                }}
                className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="">-- Select Registered Worker (or type below) --</option>
                {workersMaster.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.workerCode} · {w.name} ({w.tradeCode} · {formatInr(w.dailyWage)})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            {!editingLabour && (
              <select
                value={targetSiteId}
                onChange={(e) => setTargetSiteId(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            <input
              placeholder="Worker Name"
              value={workerName}
              onChange={(e) => setWorkerName(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <select
              aria-label="Trade Master"
              value={category}
              onChange={(e) => {
                const code = e.target.value as LabourCategory;
                setCategory(code);
                const trade = tradesMaster.find((t) => t.code === code);
                if (trade && !editingLabour) {
                  setDailyWage(String(trade.defaultDailyWage));
                }
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {tradesMaster.length > 0
                ? tradesMaster.map((t) => (
                    <option key={t.id} value={t.code}>
                      {t.name} ({formatInr(t.defaultDailyWage)})
                    </option>
                  ))
                : LABOUR_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
            </select>
            <select
              value={shift}
              onChange={(e) =>
                setShift(e.target.value as "FULL_DAY" | "HALF_DAY" | "ABSENT")
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="FULL_DAY">Full Day</option>
              <option value="HALF_DAY">Half Day</option>
              <option value="ABSENT">Absent</option>
            </select>
            <input
              type="number"
              placeholder="Daily Wage (₹)"
              value={dailyWage}
              onChange={(e) => setDailyWage(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              placeholder="Overtime Hours"
              value={overtimeHours}
              onChange={(e) => setOvertimeHours(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowLabourModal(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              {editingLabour ? "Save Changes" : "Save Labour Attendance"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Submit / Edit DPR Modal */}
      <Modal
        open={showDprModal}
        onClose={() => setShowDprModal(false)}
        title={
          editingDpr
            ? `Edit DPR — ${editingDpr.siteName} (${editingDpr.reportDate})`
            : "Submit Daily Progress Report (DPR)"
        }
        subtitle="Automatically pulls today's site labour deployment and updates Head Office DPR feed."
      >
        <form onSubmit={handleSaveDpr} className="space-y-3">
          {!editingDpr && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={targetSiteId}
                  onChange={(e) => setTargetSiteId(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={weather}
                  onChange={(e) =>
                    setWeather(e.target.value as "CLEAR" | "CLOUDY" | "RAINY")
                  }
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="CLEAR">Weather: Clear</option>
                  <option value="CLOUDY">Weather: Cloudy</option>
                  <option value="RAINY">Weather: Rainy</option>
                </select>
              </div>
              {activitiesMaster.length > 0 && (
                <select
                  aria-label="Work Activity Master"
                  defaultValue=""
                  onChange={(e) => {
                    const act = activitiesMaster.find((a) => a.id === e.target.value);
                    if (act) {
                      setActivityName(act.name);
                      setUnit(act.defaultUnit);
                    }
                  }}
                  className="w-full rounded-lg border border-amber-300 bg-amber-50/50 px-3 py-2 text-xs font-semibold text-slate-800"
                >
                  <option value="">-- Pick Work Activity Master (Auto-Fills Name &amp; UOM) --</option>
                  {activitiesMaster.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} · {a.name} ({a.defaultUnit})
                    </option>
                  ))}
                </select>
              )}
              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="Primary Activity"
                  value={activityName}
                  onChange={(e) => setActivityName(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="flex gap-1">
                  <input
                    placeholder="Area"
                    value={locationArea}
                    onChange={(e) => setLocationArea(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                  />
                  <input
                    type="number"
                    placeholder="Qty"
                    value={quantityDone}
                    onChange={(e) => setQuantityDone(e.target.value)}
                    className="w-20 rounded-lg border border-slate-300 px-2 py-2 text-sm"
                  />
                  <select
                    aria-label="Unit Master"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-24 rounded-lg border border-slate-300 px-1.5 py-2 text-sm"
                  >
                    {!unitsMaster.some((u) => u.code === unit) && unit && (
                      <option value={unit}>{unit}</option>
                    )}
                    {unitsMaster.map((u) => (
                      <option key={u.id} value={u.code}>
                        {u.code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}
          <textarea
            rows={2}
            placeholder="Daily work completed summary..."
            value={workSummary}
            onChange={(e) => setWorkSummary(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            required
          />
          {!editingDpr && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={dprBoqId}
                  onChange={(e) => setDprBoqId(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
                >
                  <option value="">Optional: Link Material Consumed to BOQ</option>
                  {boqItems.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.materialName} ({b.unit})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  placeholder="Material Qty Used Today"
                  value={dprMatQty}
                  onChange={(e) => setDprMatQty(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              {machineryMaster.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <div className="mb-1.5 text-[11px] font-bold uppercase text-slate-600">
                    Machinery Master Deployed Today
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {machineryMaster.map((eq) => {
                      const checked = selectedMachineryNames.includes(eq.name);
                      return (
                        <label
                          key={eq.id}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                            checked
                              ? "border-amber-400 bg-amber-50 text-slate-950"
                              : "border-slate-200 bg-white text-slate-600"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedMachineryNames((prev) =>
                                e.target.checked
                                  ? [...prev, eq.name]
                                  : prev.filter((x) => x !== eq.name),
                              )
                            }
                          />
                          <span>{eq.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="Additional Machinery / Remarks (comma separated)"
                  value={machineryInput}
                  onChange={(e) => setMachineryInput(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">
                  <FileUp className="h-3.5 w-3.5" />
                  Attach Site Photo ({photoFileIds.length})
                  <input type="file" className="hidden" onChange={handleDprPhoto} />
                </label>
              </div>
            </>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowDprModal(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-bold text-white"
            >
              {editingDpr ? "Save DPR" : "Submit DPR"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Full-Page A4 Corporate DPR Print View */}
      {printDpr && (
        <PrintableDprReport
          dpr={printDpr}
          site={sites.find((s) => s.id === printDpr.siteId)}
          onClose={() => setPrintDpr(null)}
        />
      )}
    </div>
  );
}
