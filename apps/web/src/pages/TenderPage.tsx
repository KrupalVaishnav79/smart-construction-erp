import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, FileUp, Plus, ShieldAlert } from "lucide-react";
import type { BgEmdRecord, Tender } from "@erp/shared";
import { apiRequest, formatInr, uploadFileToErp } from "../api";
import { Modal, PageHeader, StatusBadge } from "../components/UiKit";

interface EnrichedTender extends Tender {
  checklistSummary: {
    totalRequired: number;
    verifiedCount: number;
    missingItems: Array<{
      id: string;
      documentName: string;
      uploaded: boolean;
      verified: boolean;
    }>;
    completionPct: number;
    isReady: boolean;
  };
}

interface EnrichedBgEmd extends BgEmdRecord {
  expiryInfo: {
    daysRemaining: number;
    expiryAlertLevel: string;
  };
}

export function TenderPage() {
  const [tenders, setTenders] = useState<EnrichedTender[]>([]);
  const [bgEmds, setBgEmds] = useState<EnrichedBgEmd[]>([]);
  const [customDocByTender, setCustomDocByTender] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Create Tender Modal
  const [showTenderModal, setShowTenderModal] = useState(false);
  const [tenderForm, setTenderForm] = useState({
    tenderNo: "",
    title: "",
    authority: "",
    location: "",
    estimatedValue: "85000000",
    submissionDeadline: new Date(Date.now() + 14 * 86400000)
      .toISOString()
      .slice(0, 10),
  });

  // Create BG/EMD Modal
  const [showBgModal, setShowBgModal] = useState(false);
  const [tenderId, setTenderId] = useState("");
  const [instrumentType, setInstrumentType] = useState<"BG" | "EMD">("BG");
  const [instrumentNumber, setInstrumentNumber] = useState("");
  const [bankName, setBankName] = useState("ICICI Bank");
  const [amount, setAmount] = useState("500000");
  const [expiryDate, setExpiryDate] = useState(
    new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
  );

  async function loadAll() {
    try {
      const [tRes, bRes] = await Promise.all([
        apiRequest<{ tenders: EnrichedTender[] }>("/api/tenders"),
        apiRequest<{ records: EnrichedBgEmd[] }>("/api/bg-emd"),
      ]);
      setTenders(tRes.tenders);
      if (!tenderId && tRes.tenders[0]) setTenderId(tRes.tenders[0].id);
      setBgEmds(bRes.records);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load tenders");
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleCreateTender(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      const res = await apiRequest<{ tender: EnrichedTender }>("/api/tenders", {
        method: "POST",
        body: JSON.stringify({
          ...tenderForm,
          estimatedValue: Number(tenderForm.estimatedValue),
        }),
      });
      setShowTenderModal(false);
      setTenderForm({
        tenderNo: "",
        title: "",
        authority: "",
        location: "",
        estimatedValue: "85000000",
        submissionDeadline: new Date(Date.now() + 14 * 86400000)
          .toISOString()
          .slice(0, 10),
      });
      setMsg(`Created tender ${res.tender.tenderNo} with default document checklist.`);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to create tender");
    }
  }

  async function handleAddCustomDoc(tId: string) {
    const docName = customDocByTender[tId]?.trim();
    if (!docName) return;
    try {
      await apiRequest(`/api/tenders/${tId}/checklist`, {
        method: "POST",
        body: JSON.stringify({ documentName: docName, required: true }),
      });
      setCustomDocByTender((prev) => ({ ...prev, [tId]: "" }));
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to add document");
    }
  }

  async function handleChecklistUpload(
    tId: string,
    itemId: string,
    file: File,
  ) {
    setErr("");
    setMsg("");
    try {
      const uploaded = await uploadFileToErp(file);
      await apiRequest(`/api/tenders/${tId}/checklist/${itemId}`, {
        method: "POST",
        body: JSON.stringify({
          uploadedFileId: uploaded.id,
          uploadedFileName: uploaded.fileName,
          verified: true,
        }),
      });
      setMsg(`Uploaded & verified document: ${uploaded.fileName}`);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Document upload failed");
    }
  }

  async function handleStatusChange(tId: string, status: Tender["status"]) {
    await apiRequest(`/api/tenders/${tId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    await loadAll();
  }

  async function handleAddBgEmd(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      await apiRequest("/api/bg-emd", {
        method: "POST",
        body: JSON.stringify({
          tenderId,
          instrumentType,
          instrumentNumber,
          bankName,
          amount: Number(amount),
          issueDate: new Date().toISOString().slice(0, 10),
          expiryDate,
        }),
      });
      setInstrumentNumber("");
      setShowBgModal(false);
      setMsg("BG/EMD instrument added with automated expiry reminders.");
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to add BG/EMD");
    }
  }

  async function handleReleaseBg(id: string) {
    await apiRequest(`/api/bg-emd/${id}/release`, { method: "POST" });
    await loadAll();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="4. Tender Management, Checklists & BG/EMD Expiry Alerts"
        subtitle="Predefined & custom document checklist verification, missing document detection, and automated BG/EMD expiry reminders."
        actions={
          <>
            <button
              onClick={() => setShowBgModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800"
            >
              <Plus className="h-4 w-4" /> Add BG / EMD
            </button>
            <button
              onClick={() => setShowTenderModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-sm hover:bg-amber-400"
            >
              <Plus className="h-4 w-4" /> New Tender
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

      {/* Tender Cards */}
      {tenders.map((t) => (
        <div
          key={t.id}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
            <div>
              <div className="text-xs font-mono font-bold text-amber-700">
                {t.tenderNo} · {t.authority}
              </div>
              <h3 className="text-lg font-bold text-slate-900">{t.title}</h3>
              <div className="text-xs text-slate-500">
                {t.location} · Value: {formatInr(t.estimatedValue)} · Deadline:{" "}
                <strong>{t.submissionDeadline}</strong>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={t.status}
                onChange={(e) =>
                  handleStatusChange(t.id, e.target.value as Tender["status"])
                }
                className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold"
              >
                <option value="PREPARATION">PREPARATION</option>
                <option value="SUBMITTED">SUBMITTED</option>
                <option value="WON">WON</option>
                <option value="LOST">LOST</option>
              </select>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  t.checklistSummary.isReady
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-red-100 text-red-800"
                }`}
              >
                {t.checklistSummary.isReady
                  ? "100% READY TO SUBMIT"
                  : `${t.checklistSummary.completionPct}% · ${t.checklistSummary.missingItems.length} MISSING`}
              </span>
            </div>
          </div>

          {!t.checklistSummary.isReady && (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertCircle className="h-4 w-4" /> Missing / Unverified Documents:
              </div>
              <ul className="mt-1 list-disc pl-5">
                {t.checklistSummary.missingItems.map((m) => (
                  <li key={m.id}>{m.documentName}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-4 divide-y divide-slate-100">
            {t.checklist.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
              >
                <div className="flex items-center gap-2">
                  {c.verified ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-red-500" />
                  )}
                  <span
                    className={
                      c.verified ? "text-slate-800" : "font-semibold text-red-700"
                    }
                  >
                    {c.documentName}
                  </span>
                  {c.uploadedFileName && (
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                      {c.uploadedFileName}
                    </span>
                  )}
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <FileUp className="h-3.5 w-3.5" />
                  {c.uploadedFileId ? "Replace & Verify" : "Upload & Verify"}
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleChecklistUpload(t.id, c.id, f);
                    }}
                  />
                </label>
              </div>
            ))}
          </div>

          {/* Add Custom Checklist Requirement */}
          <div className="mt-3 flex gap-2 border-t pt-3">
            <input
              placeholder="Add custom checklist document (e.g. Machinery Ownership Affidavit)..."
              value={customDocByTender[t.id] ?? ""}
              onChange={(e) =>
                setCustomDocByTender((prev) => ({ ...prev, [t.id]: e.target.value }))
              }
              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => handleAddCustomDoc(t.id)}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
            >
              Add Document
            </button>
          </div>
        </div>
      ))}

      {/* BG / EMD Register */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="mb-3 text-sm font-bold text-slate-900">
          BG / EMD Register & Automated Expiry Tracking
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Type</th>
                <th className="px-3 py-2.5">Number & Tender</th>
                <th className="px-3 py-2.5">Bank</th>
                <th className="px-3 py-2.5 text-right">Amount</th>
                <th className="px-3 py-2.5">Expiry Date</th>
                <th className="px-3 py-2.5">Alert</th>
                <th className="px-3 py-2.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bgEmds.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2.5 font-bold">{r.instrumentType}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-mono text-xs font-bold">
                      {r.instrumentNumber}
                    </div>
                    <div className="text-xs text-slate-500">{r.tenderNo}</div>
                  </td>
                  <td className="px-3 py-2.5">{r.bankName}</td>
                  <td className="px-3 py-2.5 text-right font-bold">
                    {formatInr(r.amount)}
                  </td>
                  <td className="px-3 py-2.5">{r.expiryDate}</td>
                  <td className="px-3 py-2.5">
                    <StatusBadge
                      status={r.expiryInfo.expiryAlertLevel}
                      label={`${r.expiryInfo.expiryAlertLevel} (${r.expiryInfo.daysRemaining}d)`}
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    {r.status === "ACTIVE" && (
                      <button
                        onClick={() => handleReleaseBg(r.id)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold hover:bg-slate-50"
                      >
                        Mark Released
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Tender Modal */}
      <Modal
        open={showTenderModal}
        onClose={() => setShowTenderModal(false)}
        title="Create New Tender Bid"
      >
        <form onSubmit={handleCreateTender} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input
              placeholder="Tender No (e.g. NHAI-GUJ-2026-88)"
              value={tenderForm.tenderNo}
              onChange={(e) =>
                setTenderForm({ ...tenderForm, tenderNo: e.target.value })
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              placeholder="Authority / Department"
              value={tenderForm.authority}
              onChange={(e) =>
                setTenderForm({ ...tenderForm, authority: e.target.value })
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              placeholder="Project / Tender Title"
              value={tenderForm.title}
              onChange={(e) =>
                setTenderForm({ ...tenderForm, title: e.target.value })
              }
              className="col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              placeholder="Location"
              value={tenderForm.location}
              onChange={(e) =>
                setTenderForm({ ...tenderForm, location: e.target.value })
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              type="number"
              placeholder="Estimated Value (₹)"
              value={tenderForm.estimatedValue}
              onChange={(e) =>
                setTenderForm({ ...tenderForm, estimatedValue: e.target.value })
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Submission Deadline
              </label>
              <input
                type="date"
                value={tenderForm.submissionDeadline}
                onChange={(e) =>
                  setTenderForm({ ...tenderForm, submissionDeadline: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowTenderModal(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Create Tender
            </button>
          </div>
        </form>
      </Modal>

      {/* Add BG/EMD Modal */}
      <Modal
        open={showBgModal}
        onClose={() => setShowBgModal(false)}
        title="Add BG / EMD Instrument"
      >
        <form onSubmit={handleAddBgEmd} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <select
              value={tenderId}
              onChange={(e) => setTenderId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {tenders.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.tenderNo}
                </option>
              ))}
            </select>
            <select
              value={instrumentType}
              onChange={(e) =>
                setInstrumentType(e.target.value as "BG" | "EMD")
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="BG">Bank Guarantee (BG)</option>
              <option value="EMD">EMD</option>
            </select>
            <input
              placeholder="Instrument No"
              value={instrumentNumber}
              onChange={(e) => setInstrumentNumber(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              placeholder="Bank Name"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              type="number"
              placeholder="Amount (₹)"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowBgModal(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Save BG / EMD
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
