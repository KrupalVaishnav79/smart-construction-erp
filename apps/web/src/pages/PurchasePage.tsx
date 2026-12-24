import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Edit3,
  FileUp,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import {
  calculatePurchaseTotals,
  type AccountsLedgerEntry,
  type BoqItem,
  type GstRegisterRecord,
  type InventoryStock,
  type MaterialMaster,
  type PurchaseEntry,
  type PurchaseRegisterRecord,
  type Site,
  type UnitMaster,
  type Vendor,
} from "@erp/shared";
import { apiRequest, formatInr, uploadFileToErp } from "../api";
import { Modal, PageHeader, StatusBadge } from "../components/UiKit";
import { PrintablePurchaseVoucher } from "../components/PrintDocuments";

interface LineDraft {
  boqItemId: string;
  materialCode: string;
  materialName: string;
  unit: string;
  qty: string;
  rate: string;
  gstRatePct: string;
}

export function PurchasePage({
  siteId,
  sites,
  quickAction,
  activeSection = "entries",
}: {
  siteId: string;
  sites: Site[];
  quickAction?: { tab: string; modal: string; nonce: number } | null;
  activeSection?:
    | "entries"
    | "purchase_reg"
    | "gst_reg"
    | "inventory"
    | "ledger"
    | "vendors";
}) {
  const subTab = activeSection;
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
  const [vendorSummary, setVendorSummary] = useState<
    Array<{
      vendorId: string;
      vendorName: string;
      invoiceCount: number;
      taxable: number;
      gst: number;
      totalPayable: number;
    }>
  >([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [boqItems, setBoqItems] = useState<BoqItem[]>([]);
  const [materialsMaster, setMaterialsMaster] = useState<MaterialMaster[]>([]);
  const [unitsMaster, setUnitsMaster] = useState<UnitMaster[]>([]);
  const [printPurchase, setPrintPurchase] = useState<PurchaseEntry | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Purchase Invoice Modal (Create / Edit)
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<PurchaseEntry | null>(null);
  const [formSiteId, setFormSiteId] = useState(
    siteId !== "ALL" ? siteId : sites[0]?.id ?? "",
  );
  const [vendorId, setVendorId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [gstMode, setGstMode] = useState<"CGST_SGST" | "IGST">("CGST_SGST");
  const [autoPost, setAutoPost] = useState(true);
  const [notes, setNotes] = useState("");
  const [uploadedFile, setUploadedFile] = useState<{
    id: string;
    fileName: string;
  } | null>(null);
  const [lines, setLines] = useState<LineDraft[]>([
    {
      boqItemId: "",
      materialCode: "MAT-CEM-53",
      materialName: "OPC 53 Grade Cement",
      unit: "Bags",
      qty: "100",
      rate: "385",
      gstRatePct: "28",
    },
  ]);

  // Vendor Modal (Create / Edit)
  const [showVendorModal, setShowVendorModal] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [vendorForm, setVendorForm] = useState({
    name: "",
    gstin: "",
    phone: "+91 ",
    email: "",
    address: "",
    category: "Cement & Aggregates",
  });

  async function loadAll() {
    setErr("");
    try {
      const [pRes, vRes, bRes, prRes, gstRes, invRes, ledRes, vsRes, mRes] =
        await Promise.all([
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
          apiRequest<{ vendors: typeof vendorSummary }>(
            `/api/accounts/vendor-summary?siteId=${siteId}`,
          ).catch(() => ({ vendors: [] })),
          apiRequest<{ materials: MaterialMaster[]; units: UnitMaster[] }>(
            "/api/masters/all",
          ).catch(() => ({ materials: [], units: [] })),
        ]);
      setPurchases(pRes.purchases);
      setVendors(vRes.vendors);
      if (!vendorId && vRes.vendors[0]) setVendorId(vRes.vendors[0].id);
      setBoqItems(bRes.items);
      setMaterialsMaster(mRes.materials);
      setUnitsMaster(mRes.units);
      setPurchaseReg(prRes.records);
      setGstReg(gstRes.records);
      setGstSummary(gstRes.summary);
      setStock(invRes.stock);
      setLedger(ledRes.entries);
      setLedgerTotals(ledRes.totals);
      setVendorSummary(vsRes.vendors);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load purchase data");
    }
  }

  useEffect(() => {
    if (siteId !== "ALL") setFormSiteId(siteId);
    else if (!formSiteId && sites[0]) setFormSiteId(sites[0].id);
    loadAll();
  }, [siteId, sites.length]);

  useEffect(() => {
    if (
      quickAction?.tab === "vendors" ||
      (quickAction?.tab === "purchase" && quickAction.modal === "vendor")
    ) {
      openNewVendorModal();
    } else if (quickAction?.tab === "purchase") {
      openNewPurchaseModal();
    }
  }, [quickAction?.nonce]);

  function openNewPurchaseModal() {
    setEditingPurchase(null);
    setInvoiceNumber("");
    setNotes("");
    setUploadedFile(null);
    setAutoPost(true);
    setLines([
      {
        boqItemId: "",
        materialCode: "MAT-CEM-53",
        materialName: "OPC 53 Grade Cement",
        unit: "Bags",
        qty: "100",
        rate: "385",
        gstRatePct: "28",
      },
    ]);
    setShowPurchaseModal(true);
  }

  function openEditPurchaseModal(p: PurchaseEntry) {
    setEditingPurchase(p);
    setFormSiteId(p.siteId);
    setVendorId(p.vendorId);
    setInvoiceNumber(p.invoiceNumber);
    setInvoiceDate(p.invoiceDate);
    setGstMode(p.gstMode);
    setNotes(p.notes ?? "");
    setAutoPost(false);
    setUploadedFile(
      p.invoiceFileId
        ? { id: p.invoiceFileId, fileName: p.invoiceFileName ?? "invoice" }
        : null,
    );
    setLines(
      p.items.map((i) => ({
        boqItemId: i.boqItemId ?? "",
        materialCode: i.materialCode,
        materialName: i.materialName,
        unit: i.unit,
        qty: String(i.qty),
        rate: String(i.rate),
        gstRatePct: String(i.gstRatePct),
      })),
    );
    setShowPurchaseModal(true);
  }

  function openNewVendorModal() {
    setEditingVendor(null);
    setVendorForm({
      name: "",
      gstin: "",
      phone: "+91 ",
      email: "",
      address: "",
      category: "Cement & Aggregates",
    });
    setShowVendorModal(true);
  }

  function openEditVendorModal(v: Vendor) {
    setEditingVendor(v);
    setVendorForm({
      name: v.name,
      gstin: v.gstin,
      phone: v.phone,
      email: v.email,
      address: v.address,
      category: v.category,
    });
    setShowVendorModal(true);
  }

  function updateLine(idx: number, patch: Partial<LineDraft>) {
    setLines((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)),
    );
  }

  function handleSelectBoq(idx: number, id: string) {
    const found = boqItems.find((b) => b.id === id);
    if (found) {
      updateLine(idx, {
        boqItemId: found.id,
        materialCode: found.itemCode,
        materialName: found.materialName,
        unit: found.unit,
        rate: String(found.approvedRate),
      });
    } else {
      updateLine(idx, { boqItemId: "" });
    }
  }

  function handleSelectMaterialMaster(idx: number, matId: string) {
    const found = materialsMaster.find((m) => m.id === matId);
    if (found) {
      updateLine(idx, {
        materialCode: found.materialCode,
        materialName: found.name,
        unit: found.unit,
        rate: String(found.defaultRate),
        gstRatePct: String(found.gstRatePct),
      });
    }
  }

  const liveTotals = calculatePurchaseTotals(
    lines.map((l) => ({
      boqItemId: l.boqItemId || undefined,
      materialCode: l.materialCode || "MAT",
      materialName: l.materialName || "Item",
      unit: l.unit || "Nos",
      qty: Math.max(0, Number(l.qty || 0)),
      rate: Math.max(0, Number(l.rate || 0)),
      gstRatePct: Math.max(0, Number(l.gstRatePct || 0)),
    })),
    gstMode,
  );

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const meta = await uploadFileToErp(file);
      setUploadedFile({ id: meta.id, fileName: meta.fileName });
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Upload failed");
    }
  }

  async function handleSavePurchase(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const payload = {
      siteId: formSiteId || sites[0]?.id,
      vendorId,
      invoiceNumber,
      invoiceDate,
      gstMode,
      invoiceFileId: uploadedFile?.id,
      invoiceFileName: uploadedFile?.fileName,
      notes,
      autoPost,
      items: lines.map((l) => ({
        boqItemId: l.boqItemId || undefined,
        materialCode: l.materialCode,
        materialName: l.materialName,
        unit: l.unit,
        qty: Number(l.qty),
        rate: Number(l.rate),
        gstRatePct: Number(l.gstRatePct),
      })),
    };
    try {
      if (editingPurchase) {
        const res = await apiRequest<{ purchase: PurchaseEntry }>(
          `/api/purchases/${editingPurchase.id}`,
          { method: "PATCH", body: JSON.stringify(payload) },
        );
        setMsg(`Updated invoice ${res.purchase.invoiceNumber}.`);
      } else {
        const res = await apiRequest<{ purchase: PurchaseEntry }>("/api/purchases", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setMsg(
          res.purchase.syncedRegisters
            ? `Invoice ${res.purchase.invoiceNumber} posted & 4-Way Synced to Purchase Register, GST Register, Inventory & Accounts Ledger!`
            : `Invoice ${res.purchase.invoiceNumber} submitted for Head Office approval.`,
        );
      }
      setShowPurchaseModal(false);
      await loadAll();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Failed to save purchase");
    }
  }

  async function handleDeletePurchase(p: PurchaseEntry) {
    setErr("");
    setMsg("");
    try {
      await apiRequest(`/api/purchases/${p.id}`, { method: "DELETE" });
      setMsg(`Deleted unposted invoice ${p.invoiceNumber}.`);
      await loadAll();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Delete failed");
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

  async function handleSaveVendor(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      if (editingVendor) {
        await apiRequest(`/api/vendors/${editingVendor.id}`, {
          method: "PATCH",
          body: JSON.stringify(vendorForm),
        });
        setMsg(`Updated vendor '${vendorForm.name}'.`);
      } else {
        const res = await apiRequest<{ vendor: Vendor }>("/api/vendors", {
          method: "POST",
          body: JSON.stringify(vendorForm),
        });
        setMsg(`Vendor '${res.vendor.name}' added to Vendor Master.`);
      }
      setShowVendorModal(false);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to save vendor");
    }
  }

  async function handleDeleteVendor(v: Vendor) {
    setErr("");
    setMsg("");
    try {
      await apiRequest(`/api/vendors/${v.id}`, { method: "DELETE" });
      setMsg(`Deleted vendor '${v.name}'.`);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Delete vendor failed");
    }
  }

  const filteredPurchases = purchases.filter(
    (p) =>
      !searchTerm.trim() ||
      `${p.invoiceNumber} ${p.vendorName} ${p.vendorGstin}`
        .toLowerCase()
        .includes(searchTerm.toLowerCase()),
  );

  const headerMeta: Record<
    typeof subTab,
    { title: string; subtitle: string }
  > = {
    entries: {
      title: `Purchase Invoices & 4-Register Sync (${purchases.length})`,
      subtitle:
        "Add, edit, or post multi-line invoices — posting automatically updates Purchase Register, GST Register, Inventory & Ledger.",
    },
    purchase_reg: {
      title: `Purchase Register (${purchaseReg.length})`,
      subtitle:
        "Chronological voucher book synchronized automatically from verified purchase postings, with CSV export.",
    },
    gst_reg: {
      title: `Internal GST ITC Register (${gstReg.length})`,
      subtitle:
        "Internal CGST, SGST & IGST Input Tax Credit ledger (no external GST or E-Way Bill APIs required).",
    },
    inventory: {
      title: `Site Material Inventory Stock (${stock.length})`,
      subtitle:
        "Real-time inward stock balances updated automatically upon purchase invoice posting.",
    },
    ledger: {
      title: `Double-Entry Accounts Ledger & Payables (${ledger.length})`,
      subtitle:
        "Balanced Dr/Cr voucher postings and supplier-wise payable balances generated automatically.",
    },
    vendors: {
      title: `Vendor / Supplier Master Directory (${vendors.length})`,
      subtitle:
        "Manage approved material suppliers, GSTIN records, billing addresses, and payable balances.",
    },
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={headerMeta[subTab].title}
        subtitle={headerMeta[subTab].subtitle}
        actions={
          <>
            <button
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" /> Refresh
            </button>
            {subTab === "vendors" && (
              <button
                onClick={openNewVendorModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-sm hover:bg-amber-400"
              >
                <Plus className="h-4 w-4" /> Add Vendor
              </button>
            )}
            {subTab === "entries" && (
              <>
                <button
                  onClick={openNewVendorModal}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Plus className="h-4 w-4" /> Add Vendor
                </button>
                <button
                  onClick={openNewPurchaseModal}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-sm hover:bg-amber-400"
                >
                  <Plus className="h-4 w-4" /> New Purchase Invoice
                </button>
              </>
            )}
          </>
        }
      />

      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-medium text-red-700">
          {err}
        </div>
      )}

      {subTab === "entries" && (
        <div className="flex justify-end">
          <div className="relative w-full max-w-xs">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search invoice or vendor..."
              className="w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
        </div>
      )}

      {subTab === "entries" && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3">Line Items</th>
                <th className="px-4 py-3 text-right">Taxable</th>
                <th className="px-4 py-3 text-right">GST</th>
                <th className="px-4 py-3 text-right">Grand Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPurchases.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-semibold">
                    {p.invoiceNumber}
                    <div className="text-xs font-normal text-slate-500">
                      {p.invoiceDate}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {p.vendorName}
                    <div className="font-mono text-xs text-slate-500">
                      {p.vendorGstin}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {p.items
                      .map((i) => `${i.materialName} (${i.qty} ${i.unit})`)
                      .join(", ")}
                  </td>
                  <td className="px-4 py-3 text-right">{formatInr(p.subtotal)}</td>
                  <td className="px-4 py-3 text-right">{formatInr(p.totalGst)}</td>
                  <td className="px-4 py-3 text-right font-bold">
                    {formatInr(p.grandTotal)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      status={p.status}
                      label={p.syncedRegisters ? "POSTED · 4-SYNCED" : p.status}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPrintPurchase(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Printer className="h-3 w-3" /> Print Voucher
                      </button>
                      {p.status !== "POSTED" && (
                        <>
                          <button
                            onClick={() => openEditPurchaseModal(p)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Edit3 className="h-3 w-3" /> Edit
                          </button>
                          <button
                            onClick={() => handleDeletePurchase(p)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                          >
                            <Trash2 className="h-3 w-3" /> Delete
                          </button>
                        </>
                      )}
                      {p.status === "SUBMITTED" && (
                        <button
                          onClick={() => handlePost(p.id)}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Post & 4-Sync
                        </button>
                      )}
                      {p.invoiceFileId && (
                        <a
                          href={`/api/files/${p.invoiceFileId}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-medium text-blue-600 hover:underline"
                        >
                          File
                        </a>
                      )}
                      {p.status === "POSTED" && !p.invoiceFileId && (
                        <span className="text-xs text-slate-400">Locked (Synced)</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === "purchase_reg" && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <a
              href={`/api/registers/purchase?siteId=${siteId}&format=csv`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" /> Export Purchase Register CSV
            </a>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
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
                    <td className="px-4 py-3 font-semibold">{r.invoiceNumber}</td>
                    <td className="px-4 py-3">{r.invoiceDate}</td>
                    <td className="px-4 py-3">{r.vendorName}</td>
                    <td className="px-4 py-3 text-right">{formatInr(r.taxableAmount)}</td>
                    <td className="px-4 py-3 text-right">{formatInr(r.totalGst)}</td>
                    <td className="px-4 py-3 text-right font-bold">
                      {formatInr(r.grandTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === "gst_reg" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" /> Export GST CSV
            </a>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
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
                    <td className="px-4 py-3 font-semibold">{g.invoiceNumber}</td>
                    <td className="px-4 py-3">
                      {g.vendorName}
                      <div className="font-mono text-xs text-slate-500">
                        {g.vendorGstin}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">{g.gstMode}</td>
                    <td className="px-4 py-3 text-right">{formatInr(g.taxableAmount)}</td>
                    <td className="px-4 py-3 text-right">{formatInr(g.cgstAmount)}</td>
                    <td className="px-4 py-3 text-right">{formatInr(g.sgstAmount)}</td>
                    <td className="px-4 py-3 text-right">{formatInr(g.igstAmount)}</td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">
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
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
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
                  <td className="px-4 py-3 font-semibold">{s.materialName}</td>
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
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-xs">
            <div className="flex flex-wrap gap-6">
              <span>
                Total Debit: <strong>{formatInr(ledgerTotals.totalDebit)}</strong>
              </span>
              <span>
                Total Credit: <strong>{formatInr(ledgerTotals.totalCredit)}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  ledgerTotals.isBalanced
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-red-100 text-red-800"
                }`}
              >
                {ledgerTotals.isBalanced ? "Double-Entry Balanced ✓" : "Out of Balance"}
              </span>
              <a
                href={`/api/accounts/ledger?siteId=${siteId}&format=csv`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Download className="h-3.5 w-3.5" /> Ledger CSV
              </a>
            </div>
          </div>

          {vendorSummary.length > 0 && (
            <div className="grid gap-3 md:grid-cols-3">
              {vendorSummary.map((vs) => (
                <div
                  key={vs.vendorId}
                  className="rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-xs"
                >
                  <div className="font-bold text-slate-900">{vs.vendorName}</div>
                  <div className="mt-1 text-slate-500">
                    {vs.invoiceCount} posted invoice(s)
                  </div>
                  <div className="mt-2 text-sm font-extrabold text-amber-700">
                    Payable: {formatInr(vs.totalPayable)}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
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
                    <td className="px-4 py-3 font-semibold">{l.accountHead}</td>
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

      {subTab === "vendors" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={openNewVendorModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" /> Add Supplier / Vendor
            </button>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {vendors.map((v) => (
              <div
                key={v.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div>
                  <div className="font-bold text-slate-900">{v.name}</div>
                  <div className="mt-0.5 font-mono text-xs text-amber-700">
                    GSTIN: {v.gstin}
                  </div>
                  <div className="mt-2 space-y-1 text-xs text-slate-600">
                    <div>Category: {v.category}</div>
                    <div>Phone: {v.phone}</div>
                    <div>Address: {v.address}</div>
                  </div>
                </div>
                <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                  <button
                    onClick={() => openEditVendorModal(v)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-300 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3 w-3" /> Edit
                  </button>
                  <button
                    onClick={() => handleDeleteVendor(v)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Multi-Line Purchase Invoice Modal (Create & Edit) */}
      <Modal
        open={showPurchaseModal}
        onClose={() => setShowPurchaseModal(false)}
        title={
          editingPurchase
            ? `Edit Purchase Invoice — ${editingPurchase.invoiceNumber}`
            : "New Purchase Invoice Entry"
        }
        subtitle="Add multiple material lines; posting updates Purchase Register, GST Register, Inventory & Ledger automatically."
        maxWidth="max-w-4xl"
      >
        <form onSubmit={handleSavePurchase} className="space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Project Site
              </label>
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
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Supplier / Vendor
              </label>
              <select
                value={vendorId}
                onChange={(e) => setVendorId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              >
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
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
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Date & GST Mode
              </label>
              <div className="flex gap-1.5">
                <input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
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

          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-slate-600">
                Invoice Material Line Items
              </span>
              <button
                type="button"
                onClick={() =>
                  setLines((prev) => [
                    ...prev,
                    {
                      boqItemId: "",
                      materialCode: "MAT-ITEM",
                      materialName: "",
                      unit: "Nos",
                      qty: "1",
                      rate: "0",
                      gstRatePct: "18",
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-xs border border-slate-200"
              >
                <Plus className="h-3.5 w-3.5" /> Add Line
              </button>
            </div>
            {lines.map((line, idx) => (
              <div
                key={idx}
                className="grid gap-2 rounded-lg border border-slate-200 bg-white p-2.5 md:grid-cols-12"
              >
                <div className="md:col-span-3 space-y-1">
                  <select
                    aria-label="Material Master Reference"
                    onChange={(e) => handleSelectMaterialMaster(idx, e.target.value)}
                    defaultValue=""
                    className="w-full rounded border border-amber-300 bg-amber-50/40 px-2 py-1 text-[11px] font-medium text-slate-800"
                  >
                    <option value="">-- Material Master Catalog --</option>
                    {materialsMaster.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.materialCode} · {m.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={line.boqItemId}
                    onChange={(e) => handleSelectBoq(idx, e.target.value)}
                    className="w-full rounded border border-slate-300 px-2 py-1 text-[11px]"
                  >
                    <option value="">-- Link BOQ Item (Opt) --</option>
                    {boqItems.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.itemCode} · {b.materialName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-3 flex flex-col justify-center">
                  <input
                    placeholder="Material Name"
                    value={line.materialName}
                    onChange={(e) =>
                      updateLine(idx, { materialName: e.target.value })
                    }
                    className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                    required
                  />
                </div>
                <div className="md:col-span-2 flex items-center gap-1">
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Qty"
                    value={line.qty}
                    onChange={(e) => updateLine(idx, { qty: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                    required
                  />
                  <select
                    aria-label="Unit Master"
                    value={line.unit}
                    onChange={(e) => updateLine(idx, { unit: e.target.value })}
                    className="w-20 rounded border border-slate-300 px-1 py-1.5 text-xs"
                    required
                  >
                    {!unitsMaster.some((u) => u.code === line.unit) && line.unit && (
                      <option value={line.unit}>{line.unit}</option>
                    )}
                    {unitsMaster.map((u) => (
                      <option key={u.id} value={u.code}>
                        {u.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2 flex items-center">
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Rate ₹"
                    value={line.rate}
                    onChange={(e) => updateLine(idx, { rate: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                    required
                  />
                </div>
                <div className="md:col-span-2 flex items-center gap-1">
                  <select
                    value={line.gstRatePct}
                    onChange={(e) =>
                      updateLine(idx, { gstRatePct: e.target.value })
                    }
                    className="w-full rounded border border-slate-300 px-1.5 py-1.5 text-xs"
                  >
                    <option value="0">0%</option>
                    <option value="5">5%</option>
                    <option value="12">12%</option>
                    <option value="18">18%</option>
                    <option value="28">28%</option>
                  </select>
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setLines((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="rounded p-1 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-900">
              <FileUp className="h-4 w-4" />
              {uploadedFile ? uploadedFile.fileName : "Upload Invoice PDF / Photo"}
              <input type="file" className="hidden" onChange={handleFileChange} />
            </label>
            <div className="flex flex-wrap gap-4 text-slate-800">
              <span>
                Taxable: <strong>{formatInr(liveTotals.subtotal)}</strong>
              </span>
              <span>
                GST: <strong>{formatInr(liveTotals.totalGst)}</strong>
              </span>
              <span className="text-sm font-extrabold text-slate-950">
                Grand Total: {formatInr(liveTotals.grandTotal)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {!editingPurchase ? (
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={autoPost}
                  onChange={(e) => setAutoPost(e.target.checked)}
                />
                Immediately Post & Auto-Sync all 4 registers (Purchase, GST, Inventory, Ledger)
              </label>
            ) : (
              <span className="text-xs text-slate-500">
                Save draft changes, then click Post & 4-Sync in table.
              </span>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowPurchaseModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-amber-600 px-5 py-2 text-sm font-bold text-white hover:bg-amber-700"
              >
                {editingPurchase ? "Save Invoice Changes" : "Submit Purchase Entry"}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Vendor Modal */}
      <Modal
        open={showVendorModal}
        onClose={() => setShowVendorModal(false)}
        title={
          editingVendor
            ? `Edit Vendor — ${editingVendor.name}`
            : "Add New Material Supplier / Vendor"
        }
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveVendor} className="space-y-3">
          <input
            placeholder="Vendor / Company Name"
            value={vendorForm.name}
            onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              placeholder="GSTIN (e.g. 24AABCS...)"
              value={vendorForm.gstin}
              onChange={(e) =>
                setVendorForm({ ...vendorForm, gstin: e.target.value.toUpperCase() })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
              required
            />
            <input
              placeholder="Phone"
              value={vendorForm.phone}
              onChange={(e) =>
                setVendorForm({ ...vendorForm, phone: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="email"
              placeholder="Email (optional)"
              value={vendorForm.email}
              onChange={(e) =>
                setVendorForm({ ...vendorForm, email: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              placeholder="Material Category"
              value={vendorForm.category}
              onChange={(e) =>
                setVendorForm({ ...vendorForm, category: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <input
            placeholder="Full Billing Address"
            value={vendorForm.address}
            onChange={(e) =>
              setVendorForm({ ...vendorForm, address: e.target.value })
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowVendorModal(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              {editingVendor ? "Save Vendor Changes" : "Save Vendor"}
            </button>
          </div>
        </form>
      </Modal>

      {printPurchase && (
        <PrintablePurchaseVoucher
          purchase={printPurchase}
          site={sites.find((s) => s.id === printPurchase.siteId)}
          onClose={() => setPrintPurchase(null)}
        />
      )}
    </div>
  );
}
