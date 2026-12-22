import React, { useEffect, useState } from "react";
import { Calculator, FileText, Plus, Printer } from "lucide-react";
import type {
  Contractor,
  ContractorBill,
  ContractorWorkOrder,
  Site,
  SiteMeasurement,
} from "@erp/shared";
import { apiRequest, formatInr } from "../api";

export function BillingPage({
  siteId,
  sites,
}: {
  siteId: string;
  sites: Site[];
}) {
  const [contractors, setContractors] = useState<Contractor[]>([]);
  const [workOrders, setWorkOrders] = useState<ContractorWorkOrder[]>([]);
  const [measurements, setMeasurements] = useState<SiteMeasurement[]>([]);
  const [bills, setBills] = useState<ContractorBill[]>([]);
  const [selectedMeasIds, setSelectedMeasIds] = useState<string[]>([]);
  const [printBill, setPrintBill] = useState<ContractorBill | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Measurement form
  const [mSiteId, setMSiteId] = useState(siteId !== "ALL" ? siteId : sites[0]?.id ?? "");
  const [mWorkOrderId, setMWorkOrderId] = useState("");
  const [locationDesc, setLocationDesc] = useState("");
  const [length, setLength] = useState("");
  const [breadth, setBreadth] = useState("");
  const [height, setHeight] = useState("1");
  const [otherDeductions, setOtherDeductions] = useState("0");

  async function loadAll() {
    setErr("");
    try {
      const [cRes, wRes, mRes, bRes] = await Promise.all([
        apiRequest<{ contractors: Contractor[] }>("/api/contractors"),
        apiRequest<{ workOrders: ContractorWorkOrder[] }>(
          `/api/work-orders?siteId=${siteId}`,
        ),
        apiRequest<{ measurements: SiteMeasurement[] }>(
          `/api/measurements?siteId=${siteId}`,
        ),
        apiRequest<{ bills: ContractorBill[] }>(`/api/bills?siteId=${siteId}`),
      ]);
      setContractors(cRes.contractors);
      setWorkOrders(wRes.workOrders);
      if (!mWorkOrderId && wRes.workOrders[0]) setMWorkOrderId(wRes.workOrders[0].id);
      setMeasurements(mRes.measurements);
      setBills(bRes.bills);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load contractor billing");
    }
  }

  useEffect(() => {
    if (siteId !== "ALL") setMSiteId(siteId);
    else if (!mSiteId && sites[0]) setMSiteId(sites[0].id);
    loadAll();
  }, [siteId, sites.length]);

  async function handleSubmitMeasurement(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const wo = workOrders.find((w) => w.id === mWorkOrderId);
    if (!wo) {
      setErr("Select a valid Work Order");
      return;
    }
    try {
      const res = await apiRequest<{ measurement: SiteMeasurement }>(
        "/api/measurements",
        {
          method: "POST",
          body: JSON.stringify({
            siteId: wo.siteId,
            contractorId: wo.contractorId,
            workOrderId: wo.id,
            measurementDate: new Date().toISOString().slice(0, 10),
            locationDesc,
            length: Number(length),
            breadth: Number(breadth),
            height: Number(height || 1),
          }),
        },
      );
      setLocationDesc("");
      setLength("");
      setBreadth("");
      setMsg(
        `Measurement saved: ${res.measurement.computedQty} ${res.measurement.unit}. Select it below to auto-generate bill.`,
      );
      await loadAll();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Measurement failed");
    }
  }

  function toggleMeas(id: string) {
    setSelectedMeasIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleGenerateBill() {
    setErr("");
    setMsg("");
    const picked = measurements.filter((m) => selectedMeasIds.includes(m.id));
    if (picked.length === 0) {
      setErr("Select at least one SUBMITTED measurement to generate bill");
      return;
    }
    const first = picked[0];
    try {
      const today = new Date().toISOString().slice(0, 10);
      const res = await apiRequest<{ bill: ContractorBill }>("/api/bills/generate", {
        method: "POST",
        body: JSON.stringify({
          siteId: first.siteId,
          contractorId: first.contractorId,
          measurementIds: selectedMeasIds,
          periodStart: today,
          periodEnd: today,
          otherDeductions: Number(otherDeductions || 0),
        }),
      });
      setSelectedMeasIds([]);
      setMsg(
        `Generated ${res.bill.billNumber}: Gross ${formatInr(res.bill.grossAmount)} -> Net Payable ${formatInr(res.bill.netPayable)}!`,
      );
      await loadAll();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Bill generation failed");
    }
  }

  async function handleBillStatus(id: string, action: "approve" | "pay") {
    try {
      await apiRequest(`/api/bills/${id}/${action}`, { method: "POST" });
      await loadAll();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Update failed");
    }
  }

  const unbilledMeasurements = measurements.filter((m) => m.status === "SUBMITTED");

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          2. Contractor Billing & Automated Measurement Book
        </h2>
        <p className="text-sm text-slate-500">
          Site Engineer records measurements &rarr; Software automatically fetches approved BOQ rates, calculates Qty × Rate, Advance Recovery, Security Deposit & TDS.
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

      {/* Enter Site Measurement */}
      <form
        onSubmit={handleSubmitMeasurement}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h3 className="mb-3 font-semibold text-slate-900">
          Record Site Measurement (L × B × H)
        </h3>
        <div className="grid gap-3 md:grid-cols-6">
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Approved BOQ Work Order
            </label>
            <select
              value={mWorkOrderId}
              onChange={(e) => setMWorkOrderId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            >
              {workOrders.map((wo) => (
                <option key={wo.id} value={wo.id}>
                  {wo.itemCode} - {wo.description} (@ {formatInr(wo.approvedRate)}/{wo.unit})
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Work Location / Floor
            </label>
            <input
              value={locationDesc}
              onChange={(e) => setLocationDesc(e.target.value)}
              placeholder="e.g. 6th Floor Wing B Slab"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Length × Breadth
            </label>
            <div className="flex gap-1">
              <input
                type="number"
                step="0.01"
                placeholder="L"
                value={length}
                onChange={(e) => setLength(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                required
              />
              <input
                type="number"
                step="0.01"
                placeholder="B"
                value={breadth}
                onChange={(e) => setBreadth(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                required
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Height / Depth</label>
            <div className="flex gap-2">
              <input
                type="number"
                step="0.01"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                className="w-20 rounded-lg border border-slate-300 px-2 py-2 text-sm"
              />
              <button
                type="submit"
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" /> Add MB
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Unbilled Measurements -> Auto Generate Bill */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-slate-900">
              Pending Site Measurements Ready for Billing ({unbilledMeasurements.length})
            </h3>
            <p className="text-xs text-slate-500">
              Select measurements to automatically pull approved BOQ rates & calculate deductions
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-600">Other Ded. (₹):</label>
            <input
              type="number"
              value={otherDeductions}
              onChange={(e) => setOtherDeductions(e.target.value)}
              className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
            />
            <button
              onClick={handleGenerateBill}
              disabled={selectedMeasIds.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-40"
            >
              <Calculator className="h-4 w-4" /> Auto-Generate Contractor Bill
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Select</th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Location</th>
                <th className="px-3 py-2">Dimensions</th>
                <th className="px-3 py-2 text-right">Computed Qty</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {measurements.map((m) => (
                <tr key={m.id}>
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      disabled={m.status === "BILLED"}
                      checked={selectedMeasIds.includes(m.id)}
                      onChange={() => toggleMeas(m.id)}
                    />
                  </td>
                  <td className="px-3 py-2 text-xs">{m.measurementDate}</td>
                  <td className="px-3 py-2 font-medium">{m.locationDesc}</td>
                  <td className="px-3 py-2 text-xs text-slate-600">
                    {m.length ? `${m.length} × ${m.breadth} × ${m.height ?? 1}` : "Direct"}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold">
                    {m.computedQty} {m.unit}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        m.status === "BILLED"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-blue-100 text-blue-800"
                      }`}
                    >
                      {m.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Generated Contractor Bills */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 font-semibold text-slate-900">
          Generated Contractor RA Bills
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Bill No</th>
                <th className="px-3 py-2">Contractor</th>
                <th className="px-3 py-2 text-right">Gross (₹)</th>
                <th className="px-3 py-2 text-right">Advance Rec.</th>
                <th className="px-3 py-2 text-right">Security Dep.</th>
                <th className="px-3 py-2 text-right">TDS</th>
                <th className="px-3 py-2 text-right">Net Payable</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bills.map((b) => (
                <tr key={b.id}>
                  <td className="px-3 py-2 font-mono font-semibold">{b.billNumber}</td>
                  <td className="px-3 py-2">{b.contractorName}</td>
                  <td className="px-3 py-2 text-right">{formatInr(b.grossAmount)}</td>
                  <td className="px-3 py-2 text-right text-red-600">
                    -{formatInr(b.advanceDeduction)}
                  </td>
                  <td className="px-3 py-2 text-right text-red-600">
                    -{formatInr(b.securityDeposit)}
                  </td>
                  <td className="px-3 py-2 text-right text-red-600">
                    -{formatInr(b.tdsDeduction)}
                  </td>
                  <td className="px-3 py-2 text-right font-bold text-emerald-700">
                    {formatInr(b.netPayable)}
                  </td>
                  <td className="px-3 py-2">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold">
                      {b.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 space-x-1.5">
                    <button
                      onClick={() => setPrintBill(b)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50"
                    >
                      <FileText className="h-3 w-3" /> Bill View
                    </button>
                    {b.status === "GENERATED" && (
                      <button
                        onClick={() => handleBillStatus(b.id, "approve")}
                        className="rounded bg-blue-600 px-2 py-1 text-xs font-semibold text-white"
                      >
                        Approve
                      </button>
                    )}
                    {b.status === "APPROVED" && (
                      <button
                        onClick={() => handleBillStatus(b.id, "pay")}
                        className="rounded bg-emerald-600 px-2 py-1 text-xs font-semibold text-white"
                      >
                        Mark Paid
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Contractors Summary */}
      <div className="grid gap-3 md:grid-cols-2">
        {contractors.map((c) => (
          <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
            <div className="font-semibold text-slate-900">{c.name}</div>
            <div className="text-xs text-slate-500">
              Trade: {c.trade} · PAN: {c.pan} · Phone: {c.phone}
            </div>
            <div className="mt-2 text-xs text-slate-700">
              Outstanding Mobilization Advance:{" "}
              <strong className="text-amber-700">
                {formatInr(c.mobilizationAdvanceBalance)}
              </strong>{" "}
              · Retention: {c.defaultRetentionPct}% · TDS: {c.defaultTdsPct}%
            </div>
          </div>
        ))}
      </div>

      {/* Printable RA Bill Modal */}
      {printBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  CONTRACTOR RUNNING ACCOUNT BILL — {printBill.billNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  Contractor: {printBill.contractorName} · Period: {printBill.periodStart} to{" "}
                  {printBill.periodEnd}
                </p>
              </div>
              <div className="no-print flex gap-2">
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Printer className="h-3.5 w-3.5" /> Print / Save PDF
                </button>
                <button
                  onClick={() => setPrintBill(null)}
                  className="rounded border px-3 py-1.5 text-xs"
                >
                  Close
                </button>
              </div>
            </div>

            <table className="mt-4 w-full text-left text-xs">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-2">Code</th>
                  <th className="p-2">Work Description</th>
                  <th className="p-2 text-right">Qty</th>
                  <th className="p-2 text-right">BOQ Rate</th>
                  <th className="p-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {printBill.lines.map((l, idx) => (
                  <tr key={idx}>
                    <td className="p-2 font-mono">{l.itemCode}</td>
                    <td className="p-2">{l.description}</td>
                    <td className="p-2 text-right">
                      {l.quantity} {l.unit}
                    </td>
                    <td className="p-2 text-right">{formatInr(l.approvedRate)}</td>
                    <td className="p-2 text-right font-semibold">{formatInr(l.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-4 space-y-1 border-t pt-3 text-sm">
              <div className="flex justify-between">
                <span>Gross Work Value</span>
                <strong>{formatInr(printBill.grossAmount)}</strong>
              </div>
              <div className="flex justify-between text-red-700">
                <span>Less: Mobilization Advance Recovery</span>
                <span>-{formatInr(printBill.advanceDeduction)}</span>
              </div>
              <div className="flex justify-between text-red-700">
                <span>Less: Security Deposit / Retention</span>
                <span>-{formatInr(printBill.securityDeposit)}</span>
              </div>
              <div className="flex justify-between text-red-700">
                <span>Less: TDS Deduction</span>
                <span>-{formatInr(printBill.tdsDeduction)}</span>
              </div>
              <div className="flex justify-between text-red-700">
                <span>Less: Other Deductions</span>
                <span>-{formatInr(printBill.otherDeductions)}</span>
              </div>
              <div className="flex justify-between border-t pt-2 text-base font-bold text-emerald-700">
                <span>NET PAYABLE CERTIFICATE</span>
                <span>{formatInr(printBill.netPayable)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
