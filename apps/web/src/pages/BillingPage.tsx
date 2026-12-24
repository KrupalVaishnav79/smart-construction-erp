import React, { useEffect, useState } from "react";
import { Calculator, Edit3, FileText, Plus, Printer, Trash2, Users } from "lucide-react";
import {
  calculateContractorBill,
  calculateMeasurementQty,
  type Contractor,
  type ContractorBill,
  type ContractorWorkOrder,
  type Site,
  type SiteMeasurement,
} from "@erp/shared";
import { apiRequest, formatInr } from "../api";
import { Modal, PageHeader, StatusBadge } from "../components/UiKit";

export function BillingPage({
  siteId,
  sites,
  quickAction,
}: {
  siteId: string;
  sites: Site[];
  quickAction?: { tab: string; modal: string; nonce: number } | null;
}) {
  const [subTab, setSubTab] = useState<"measurements" | "bills" | "masters">(
    "measurements",
  );
  const [contractors, setContractors] = useState<Contractor[]>([]);
  const [workOrders, setWorkOrders] = useState<ContractorWorkOrder[]>([]);
  const [measurements, setMeasurements] = useState<SiteMeasurement[]>([]);
  const [bills, setBills] = useState<ContractorBill[]>([]);
  const [selectedMeasIds, setSelectedMeasIds] = useState<string[]>([]);
  const [printBill, setPrintBill] = useState<ContractorBill | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Modals (Create & Edit)
  const [showMeasModal, setShowMeasModal] = useState(false);
  const [editingMeas, setEditingMeas] = useState<SiteMeasurement | null>(null);
  const [showContractorModal, setShowContractorModal] = useState(false);
  const [editingContractor, setEditingContractor] = useState<Contractor | null>(null);
  const [showWoModal, setShowWoModal] = useState(false);
  const [editingWo, setEditingWo] = useState<ContractorWorkOrder | null>(null);

  // Measurement form
  const [mWorkOrderId, setMWorkOrderId] = useState("");
  const [locationDesc, setLocationDesc] = useState("");
  const [length, setLength] = useState("");
  const [breadth, setBreadth] = useState("");
  const [height, setHeight] = useState("1");
  const [otherDeductions, setOtherDeductions] = useState("0");

  // Contractor form
  const [cForm, setCForm] = useState({
    name: "",
    trade: "RCC & Masonry",
    phone: "+91 ",
    pan: "",
    gstin: "",
    defaultRetentionPct: "5",
    defaultTdsPct: "2",
    mobilizationAdvanceBalance: "50000",
  });

  // Work Order form
  const [woForm, setWoForm] = useState({
    siteId: siteId !== "ALL" ? siteId : sites[0]?.id ?? "",
    contractorId: "",
    itemCode: "BOQ-PLAST-01",
    description: "External Double-Coat Sand Faced Plaster",
    unit: "Sq.m",
    approvedRate: "320",
    retentionPct: "5",
    tdsPct: "2",
    advanceRecoveryPct: "10",
  });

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
      if (!woForm.contractorId && cRes.contractors[0]) {
        setWoForm((prev) => ({ ...prev, contractorId: cRes.contractors[0].id }));
      }
      setWorkOrders(wRes.workOrders);
      if (!mWorkOrderId && wRes.workOrders[0]) setMWorkOrderId(wRes.workOrders[0].id);
      setMeasurements(mRes.measurements);
      setBills(bRes.bills);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load contractor billing");
    }
  }

  useEffect(() => {
    if (siteId !== "ALL") setWoForm((p) => ({ ...p, siteId }));
    else if (!woForm.siteId && sites[0]) setWoForm((p) => ({ ...p, siteId: sites[0].id }));
    loadAll();
  }, [siteId, sites.length]);

  useEffect(() => {
    if (quickAction?.tab === "billing") {
      if (quickAction.modal === "contractor") {
        setSubTab("masters");
        openNewContractor();
      } else {
        openNewMeasurement();
      }
    }
  }, [quickAction?.nonce]);

  function openNewMeasurement() {
    setEditingMeas(null);
    setLocationDesc("");
    setLength("");
    setBreadth("");
    setHeight("1");
    setShowMeasModal(true);
  }

  function openEditMeasurement(m: SiteMeasurement) {
    setEditingMeas(m);
    setMWorkOrderId(m.workOrderId);
    setLocationDesc(m.locationDesc);
    setLength(String(m.length ?? ""));
    setBreadth(String(m.breadth ?? ""));
    setHeight(String(m.height ?? 1));
    setShowMeasModal(true);
  }

  function openNewContractor() {
    setEditingContractor(null);
    setCForm({
      name: "",
      trade: "RCC & Masonry",
      phone: "+91 ",
      pan: "",
      gstin: "",
      defaultRetentionPct: "5",
      defaultTdsPct: "2",
      mobilizationAdvanceBalance: "50000",
    });
    setShowContractorModal(true);
  }

  function openEditContractor(c: Contractor) {
    setEditingContractor(c);
    setCForm({
      name: c.name,
      trade: c.trade,
      phone: c.phone,
      pan: c.pan,
      gstin: c.gstin ?? "",
      defaultRetentionPct: String(c.defaultRetentionPct),
      defaultTdsPct: String(c.defaultTdsPct),
      mobilizationAdvanceBalance: String(c.mobilizationAdvanceBalance),
    });
    setShowContractorModal(true);
  }

  function openNewWo() {
    setEditingWo(null);
    setWoForm({
      siteId: siteId !== "ALL" ? siteId : sites[0]?.id ?? "",
      contractorId: contractors[0]?.id ?? "",
      itemCode: "",
      description: "",
      unit: "Sq.m",
      approvedRate: "320",
      retentionPct: "5",
      tdsPct: "2",
      advanceRecoveryPct: "10",
    });
    setShowWoModal(true);
  }

  function openEditWo(wo: ContractorWorkOrder) {
    setEditingWo(wo);
    setWoForm({
      siteId: wo.siteId,
      contractorId: wo.contractorId,
      itemCode: wo.itemCode,
      description: wo.description,
      unit: wo.unit,
      approvedRate: String(wo.approvedRate),
      retentionPct: String(wo.retentionPct),
      tdsPct: String(wo.tdsPct),
      advanceRecoveryPct: String(wo.advanceRecoveryPct),
    });
    setShowWoModal(true);
  }

  const previewMeasQty = calculateMeasurementQty({
    length: Number(length || 0),
    breadth: Number(breadth || 0),
    height: Number(height || 1),
  });

  const pickedMeasurements = measurements.filter((m) =>
    selectedMeasIds.includes(m.id),
  );
  const previewBill = (() => {
    if (pickedMeasurements.length === 0) return null;
    const ctr = contractors.find(
      (c) => c.id === pickedMeasurements[0].contractorId,
    );
    const lines = pickedMeasurements.map((m) => {
      const wo = workOrders.find((w) => w.id === m.workOrderId);
      return {
        measurementId: m.id,
        workOrderId: m.workOrderId,
        itemCode: wo?.itemCode ?? "BOQ",
        description: wo?.description ?? m.locationDesc,
        unit: m.unit,
        quantity: m.computedQty,
        approvedRate: wo?.approvedRate ?? 0,
      };
    });
    const firstWo = workOrders.find(
      (w) => w.id === pickedMeasurements[0].workOrderId,
    );
    return calculateContractorBill({
      lines,
      advanceBalance: ctr?.mobilizationAdvanceBalance ?? 0,
      advanceRecoveryPct: firstWo?.advanceRecoveryPct ?? 10,
      retentionPct: firstWo?.retentionPct ?? ctr?.defaultRetentionPct ?? 5,
      tdsPct: firstWo?.tdsPct ?? ctr?.defaultTdsPct ?? 2,
      otherDeductions: Number(otherDeductions || 0),
    });
  })();

  async function handleSaveMeasurement(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const wo = workOrders.find((w) => w.id === mWorkOrderId);
    if (!wo && !editingMeas) {
      setErr("Select a valid Work Order");
      return;
    }
    try {
      if (editingMeas) {
        const res = await apiRequest<{ measurement: SiteMeasurement }>(
          `/api/measurements/${editingMeas.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              locationDesc,
              length: Number(length),
              breadth: Number(breadth),
              height: Number(height || 1),
            }),
          },
        );
        setMsg(
          `Updated measurement (${res.measurement.computedQty} ${res.measurement.unit}).`,
        );
      } else {
        const res = await apiRequest<{ measurement: SiteMeasurement }>(
          "/api/measurements",
          {
            method: "POST",
            body: JSON.stringify({
              siteId: wo!.siteId,
              contractorId: wo!.contractorId,
              workOrderId: wo!.id,
              measurementDate: new Date().toISOString().slice(0, 10),
              locationDesc,
              length: Number(length),
              breadth: Number(breadth),
              height: Number(height || 1),
            }),
          },
        );
        setMsg(
          `Measurement saved (${res.measurement.computedQty} ${res.measurement.unit}). Select it below to auto-generate bill.`,
        );
      }
      setShowMeasModal(false);
      await loadAll();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Measurement failed");
    }
  }

  async function handleDeleteMeasurement(m: SiteMeasurement) {
    setErr("");
    setMsg("");
    try {
      await apiRequest(`/api/measurements/${m.id}`, { method: "DELETE" });
      setMsg("Deleted measurement.");
      await loadAll();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Delete failed");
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
    if (pickedMeasurements.length === 0) return;
    const first = pickedMeasurements[0];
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
      setSubTab("bills");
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

  async function handleSaveContractor(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const payload = {
      name: cForm.name,
      trade: cForm.trade,
      phone: cForm.phone,
      pan: cForm.pan.toUpperCase(),
      gstin: cForm.gstin.toUpperCase() || undefined,
      defaultRetentionPct: Number(cForm.defaultRetentionPct),
      defaultTdsPct: Number(cForm.defaultTdsPct),
      mobilizationAdvanceBalance: Number(cForm.mobilizationAdvanceBalance),
    };
    try {
      if (editingContractor) {
        await apiRequest(`/api/contractors/${editingContractor.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setMsg(`Updated contractor '${cForm.name}'.`);
      } else {
        const res = await apiRequest<{ contractor: Contractor }>("/api/contractors", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setMsg(`Added contractor '${res.contractor.name}'.`);
      }
      setShowContractorModal(false);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to save contractor");
    }
  }

  async function handleDeleteContractor(c: Contractor) {
    try {
      await apiRequest(`/api/contractors/${c.id}`, { method: "DELETE" });
      setMsg(`Deleted contractor '${c.name}'.`);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Delete contractor failed");
    }
  }

  async function handleSaveWorkOrder(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const payload = {
      ...woForm,
      approvedRate: Number(woForm.approvedRate),
      retentionPct: Number(woForm.retentionPct),
      tdsPct: Number(woForm.tdsPct),
      advanceRecoveryPct: Number(woForm.advanceRecoveryPct),
    };
    try {
      if (editingWo) {
        await apiRequest(`/api/work-orders/${editingWo.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setMsg(`Updated Work Order ${woForm.itemCode}.`);
      } else {
        const res = await apiRequest<{ workOrder: ContractorWorkOrder }>(
          "/api/work-orders",
          {
            method: "POST",
            body: JSON.stringify(payload),
          },
        );
        setMsg(`Created BOQ Work Order ${res.workOrder.itemCode}.`);
      }
      setShowWoModal(false);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to save work order");
    }
  }

  async function handleDeleteWo(wo: ContractorWorkOrder) {
    try {
      await apiRequest(`/api/work-orders/${wo.id}`, { method: "DELETE" });
      setMsg(`Deleted Work Order ${wo.itemCode}.`);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Delete work order failed");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="2. Contractor Billing, Measurement Book & Work Orders"
        subtitle="Add & edit site measurements, contractors, and approved BOQ rates — generate printable RA Bills with automatic deductions."
        actions={
          <>
            <button
              onClick={openNewContractor}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Users className="h-4 w-4" /> Add Contractor
            </button>
            <button
              onClick={openNewWo}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" /> Add Work Order
            </button>
            <button
              onClick={openNewMeasurement}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-sm hover:bg-amber-400"
            >
              <Plus className="h-4 w-4" /> Record Measurement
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

      <div className="flex flex-wrap gap-2">
        {[
          ["measurements", `Site Measurements & Bill Builder (${measurements.length})`],
          ["bills", `Contractor RA Bills (${bills.length})`],
          ["masters", `Contractors & Approved BOQ Rates (${workOrders.length})`],
        ].map(([k, label]) => (
          <button
            key={k}
            onClick={() => setSubTab(k as typeof subTab)}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
              subTab === k
                ? "bg-slate-950 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === "measurements" && (
        <div className="space-y-4">
          {previewBill && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase text-amber-800">
                    Auto-Calculated RA Bill Preview ({selectedMeasIds.length} measurements)
                  </div>
                  <div className="mt-1 flex flex-wrap gap-4 text-xs text-slate-800">
                    <span>
                      Gross: <strong>{formatInr(previewBill.grossAmount)}</strong>
                    </span>
                    <span>
                      Adv. Recovery:{" "}
                      <strong className="text-red-700">
                        -{formatInr(previewBill.advanceDeduction)}
                      </strong>
                    </span>
                    <span>
                      Security Dep:{" "}
                      <strong className="text-red-700">
                        -{formatInr(previewBill.securityDeposit)}
                      </strong>
                    </span>
                    <span>
                      TDS:{" "}
                      <strong className="text-red-700">
                        -{formatInr(previewBill.tdsDeduction)}
                      </strong>
                    </span>
                    <span className="text-sm font-extrabold text-emerald-800">
                      Net Payable: {formatInr(previewBill.netPayable)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    placeholder="Other Ded."
                    value={otherDeductions}
                    onChange={(e) => setOtherDeductions(e.target.value)}
                    className="w-24 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <button
                    onClick={handleGenerateBill}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    <Calculator className="h-4 w-4" /> Generate RA Bill
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Bill</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Location & Work</th>
                  <th className="px-4 py-3">Dimensions</th>
                  <th className="px-4 py-3 text-right">Computed Qty</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {measurements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        disabled={m.status === "BILLED"}
                        checked={selectedMeasIds.includes(m.id)}
                        onChange={() => toggleMeas(m.id)}
                      />
                    </td>
                    <td className="px-4 py-3 text-xs">{m.measurementDate}</td>
                    <td className="px-4 py-3 font-medium">{m.locationDesc}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {m.length
                        ? `${m.length} × ${m.breadth} × ${m.height ?? 1}`
                        : "Direct"}
                    </td>
                    <td className="px-4 py-3 text-right font-bold">
                      {m.computedQty} {m.unit}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={m.status} />
                    </td>
                    <td className="px-4 py-3">
                      {m.status === "SUBMITTED" ? (
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => openEditMeasurement(m)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700"
                          >
                            <Edit3 className="h-3 w-3" /> Edit
                          </button>
                          <button
                            onClick={() => handleDeleteMeasurement(m)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700"
                          >
                            <Trash2 className="h-3 w-3" /> Delete
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Billed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === "bills" && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Bill No</th>
                <th className="px-4 py-3">Contractor</th>
                <th className="px-4 py-3 text-right">Gross (₹)</th>
                <th className="px-4 py-3 text-right">Advance</th>
                <th className="px-4 py-3 text-right">Retention</th>
                <th className="px-4 py-3 text-right">TDS</th>
                <th className="px-4 py-3 text-right">Net Payable</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bills.map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-3 font-mono font-bold">{b.billNumber}</td>
                  <td className="px-4 py-3 font-medium">{b.contractorName}</td>
                  <td className="px-4 py-3 text-right">{formatInr(b.grossAmount)}</td>
                  <td className="px-4 py-3 text-right text-red-600">
                    -{formatInr(b.advanceDeduction)}
                  </td>
                  <td className="px-4 py-3 text-right text-red-600">
                    -{formatInr(b.securityDeposit)}
                  </td>
                  <td className="px-4 py-3 text-right text-red-600">
                    -{formatInr(b.tdsDeduction)}
                  </td>
                  <td className="px-4 py-3 text-right font-extrabold text-emerald-700">
                    {formatInr(b.netPayable)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={b.status} />
                  </td>
                  <td className="px-4 py-3 space-x-1.5">
                    <button
                      onClick={() => setPrintBill(b)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold hover:bg-slate-50"
                    >
                      <FileText className="h-3 w-3" /> Print Cert
                    </button>
                    {b.status === "GENERATED" && (
                      <button
                        onClick={() => handleBillStatus(b.id, "approve")}
                        className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        Approve
                      </button>
                    )}
                    {b.status === "APPROVED" && (
                      <button
                        onClick={() => handleBillStatus(b.id, "pay")}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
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
      )}

      {subTab === "masters" && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {contractors.map((c) => (
              <div
                key={c.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs text-sm"
              >
                <div>
                  <div className="font-bold text-slate-900">{c.name}</div>
                  <div className="text-xs text-slate-500">
                    {c.trade} · PAN: {c.pan} · {c.phone}
                  </div>
                  <div className="mt-2 text-xs text-slate-700">
                    Mobilization Advance Balance:{" "}
                    <strong className="text-amber-700">
                      {formatInr(c.mobilizationAdvanceBalance)}
                    </strong>{" "}
                    · Retention {c.defaultRetentionPct}% · TDS {c.defaultTdsPct}%
                  </div>
                </div>
                <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
                  <button
                    onClick={() => openEditContractor(c)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-300 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <Edit3 className="h-3 w-3" /> Edit / Top-up Advance
                  </button>
                  <button
                    onClick={() => handleDeleteContractor(c)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700"
                  >
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">BOQ Code</th>
                  <th className="px-4 py-3">Work Description</th>
                  <th className="px-4 py-3 text-right">Approved Rate</th>
                  <th className="px-4 py-3 text-right">Ret / TDS / Adv</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workOrders.map((wo) => (
                  <tr key={wo.id}>
                    <td className="px-4 py-3 font-mono text-xs font-bold">
                      {wo.itemCode}
                    </td>
                    <td className="px-4 py-3">{wo.description}</td>
                    <td className="px-4 py-3 text-right font-bold">
                      {formatInr(wo.approvedRate)} / {wo.unit}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-slate-600">
                      {wo.retentionPct}% / {wo.tdsPct}% / {wo.advanceRecoveryPct}%
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          onClick={() => openEditWo(wo)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
                        >
                          <Edit3 className="h-3 w-3" /> Edit
                        </button>
                        <button
                          onClick={() => handleDeleteWo(wo)}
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
      )}

      {/* Record / Edit Measurement Modal */}
      <Modal
        open={showMeasModal}
        onClose={() => setShowMeasModal(false)}
        title={
          editingMeas
            ? "Edit Site Measurement"
            : "Record Site Measurement (MB Entry)"
        }
        subtitle="Enter dimensions — quantity multiplies automatically; approved BOQ rates stay protected at Head Office."
      >
        <form onSubmit={handleSaveMeasurement} className="space-y-4">
          {!editingMeas && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Approved Work Order
              </label>
              <select
                value={mWorkOrderId}
                onChange={(e) => setMWorkOrderId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              >
                {workOrders.map((wo) => (
                  <option key={wo.id} value={wo.id}>
                    {wo.itemCode} — {wo.description} (@ {formatInr(wo.approvedRate)}/{wo.unit})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Work Area / Floor
            </label>
            <input
              value={locationDesc}
              onChange={(e) => setLocationDesc(e.target.value)}
              placeholder="e.g. 6th Floor Wing B Slab"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Length
              </label>
              <input
                type="number"
                step="0.01"
                value={length}
                onChange={(e) => setLength(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Breadth
              </label>
              <input
                type="number"
                step="0.01"
                value={breadth}
                onChange={(e) => setBreadth(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Height / Depth
              </label>
              <input
                type="number"
                step="0.01"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="rounded-lg bg-slate-100 p-3 text-xs font-semibold text-slate-800">
            Computed Quantity Preview: <strong>{previewMeasQty}</strong>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowMeasModal(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              {editingMeas ? "Save Changes" : "Submit Measurement"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Contractor Modal */}
      <Modal
        open={showContractorModal}
        onClose={() => setShowContractorModal(false)}
        title={
          editingContractor
            ? `Edit Contractor — ${editingContractor.name}`
            : "Add Subcontractor"
        }
      >
        <form onSubmit={handleSaveContractor} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input
              placeholder="Contractor Name"
              value={cForm.name}
              onChange={(e) => setCForm({ ...cForm, name: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              placeholder="Trade (RCC / Masonry / MEP)"
              value={cForm.trade}
              onChange={(e) => setCForm({ ...cForm, trade: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              placeholder="Phone"
              value={cForm.phone}
              onChange={(e) => setCForm({ ...cForm, phone: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              placeholder="PAN Number"
              value={cForm.pan}
              onChange={(e) => setCForm({ ...cForm, pan: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
              required
            />
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Retention %
              </label>
              <input
                type="number"
                value={cForm.defaultRetentionPct}
                onChange={(e) =>
                  setCForm({ ...cForm, defaultRetentionPct: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Mobilization Advance Balance (₹)
              </label>
              <input
                type="number"
                value={cForm.mobilizationAdvanceBalance}
                onChange={(e) =>
                  setCForm({ ...cForm, mobilizationAdvanceBalance: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowContractorModal(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              {editingContractor ? "Save Contractor" : "Create Contractor"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Work Order Modal */}
      <Modal
        open={showWoModal}
        onClose={() => setShowWoModal(false)}
        title={
          editingWo
            ? `Edit Work Order — ${editingWo.itemCode}`
            : "Add Contractor Work Order (Approved BOQ Rate)"
        }
      >
        <form onSubmit={handleSaveWorkOrder} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <select
              value={woForm.siteId}
              onChange={(e) => setWoForm({ ...woForm, siteId: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={woForm.contractorId}
              onChange={(e) =>
                setWoForm({ ...woForm, contractorId: e.target.value })
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {contractors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              placeholder="BOQ Item Code"
              value={woForm.itemCode}
              onChange={(e) => setWoForm({ ...woForm, itemCode: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              required
            />
            <input
              placeholder="Unit (Sq.ft / Sq.m / Cum)"
              value={woForm.unit}
              onChange={(e) => setWoForm({ ...woForm, unit: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              placeholder="Work Description"
              value={woForm.description}
              onChange={(e) =>
                setWoForm({ ...woForm, description: e.target.value })
              }
              className="col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              type="number"
              placeholder="Approved BOQ Rate (₹)"
              value={woForm.approvedRate}
              onChange={(e) =>
                setWoForm({ ...woForm, approvedRate: e.target.value })
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              type="number"
              placeholder="Advance Recovery %"
              value={woForm.advanceRecoveryPct}
              onChange={(e) =>
                setWoForm({ ...woForm, advanceRecoveryPct: e.target.value })
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowWoModal(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              {editingWo ? "Save Work Order" : "Create Work Order"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable RA Bill Certificate Modal */}
      {printBill && (
        <Modal
          open={Boolean(printBill)}
          onClose={() => setPrintBill(null)}
          title={`CONTRACTOR RA BILL — ${printBill.billNumber}`}
          subtitle={`Contractor: ${printBill.contractorName} · Period: ${printBill.periodStart} to ${printBill.periodEnd}`}
          maxWidth="max-w-3xl"
        >
          <div className="space-y-4">
            <div className="no-print flex justify-end">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Printer className="h-3.5 w-3.5" /> Print / Save PDF
              </button>
            </div>

            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-2.5">Code</th>
                  <th className="p-2.5">Work Description</th>
                  <th className="p-2.5 text-right">Qty</th>
                  <th className="p-2.5 text-right">BOQ Rate</th>
                  <th className="p-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {printBill.lines.map((l, idx) => (
                  <tr key={idx}>
                    <td className="p-2.5 font-mono">{l.itemCode}</td>
                    <td className="p-2.5">{l.description}</td>
                    <td className="p-2.5 text-right">
                      {l.quantity} {l.unit}
                    </td>
                    <td className="p-2.5 text-right">{formatInr(l.approvedRate)}</td>
                    <td className="p-2.5 text-right font-semibold">
                      {formatInr(l.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="space-y-1.5 border-t pt-3 text-sm">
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
              <div className="flex justify-between border-t pt-2 text-base font-extrabold text-emerald-700">
                <span>NET PAYABLE CERTIFICATE</span>
                <span>{formatInr(printBill.netPayable)}</span>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
