import React, { useEffect, useState } from "react";
import { Check, Plus, X } from "lucide-react";
import {
  LABOUR_CATEGORIES,
  type BoqItem,
  type DprReport,
  type LabourAttendanceRecord,
  type LabourCategory,
  type Site,
} from "@erp/shared";
import { apiRequest, formatInr } from "../api";

export function DprLabourPage({
  siteId,
  sites,
}: {
  siteId: string;
  sites: Site[];
}) {
  const [labour, setLabour] = useState<LabourAttendanceRecord[]>([]);
  const [summary, setSummary] = useState<{
    totalWorkers: number;
    totalWage: number;
    byCategory: Record<string, { count: number; totalWage: number }>;
  }>({ totalWorkers: 0, totalWage: 0, byCategory: {} });
  const [dprs, setDprs] = useState<DprReport[]>([]);
  const [boqItems, setBoqItems] = useState<BoqItem[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Mark labour form
  const [targetSiteId, setTargetSiteId] = useState(
    siteId !== "ALL" ? siteId : sites[0]?.id ?? "",
  );
  const [workerName, setWorkerName] = useState("");
  const [category, setCategory] = useState<LabourCategory>("MASON");
  const [shift, setShift] = useState<"FULL_DAY" | "HALF_DAY" | "ABSENT">("FULL_DAY");
  const [dailyWage, setDailyWage] = useState("850");
  const [overtimeHours, setOvertimeHours] = useState("0");

  // DPR form
  const [workSummary, setWorkSummary] = useState("");
  const [weather, setWeather] = useState<"CLEAR" | "CLOUDY" | "RAINY">("CLEAR");
  const [activityName, setActivityName] = useState("6th Floor Slab Steel Binding");
  const [locationArea, setLocationArea] = useState("Wing B");
  const [quantityDone, setQuantityDone] = useState("450");
  const [unit, setUnit] = useState("Sq.ft");
  const [dprBoqId, setDprBoqId] = useState("");
  const [dprMatQty, setDprMatQty] = useState("");

  async function loadAll() {
    setErr("");
    try {
      const today = new Date().toISOString().slice(0, 10);
      const [lRes, lsRes, dRes, bRes] = await Promise.all([
        apiRequest<{ records: LabourAttendanceRecord[] }>(
          `/api/labour?siteId=${siteId}&date=${today}`,
        ),
        apiRequest<typeof summary>(`/api/labour/summary?siteId=${siteId}&date=${today}`),
        apiRequest<{ dprs: DprReport[] }>(`/api/dprs?siteId=${siteId}`),
        apiRequest<{ items: BoqItem[] }>(`/api/boq?siteId=${siteId}`),
      ]);
      setLabour(lRes.records);
      setSummary(lsRes);
      setDprs(dRes.dprs);
      setBoqItems(bRes.items);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load Labour & DPR");
    }
  }

  useEffect(() => {
    if (siteId !== "ALL") setTargetSiteId(siteId);
    else if (!targetSiteId && sites[0]) setTargetSiteId(sites[0].id);
    loadAll();
  }, [siteId, sites.length]);

  async function handleMarkLabour(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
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
      setWorkerName("");
      setMsg("Labour attendance marked & category summary updated.");
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to mark labour");
    }
  }

  async function handleSubmitDpr(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const linkedBoq = boqItems.find((b) => b.id === dprBoqId);
    try {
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
        }),
      });
      setWorkSummary("");
      setDprMatQty("");
      setMsg(
        `DPR submitted for ${res.dpr.siteName} (${res.dpr.totalLabourCount} deployed workers) — instantly visible at Head Office!`,
      );
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "DPR submission failed");
    }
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
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          6. Labour Attendance & Daily Progress Report (DPR)
        </h2>
        <p className="text-sm text-slate-500">
          Labour-wise & category-wise daily muster roll, site DPR submission with automatic Head Office availability, and optional BOQ consumption linkage.
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {err}
        </div>
      )}

      {/* Category-wise Labour Summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-slate-900">
            Today's Labour Deployment ({summary.totalWorkers} Workers · Total Wages:{" "}
            {formatInr(summary.totalWage)})
          </h3>
        </div>
        <div className="mb-4 flex flex-wrap gap-2">
          {Object.entries(summary.byCategory).map(([cat, info]) => (
            <div
              key={cat}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
            >
              <strong>{cat}:</strong> {info.count} ({formatInr(info.totalWage)})
            </div>
          ))}
        </div>

        <form onSubmit={handleMarkLabour} className="grid gap-2.5 md:grid-cols-6">
          <select
            value={targetSiteId}
            onChange={(e) => setTargetSiteId(e.target.value)}
            className="rounded-lg border border-slate-300 px-2 py-2 text-sm"
          >
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input
            placeholder="Worker Name"
            value={workerName}
            onChange={(e) => setWorkerName(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as LabourCategory)}
            className="rounded-lg border border-slate-300 px-2 py-2 text-sm"
          >
            {LABOUR_CATEGORIES.map((c) => (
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
            className="rounded-lg border border-slate-300 px-2 py-2 text-sm"
          >
            <option value="FULL_DAY">Full Day</option>
            <option value="HALF_DAY">Half Day</option>
            <option value="ABSENT">Absent</option>
          </select>
          <div className="flex gap-1">
            <input
              type="number"
              placeholder="Wage"
              value={dailyWage}
              onChange={(e) => setDailyWage(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
            />
            <input
              type="number"
              placeholder="OT"
              value={overtimeHours}
              onChange={(e) => setOvertimeHours(e.target.value)}
              className="w-16 rounded-lg border border-slate-300 px-2 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Mark Labour
          </button>
        </form>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Worker</th>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Shift</th>
                <th className="px-3 py-2 text-right">OT Hrs</th>
                <th className="px-3 py-2 text-right">Total Wage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {labour.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2 font-medium">{l.workerName}</td>
                  <td className="px-3 py-2">{l.category}</td>
                  <td className="px-3 py-2">{l.shift}</td>
                  <td className="px-3 py-2 text-right">{l.overtimeHours}</td>
                  <td className="px-3 py-2 text-right font-semibold">
                    {formatInr(l.totalWage)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Submit DPR */}
      <form
        onSubmit={handleSubmitDpr}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h3 className="mb-3 font-semibold text-slate-900">
          Submit Daily Progress Report (DPR)
        </h3>
        <div className="grid gap-3 md:grid-cols-4">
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
            onChange={(e) => setWeather(e.target.value as "CLEAR" | "CLOUDY" | "RAINY")}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="CLEAR">Weather: Clear</option>
            <option value="CLOUDY">Weather: Cloudy</option>
            <option value="RAINY">Weather: Rainy</option>
          </select>
          <input
            placeholder="Activity Name"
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
            <input
              placeholder="Unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="w-16 rounded-lg border border-slate-300 px-2 py-2 text-sm"
            />
          </div>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <textarea
            rows={2}
            placeholder="Work completed summary, progress & site activities..."
            value={workSummary}
            onChange={(e) => setWorkSummary(e.target.value)}
            className="md:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <div className="space-y-2">
            <select
              value={dprBoqId}
              onChange={(e) => setDprBoqId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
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
              placeholder="Material Qty Consumed Today"
              value={dprMatQty}
              onChange={(e) => setDprMatQty(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
            />
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <button
            type="submit"
            className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
          >
            Submit DPR to Head Office
          </button>
        </div>
      </form>

      {/* DPR History & HO Review */}
      <div className="space-y-3">
        {dprs.map((d) => (
          <div
            key={d.id}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-slate-900">
                  {d.siteName} — {d.reportDate}
                </div>
                <div className="text-xs text-slate-500">
                  Submitted by {d.submittedByName} · Weather: {d.weather} · Workers:{" "}
                  {d.totalLabourCount}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    d.status === "APPROVED"
                      ? "bg-emerald-100 text-emerald-800"
                      : d.status === "RETURNED"
                        ? "bg-red-100 text-red-800"
                        : "bg-blue-100 text-blue-800"
                  }`}
                >
                  {d.status}
                </span>
                {d.status === "SUBMITTED" && (
                  <>
                    <button
                      onClick={() => handleReviewDpr(d.id, "APPROVED")}
                      className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      <Check className="h-3 w-3" /> Approve
                    </button>
                    <button
                      onClick={() => handleReviewDpr(d.id, "RETURNED")}
                      className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white"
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
                  <span key={idx} className="rounded bg-slate-100 px-2 py-1">
                    {a.activityName} ({a.locationArea}): {a.quantityDone} {a.unit}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
