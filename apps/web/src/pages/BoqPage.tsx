import React, { useEffect, useState } from "react";
import { AlertOctagon, Plus } from "lucide-react";
import type { BoqItem, MaterialConsumptionEntry, Site } from "@erp/shared";
import { apiRequest, formatInr } from "../api";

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
}: {
  siteId: string;
  sites: Site[];
}) {
  const [items, setItems] = useState<EnrichedBoq[]>([]);
  const [history, setHistory] = useState<MaterialConsumptionEntry[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Consumption form
  const [selectedBoqId, setSelectedBoqId] = useState("");
  const [qtyConsumed, setQtyConsumed] = useState("25");
  const [workArea, setWorkArea] = useState("6th Floor Beam & Slab");

  // Add BOQ item form
  const [newSiteId, setNewSiteId] = useState(siteId !== "ALL" ? siteId : sites[0]?.id ?? "");
  const [itemCode, setItemCode] = useState("");
  const [category, setCategory] = useState("Civil Structure");
  const [materialName, setMaterialName] = useState("");
  const [unit, setUnit] = useState("Bags");
  const [approvedQty, setApprovedQty] = useState("1000");
  const [approvedRate, setApprovedRate] = useState("400");

  async function loadAll() {
    setErr("");
    try {
      const [bRes, hRes] = await Promise.all([
        apiRequest<{ items: EnrichedBoq[] }>(`/api/boq?siteId=${siteId}`),
        apiRequest<{ records: MaterialConsumptionEntry[] }>(
          `/api/boq/consumption-history?siteId=${siteId}`,
        ),
      ]);
      setItems(bRes.items);
      if (!selectedBoqId && bRes.items[0]) setSelectedBoqId(bRes.items[0].id);
      setHistory(hRes.records);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load BOQ");
    }
  }

  useEffect(() => {
    if (siteId !== "ALL") setNewSiteId(siteId);
    else if (!newSiteId && sites[0]) setNewSiteId(sites[0].id);
    loadAll();
  }, [siteId, sites.length]);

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
      setMsg(
        res.metrics.status === "EXCEEDED"
          ? `ALERT: ${res.boq.materialName} exceeded BOQ! Remaining balance: ${res.metrics.remainingBoqBalance} ${res.boq.unit}. Notification sent to HO.`
          : `Recorded consumption. Remaining BOQ balance: ${res.metrics.remainingBoqBalance} ${res.boq.unit}.`,
      );
      await loadAll();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Failed to record consumption");
    }
  }

  async function handleAddBoq(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      await apiRequest("/api/boq", {
        method: "POST",
        body: JSON.stringify({
          siteId: newSiteId || sites[0]?.id,
          itemCode,
          category,
          materialName,
          unit,
          approvedQty: Number(approvedQty),
          approvedRate: Number(approvedRate),
        }),
      });
      setItemCode("");
      setMaterialName("");
      setMsg("New BOQ item added.");
      await loadAll();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Failed to add BOQ item");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          3. BOQ vs Actual Material Consumption Control
        </h2>
        <p className="text-sm text-slate-500">
          Tracks Approved BOQ Quantities vs Purchased vs Actual Consumption, remaining balance, and automatic excess consumption alerts.
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-900">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {err}
        </div>
      )}

      {/* Record Consumption + Add BOQ */}
      <div className="grid gap-5 lg:grid-cols-2">
        <form
          onSubmit={handleRecordConsumption}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h3 className="mb-3 font-semibold text-slate-900">
            Record Daily Material Consumption
          </h3>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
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
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Qty Used Today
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
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Work Area
                </label>
                <input
                  value={workArea}
                  onChange={(e) => setWorkArea(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
            </div>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Record Consumption & Check BOQ Limit
            </button>
          </div>
        </form>

        <form
          onSubmit={handleAddBoq}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h3 className="mb-3 font-semibold text-slate-900">
            Add Approved BOQ Quantity
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={newSiteId}
              onChange={(e) => setNewSiteId(e.target.value)}
              className="rounded-lg border border-slate-300 px-2 py-2 text-sm"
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
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
            <div className="flex gap-1">
              <input
                type="number"
                placeholder="Approved Qty"
                value={approvedQty}
                onChange={(e) => setApprovedQty(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                required
              />
              <input
                placeholder="Unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-20 rounded-lg border border-slate-300 px-2 py-2 text-sm"
                required
              />
            </div>
            <input
              type="number"
              placeholder="Approved Rate (₹)"
              value={approvedRate}
              onChange={(e) => setApprovedRate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <button
            type="submit"
            className="mt-3 inline-flex items-center gap-1 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
          >
            <Plus className="h-4 w-4" /> Save BOQ Item
          </button>
        </form>
      </div>

      {/* Site-wise BOQ vs Actual Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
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
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-3">
                  <div className="font-semibold text-slate-900">{b.materialName}</div>
                  <div className="text-xs text-slate-500">
                    {b.itemCode} · Rate {formatInr(b.approvedRate)}/{b.unit}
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
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${
                      b.metrics.status === "EXCEEDED"
                        ? "bg-red-100 text-red-800"
                        : b.metrics.status === "WARNING"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {b.metrics.status === "EXCEEDED" && (
                      <AlertOctagon className="h-3 w-3" />
                    )}
                    {b.metrics.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Recent Consumption Logs */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 font-semibold text-slate-900">
          Site-wise Consumption History
        </h3>
        <div className="space-y-2 text-sm">
          {history.slice(0, 8).map((h) => (
            <div
              key={h.id}
              className="flex flex-wrap items-center justify-between rounded border border-slate-100 bg-slate-50 px-3 py-2"
            >
              <div>
                <strong>{h.materialName}</strong> · {h.workArea}
              </div>
              <div className="text-xs text-slate-600">
                -{h.qtyConsumed} {h.unit} on {h.consumptionDate}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
