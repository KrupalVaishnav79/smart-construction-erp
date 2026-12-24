import React, { useEffect, useState } from "react";
import { AlertOctagon, Edit3, Plus, Printer, Trash2 } from "lucide-react";
import type {
  BoqItem,
  MaterialConsumptionEntry,
  MaterialMaster,
  Site,
  UnitMaster,
} from "@erp/shared";
import { apiRequest, formatInr } from "../api";
import { Modal, PageHeader, StatusBadge } from "../components/UiKit";
import { PrintableBoqReport } from "../components/PrintDocuments";

interface EnrichedBoq extends BoqItem {
  metrics: {
    remainingBoqBalance: number;
    stockInHand: number;
    utilizationPct: number;
    status: "OK" | "WARNING" | "EXCEEDED";
  };
}

export function BoqPage({
  siteId,
  sites,
  quickAction,
}: {
  siteId: string;
  sites: Site[];
  quickAction?: { tab: string; modal: string; nonce: number } | null;
}) {
  const [items, setItems] = useState<EnrichedBoq[]>([]);
  const [history, setHistory] = useState<MaterialConsumptionEntry[]>([]);
  const [materialsMaster, setMaterialsMaster] = useState<MaterialMaster[]>([]);
  const [unitsMaster, setUnitsMaster] = useState<UnitMaster[]>([]);
  const [showPrintReport, setShowPrintReport] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Modals
  const [showConsumeModal, setShowConsumeModal] = useState(false);
  const [showBoqModal, setShowBoqModal] = useState(false);
  const [editingBoq, setEditingBoq] = useState<EnrichedBoq | null>(null);

  // Consumption form
  const [selectedBoqId, setSelectedBoqId] = useState("");
  const [qtyConsumed, setQtyConsumed] = useState("25");
  const [workArea, setWorkArea] = useState("6th Floor Beam & Slab");

  // Add/Edit BOQ item form
  const [newSiteId, setNewSiteId] = useState(
    siteId !== "ALL" ? siteId : sites[0]?.id ?? "",
  );
  const [itemCode, setItemCode] = useState("");
  const [category, setCategory] = useState("Civil Structure");
  const [materialName, setMaterialName] = useState("");
  const [unit, setUnit] = useState("Bags");
  const [approvedQty, setApprovedQty] = useState("1000");
  const [approvedRate, setApprovedRate] = useState("400");
  const [alertThresholdPct, setAlertThresholdPct] = useState("90");

  async function loadAll() {
    setErr("");
    try {
      const [bRes, hRes, mRes] = await Promise.all([
        apiRequest<{ items: EnrichedBoq[] }>(`/api/boq?siteId=${siteId}`),
        apiRequest<{ records: MaterialConsumptionEntry[] }>(
          `/api/boq/consumption-history?siteId=${siteId}`,
        ),
        apiRequest<{ materials: MaterialMaster[]; units: UnitMaster[] }>(
          "/api/masters/all",
        ).catch(() => ({ materials: [], units: [] })),
      ]);
      setItems(bRes.items);
      if (!selectedBoqId && bRes.items[0]) setSelectedBoqId(bRes.items[0].id);
      setHistory(hRes.records);
      setMaterialsMaster(mRes.materials);
      setUnitsMaster(mRes.units);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load BOQ");
    }
  }

  useEffect(() => {
    if (siteId !== "ALL") setNewSiteId(siteId);
    else if (!newSiteId && sites[0]) setNewSiteId(sites[0].id);
    loadAll();
  }, [siteId, sites.length]);

  useEffect(() => {
    if (quickAction?.tab === "boq") {
      openNewBoqModal();
    }
  }, [quickAction?.nonce]);

  function openNewBoqModal() {
    setEditingBoq(null);
    setItemCode("");
    setMaterialName("");
    setApprovedQty("1000");
    setApprovedRate("400");
    setAlertThresholdPct("90");
    setShowBoqModal(true);
  }

  function openEditBoqModal(b: EnrichedBoq) {
    setEditingBoq(b);
    setNewSiteId(b.siteId);
    setItemCode(b.itemCode);
    setCategory(b.category);
    setMaterialName(b.materialName);
    setUnit(b.unit);
    setApprovedQty(String(b.approvedQty));
    setApprovedRate(String(b.approvedRate));
    setAlertThresholdPct(String(b.alertThresholdPct));
    setShowBoqModal(true);
  }

  async function handleDeleteBoq(b: EnrichedBoq) {
    setErr("");
    setMsg("");
    try {
      await apiRequest(`/api/boq/${b.id}`, { method: "DELETE" });
      setMsg(`Deleted BOQ item '${b.materialName}'.`);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to delete BOQ item");
    }
  }

  async function handleRecordConsumption(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const boq = items.find((i) => i.id === selectedBoqId);
    if (!boq) return;
    try {
      const res = await apiRequest<{
        metrics: EnrichedBoq["metrics"];
        boq: BoqItem;
      }>("/api/boq/consume", {
        method: "POST",
        body: JSON.stringify({
          siteId: boq.siteId,
          boqItemId: boq.id,
          qtyConsumed: Number(qtyConsumed),
          workArea,
        }),
      });
      setShowConsumeModal(false);
      setMsg(
        res.metrics.status === "EXCEEDED"
          ? `CRITICAL ALERT: ${res.boq.materialName} exceeded BOQ! Remaining balance: ${res.metrics.remainingBoqBalance} ${res.boq.unit}.`
          : `Recorded consumption. Remaining BOQ balance: ${res.metrics.remainingBoqBalance} ${res.boq.unit}.`,
      );
      await loadAll();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Failed to record consumption");
    }
  }

  async function handleSaveBoq(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const payload = {
      siteId: newSiteId || sites[0]?.id,
      itemCode,
      category,
      materialName,
      unit,
      approvedQty: Number(approvedQty),
      approvedRate: Number(approvedRate),
      alertThresholdPct: Number(alertThresholdPct),
    };
    try {
      if (editingBoq) {
        await apiRequest(`/api/boq/${editingBoq.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setMsg(`Updated BOQ limits for ${materialName}.`);
      } else {
        await apiRequest("/api/boq", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setMsg(`Added new BOQ item ${materialName}.`);
      }
      setShowBoqModal(false);
      await loadAll();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Failed to save BOQ item");
    }
  }

  const totalBoqVal = items.reduce((a, b) => a + b.approvedQty * b.approvedRate, 0);
  const totalConsumedVal = items.reduce(
    (a, b) => a + b.consumedQty * b.approvedRate,
    0,
  );
  const exceededCount = items.filter((i) => i.metrics.status === "EXCEEDED").length;

  const filteredItems = items.filter(
    (i) => statusFilter === "ALL" || i.metrics.status === statusFilter,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="3. BOQ vs Actual Material Consumption Control"
        subtitle="Monitors approved BOQ quantities vs site purchases vs actual consumption, with automated excess consumption alerts."
        actions={
          <>
            <button
              onClick={() => setShowPrintReport(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Printer className="h-4 w-4" /> Print BOQ PDF
            </button>
            <button
              onClick={() => setShowConsumeModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Record Material Issue
            </button>
            <button
              onClick={openNewBoqModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-sm hover:bg-amber-400"
            >
              <Plus className="h-4 w-4" /> Add BOQ Item
            </button>
          </>
        }
      />

      {msg && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm font-medium text-amber-900">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-medium text-red-700">
          {err}
        </div>
      )}

      {/* Financial BOQ Summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">
            APPROVED BOQ MATERIAL VALUE
          </div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">
            {formatInr(totalBoqVal)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">
            ACTUAL CONSUMED VALUE
          </div>
          <div className="mt-1 text-2xl font-extrabold text-amber-700">
            {formatInr(totalConsumedVal)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">
            EXCESS CONSUMPTION ALERTS
          </div>
          <div
            className={`mt-1 text-2xl font-extrabold ${
              exceededCount > 0 ? "text-red-600" : "text-emerald-700"
            }`}
          >
            {exceededCount} Item(s)
          </div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {["ALL", "OK", "WARNING", "EXCEEDED"].map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-bold ${
              statusFilter === st
                ? "bg-slate-950 text-white"
                : "border border-slate-200 bg-white text-slate-600"
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {/* Site-wise BOQ vs Actual Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Material</th>
              <th className="px-4 py-3 text-right">BOQ Approved</th>
              <th className="px-4 py-3 text-right">Purchased</th>
              <th className="px-4 py-3 text-right">Consumed</th>
              <th className="px-4 py-3 text-right">Remaining BOQ</th>
              <th className="px-4 py-3 text-right">Stock in Hand</th>
              <th className="px-4 py-3">Utilization</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredItems.map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-3">
                  <div className="font-bold text-slate-900">{b.materialName}</div>
                  <div className="text-xs text-slate-500">
                    {b.itemCode} · {formatInr(b.approvedRate)}/{b.unit}
                  </div>
                </td>
                <td className="px-4 py-3 text-right">
                  {b.approvedQty} {b.unit}
                </td>
                <td className="px-4 py-3 text-right">
                  {b.purchasedQty} {b.unit}
                </td>
                <td className="px-4 py-3 text-right font-semibold">
                  {b.consumedQty} {b.unit}
                </td>
                <td
                  className={`px-4 py-3 text-right font-bold ${
                    b.metrics.remainingBoqBalance < 0 ? "text-red-600" : "text-slate-900"
                  }`}
                >
                  {b.metrics.remainingBoqBalance} {b.unit}
                </td>
                <td className="px-4 py-3 text-right">
                  {b.metrics.stockInHand} {b.unit}
                </td>
                <td className="px-4 py-3 w-36">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-2 ${
                        b.metrics.status === "EXCEEDED"
                          ? "bg-red-600"
                          : b.metrics.status === "WARNING"
                            ? "bg-amber-500"
                            : "bg-emerald-600"
                      }`}
                      style={{ width: `${Math.min(100, b.metrics.utilizationPct)}%` }}
                    />
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {b.metrics.utilizationPct}%
                  </div>
                </td>
                <td className="px-4 py-3">
                  <StatusBadge
                    status={b.metrics.status}
                    label={b.metrics.status}
                  />
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => openEditBoqModal(b)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3 w-3" /> Edit
                    </button>
                    <button
                      onClick={() => handleDeleteBoq(b)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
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

      {/* Recent Consumption Logs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="mb-3 text-sm font-bold text-slate-900">
          Site-wise Consumption History
        </h3>
        <div className="space-y-2 text-sm">
          {history.slice(0, 10).map((h) => (
            <div
              key={h.id}
              className="flex flex-wrap items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5"
            >
              <div>
                <strong>{h.materialName}</strong> · {h.workArea}
              </div>
              <div className="text-xs font-semibold text-slate-600">
                -{h.qtyConsumed} {h.unit} on {h.consumptionDate}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Record Consumption Modal */}
      <Modal
        open={showConsumeModal}
        onClose={() => setShowConsumeModal(false)}
        title="Record Daily Material Issue / Consumption"
        subtitle="Automatically deducts site stock and triggers Head Office alerts if BOQ limits are exceeded."
      >
        <form onSubmit={handleRecordConsumption} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              BOQ Material
            </label>
            <select
              value={selectedBoqId}
              onChange={(e) => setSelectedBoqId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            >
              {items.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.materialName} ({b.consumedQty}/{b.approvedQty} {b.unit})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Quantity Used
              </label>
              <input
                type="number"
                step="0.01"
                value={qtyConsumed}
                onChange={(e) => setQtyConsumed(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Work Area / Structure
              </label>
              <input
                value={workArea}
                onChange={(e) => setWorkArea(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowConsumeModal(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              <AlertOctagon className="h-4 w-4" /> Log & Check Limit
            </button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit BOQ Item Modal */}
      <Modal
        open={showBoqModal}
        onClose={() => setShowBoqModal(false)}
        title={editingBoq ? `Revise BOQ — ${editingBoq.materialName}` : "Add Approved BOQ Item"}
      >
        <form onSubmit={handleSaveBoq} className="space-y-3">
          {!editingBoq && materialsMaster.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5">
              <label className="mb-1 block text-[11px] font-bold uppercase text-amber-900">
                Auto-Fill from Material Master (Recommended)
              </label>
              <select
                defaultValue=""
                onChange={(e) => {
                  const m = materialsMaster.find((x) => x.id === e.target.value);
                  if (m) {
                    setItemCode(m.materialCode);
                    setMaterialName(m.name);
                    setCategory(m.category);
                    setUnit(m.unit);
                    setApprovedRate(String(m.defaultRate));
                  }
                }}
                className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="">-- Select from Material Master Catalog --</option>
                {materialsMaster.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.materialCode} · {m.name} ({m.unit} @ {formatInr(m.defaultRate)})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <select
              value={newSiteId}
              onChange={(e) => setNewSiteId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              disabled={Boolean(editingBoq)}
            >
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              placeholder="Code (e.g. MAT-BRK-01)"
              value={itemCode}
              onChange={(e) => setItemCode(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              required
            />
            <input
              placeholder="Material Name"
              value={materialName}
              onChange={(e) => setMaterialName(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              placeholder="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              type="number"
              placeholder="Approved Qty"
              value={approvedQty}
              onChange={(e) => setApprovedQty(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <select
              aria-label="Unit Master"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            >
              {!unitsMaster.some((u) => u.code === unit) && unit && (
                <option value={unit}>{unit}</option>
              )}
              {unitsMaster.map((u) => (
                <option key={u.id} value={u.code}>
                  {u.code} ({u.name})
                </option>
              ))}
            </select>
            <input
              type="number"
              placeholder="Approved Rate (₹)"
              value={approvedRate}
              onChange={(e) => setApprovedRate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              type="number"
              placeholder="Alert Threshold %"
              value={alertThresholdPct}
              onChange={(e) => setAlertThresholdPct(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowBoqModal(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-bold text-white"
            >
              {editingBoq ? "Save Revision" : "Save BOQ Item"}
            </button>
          </div>
        </form>
      </Modal>

      {showPrintReport && (
        <PrintableBoqReport
          items={filteredItems}
          siteLabel={
            siteId === "ALL"
              ? "All Construction Sites"
              : sites.find((s) => s.id === siteId)?.name || siteId
          }
          totalBoqVal={totalBoqVal}
          totalConsumedVal={totalConsumedVal}
          exceededCount={exceededCount}
          onClose={() => setShowPrintReport(false)}
        />
      )}
    </div>
  );
}
