import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileUp,
  Plus,
  RefreshCw,
} from "lucide-react";
import type {
  AccountsLedgerEntry,
  BoqItem,
  GstRegisterRecord,
  InventoryStock,
  PurchaseEntry,
  PurchaseRegisterRecord,
  Site,
  Vendor,
} from "@erp/shared";
import { apiRequest, formatInr, uploadFileToErp } from "../api";

export function PurchasePage({
  siteId,
  sites,
}: {
  siteId: string;
  sites: Site[];
}) {
  const [subTab, setSubTab] = useState<
    "entries" | "purchase_reg" | "gst_reg" | "inventory" | "ledger"
  >("entries");
  const [purchases, setPurchases] = useState<PurchaseEntry[]>([]);
  const [purchaseReg, setPurchaseReg] = useState<PurchaseRegisterRecord[]>([]);
  const [gstReg, setGstReg] = useState<GstRegisterRecord[]>([]);
  const [gstSummary, setGstSummary] = useState({
    taxableTotal: 0,
    cgstTotal: 0,
    sgstTotal: 0,
    igstTotal: 0,
    itcTotal: 0,
  });
  const [stock, setStock] = useState<InventoryStock[]>([]);
  const [ledger, setLedger] = useState<AccountsLedgerEntry[]>([]);
  const [ledgerTotals, setLedgerTotals] = useState({
    totalDebit: 0,
    totalCredit: 0,
    isBalanced: true,
  });
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [boqItems, setBoqItems] = useState<BoqItem[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Create Purchase form
  const [formSiteId, setFormSiteId] = useState(siteId !== "ALL" ? siteId : sites[0]?.id ?? "");
  const [vendorId, setVendorId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [gstMode, setGstMode] = useState<"CGST_SGST" | "IGST">("CGST_SGST");
  const [boqItemId, setBoqItemId] = useState("");
  const [materialCode, setMaterialCode] = useState("MAT-CEM-53");
  const [materialName, setMaterialName] = useState("OPC 53 Grade Cement");
  const [unit, setUnit] = useState("Bags");
  const [qty, setQty] = useState("100");
  const [rate, setRate] = useState("385");
  const [gstRatePct, setGstRatePct] = useState("28");
  const [autoPost, setAutoPost] = useState(true);
  const [uploadedFile, setUploadedFile] = useState<{
    id: string;
    fileName: string;
  } | null>(null);

  async function loadAll() {
    setErr("");
    try {
      const [pRes, vRes, bRes, prRes, gstRes, invRes, ledRes] = await Promise.all([
        apiRequest<{ purchases: PurchaseEntry[] }>(`/api/purchases?siteId=${siteId}`),
        apiRequest<{ vendors: Vendor[] }>("/api/vendors"),
        apiRequest<{ items: BoqItem[] }>(`/api/boq?siteId=${siteId}`),
        apiRequest<{ records: PurchaseRegisterRecord[] }>(
          `/api/registers/purchase?siteId=${siteId}`,
        ),
        apiRequest<{
          records: GstRegisterRecord[];
          summary: typeof gstSummary;
        }>(`/api/registers/gst?siteId=${siteId}`).catch(() => ({
          records: [],
          summary: {
            taxableTotal: 0,
            cgstTotal: 0,
            sgstTotal: 0,
            igstTotal: 0,
            itcTotal: 0,
          },
        })),
        apiRequest<{ stock: InventoryStock[] }>(`/api/inventory?siteId=${siteId}`),
        apiRequest<{
          entries: AccountsLedgerEntry[];
          totals: typeof ledgerTotals;
        }>(`/api/accounts/ledger?siteId=${siteId}`).catch(() => ({
          entries: [],
          totals: { totalDebit: 0, totalCredit: 0, isBalanced: true },
        })),
      ]);
      setPurchases(pRes.purchases);
      setVendors(vRes.vendors);
      if (!vendorId && vRes.vendors[0]) setVendorId(vRes.vendors[0].id);
      setBoqItems(bRes.items);
      setPurchaseReg(prRes.records);
      setGstReg(gstRes.records);
      setGstSummary(gstRes.summary);
      setStock(invRes.stock);
      setLedger(ledRes.entries);
      setLedgerTotals(ledRes.totals);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load purchase data");
    }
  }

  useEffect(() => {
    if (siteId !== "ALL") setFormSiteId(siteId);
    else if (!formSiteId && sites[0]) setFormSiteId(sites[0].id);
    loadAll();
  }, [siteId, sites.length]);

  function handleSelectBoq(id: string) {
    setBoqItemId(id);
    const found = boqItems.find((b) => b.id === id);
    if (found) {
      setMaterialCode(found.itemCode);
      setMaterialName(found.materialName);
      setUnit(found.unit);
      setRate(String(found.approvedRate));
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const meta = await uploadFileToErp(file);
      setUploadedFile({ id: meta.id, fileName: meta.fileName });
      setMsg(`Uploaded invoice: ${meta.fileName}`);
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Upload failed");
    }
  }

  async function handleCreatePurchase(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      const res = await apiRequest<{ purchase: PurchaseEntry }>("/api/purchases", {
        method: "POST",
        body: JSON.stringify({
          siteId: formSiteId || sites[0]?.id,
          vendorId,
          invoiceNumber,
          invoiceDate,
          gstMode,
          invoiceFileId: uploadedFile?.id,
          invoiceFileName: uploadedFile?.fileName,
          autoPost,
          items: [
            {
              boqItemId: boqItemId || undefined,
              materialCode,
              materialName,
              unit,
              qty: Number(qty),
              rate: Number(rate),
              gstRatePct: Number(gstRatePct),
            },
          ],
        }),
      });
      setInvoiceNumber("");
      setUploadedFile(null);
      setMsg(
        res.purchase.syncedRegisters
          ? `Purchase ${res.purchase.invoiceNumber} posted & auto-synced to Purchase Register, GST Register, Inventory, and Accounts Ledger!`
          : `Purchase ${res.purchase.invoiceNumber} submitted for approval.`,
      );
      await loadAll();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Failed to save purchase");
    }
  }

  async function handlePost(id: string) {
    setErr("");
    setMsg("");
    try {
      const res = await apiRequest<{ purchase: PurchaseEntry }>(
        `/api/purchases/${id}/post`,
        { method: "POST" },
      );
      setMsg(
        `Posted ${res.purchase.invoiceNumber} -> 4 Registers synchronized atomically!`,
      );
      await loadAll();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Post failed");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            1. Purchase Management & 4-Way Auto-Sync
          </h2>
          <p className="text-sm text-slate-500">
            Single purchase entry updates Purchase Register, Internal GST Register, Site Inventory & Accounts Ledger automatically (Zero AI / No External API).
          </p>
        </div>
        <button
          onClick={loadAll}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {err}
        </div>
      )}

      {/* New Purchase Entry Form */}
      <form
        onSubmit={handleCreatePurchase}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold text-slate-900">
            Enter Purchase Invoice (Single-Entry Automation)
          </h3>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100">
            <FileUp className="h-4 w-4" />
            {uploadedFile ? uploadedFile.fileName : "Upload Invoice PDF/Photo"}
            <input type="file" className="hidden" onChange={handleFileChange} />
          </label>
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Site</label>
            <select
              value={formSiteId}
              onChange={(e) => setFormSiteId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            >
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Vendor</label>
            <select
              value={vendorId}
              onChange={(e) => setVendorId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            >
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.gstin})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Invoice Number
            </label>
            <input
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              placeholder="INV-2026-2055"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Invoice Date & GST Mode
            </label>
            <div className="flex gap-2">
              <input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                required
              />
              <select
                value={gstMode}
                onChange={(e) => setGstMode(e.target.value as "CGST_SGST" | "IGST")}
                className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
              >
                <option value="CGST_SGST">CGST+SGST</option>
                <option value="IGST">IGST</option>
              </select>
            </div>
          </div>
        </div>

        <div className="mt-3 grid gap-3 md:grid-cols-6">
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Link BOQ Material (Optional)
            </label>
            <select
              value={boqItemId}
              onChange={(e) => handleSelectBoq(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">-- Custom / Select BOQ Item --</option>
              {boqItems.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.itemCode} - {b.materialName} ({b.unit})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Material Name
            </label>
            <input
              value={materialName}
              onChange={(e) => setMaterialName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Qty & Unit</label>
            <div className="flex gap-1">
              <input
                type="number"
                step="0.01"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="w-20 rounded-lg border border-slate-300 px-2 py-2 text-sm"
                required
              />
              <input
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                required
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Rate (₹)</label>
            <input
              type="number"
              step="0.01"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">GST %</label>
            <select
              value={gstRatePct}
              onChange={(e) => setGstRatePct(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="0">0%</option>
              <option value="5">5%</option>
              <option value="12">12%</option>
              <option value="18">18%</option>
              <option value="28">28%</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={autoPost}
              onChange={(e) => setAutoPost(e.target.checked)}
              className="rounded border-slate-300"
            />
            Immediately Post & Auto-Sync all 4 registers (Purchase, GST, Inventory, Ledger)
          </label>
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
          >
            <Plus className="h-4 w-4" /> Submit Purchase Entry
          </button>
        </div>
      </form>

      {/* Sub-navigation across the 4 synced registers */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          ["entries", `Purchase Entries (${purchases.length})`],
          ["purchase_reg", `Purchase Register (${purchaseReg.length})`],
          ["gst_reg", `Internal GST Register (${gstReg.length})`],
          ["inventory", `Site Inventory (${stock.length})`],
          ["ledger", `Accounts Ledger (${ledger.length})`],
        ].map(([k, label]) => (
          <button
            key={k}
            onClick={() => setSubTab(k as typeof subTab)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              subTab === k
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === "entries" && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3">Items</th>
                <th className="px-4 py-3 text-right">Taxable</th>
                <th className="px-4 py-3 text-right">GST</th>
                <th className="px-4 py-3 text-right">Grand Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {purchases.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-medium">
                    {p.invoiceNumber}
                    <div className="text-xs text-slate-500">{p.invoiceDate}</div>
                  </td>
                  <td className="px-4 py-3">
                    {p.vendorName}
                    <div className="text-xs text-slate-500">{p.vendorGstin}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {p.items.map((i) => `${i.materialName} (${i.qty} ${i.unit})`).join(", ")}
                  </td>
                  <td className="px-4 py-3 text-right">{formatInr(p.subtotal)}</td>
                  <td className="px-4 py-3 text-right">{formatInr(p.totalGst)}</td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {formatInr(p.grandTotal)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        p.status === "POSTED"
                          ? "bg-emerald-100 text-emerald-800"
                          : p.status === "REJECTED"
                            ? "bg-red-100 text-red-800"
                            : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {p.status} {p.syncedRegisters ? "· 4-Synced" : ""}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {p.status === "SUBMITTED" && (
                      <button
                        onClick={() => handlePost(p.id)}
                        className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Post & 4-Sync
                      </button>
                    )}
                    {p.invoiceFileId && (
                      <a
                        href={`/api/files/${p.invoiceFileId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-2 text-xs text-blue-600 hover:underline"
                      >
                        View File
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === "purchase_reg" && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Invoice No</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3 text-right">Taxable</th>
                <th className="px-4 py-3 text-right">GST</th>
                <th className="px-4 py-3 text-right">Grand Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {purchaseReg.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-medium">{r.invoiceNumber}</td>
                  <td className="px-4 py-3">{r.invoiceDate}</td>
                  <td className="px-4 py-3">{r.vendorName}</td>
                  <td className="px-4 py-3 text-right">{formatInr(r.taxableAmount)}</td>
                  <td className="px-4 py-3 text-right">{formatInr(r.totalGst)}</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatInr(r.grandTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === "gst_reg" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap gap-6 text-sm">
              <div>
                Taxable: <strong>{formatInr(gstSummary.taxableTotal)}</strong>
              </div>
              <div>
                CGST: <strong>{formatInr(gstSummary.cgstTotal)}</strong>
              </div>
              <div>
                SGST: <strong>{formatInr(gstSummary.sgstTotal)}</strong>
              </div>
              <div>
                IGST: <strong>{formatInr(gstSummary.igstTotal)}</strong>
              </div>
              <div className="text-emerald-700">
                Total Internal ITC: <strong>{formatInr(gstSummary.itcTotal)}</strong>
              </div>
            </div>
            <a
              href={`/api/registers/gst?siteId=${siteId}&format=csv`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" /> Export GST CSV
            </a>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Vendor & GSTIN</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3 text-right">Taxable</th>
                  <th className="px-4 py-3 text-right">CGST</th>
                  <th className="px-4 py-3 text-right">SGST</th>
                  <th className="px-4 py-3 text-right">IGST</th>
                  <th className="px-4 py-3 text-right">Total ITC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {gstReg.map((g) => (
                  <tr key={g.id}>
                    <td className="px-4 py-3 font-medium">{g.invoiceNumber}</td>
                    <td className="px-4 py-3">
                      {g.vendorName}
                      <div className="text-xs font-mono text-slate-500">{g.vendorGstin}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">{g.gstMode}</td>
                    <td className="px-4 py-3 text-right">{formatInr(g.taxableAmount)}</td>
                    <td className="px-4 py-3 text-right">{formatInr(g.cgstAmount)}</td>
                    <td className="px-4 py-3 text-right">{formatInr(g.sgstAmount)}</td>
                    <td className="px-4 py-3 text-right">{formatInr(g.igstAmount)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                      {formatInr(g.totalItcGst)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === "inventory" && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Material</th>
                <th className="px-4 py-3 text-right">Purchased</th>
                <th className="px-4 py-3 text-right">Consumed</th>
                <th className="px-4 py-3 text-right">Current Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stock.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-mono text-xs">{s.materialCode}</td>
                  <td className="px-4 py-3 font-medium">{s.materialName}</td>
                  <td className="px-4 py-3 text-right">
                    {s.totalPurchasedQty} {s.unit}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {s.totalConsumedQty} {s.unit}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-slate-900">
                    {s.currentQty} {s.unit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === "ledger" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-sm">
            <div className="flex gap-6">
              <span>
                Total Debit: <strong>{formatInr(ledgerTotals.totalDebit)}</strong>
              </span>
              <span>
                Total Credit: <strong>{formatInr(ledgerTotals.totalCredit)}</strong>
              </span>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                ledgerTotals.isBalanced
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-red-100 text-red-800"
              }`}
            >
              {ledgerTotals.isBalanced ? "Double-Entry Balanced ✓" : "Out of Balance"}
            </span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Voucher</th>
                  <th className="px-4 py-3">Account Head</th>
                  <th className="px-4 py-3">Narration</th>
                  <th className="px-4 py-3 text-right">Debit (₹)</th>
                  <th className="px-4 py-3 text-right">Credit (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3 font-mono text-xs">{l.voucherNo}</td>
                    <td className="px-4 py-3 font-medium">{l.accountHead}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{l.narration}</td>
                    <td className="px-4 py-3 text-right">
                      {l.debit > 0 ? formatInr(l.debit) : "-"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {l.credit > 0 ? formatInr(l.credit) : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
