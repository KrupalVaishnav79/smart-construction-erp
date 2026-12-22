import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, FileUp, Plus, ShieldAlert } from "lucide-react";
import type { BgEmdRecord, Tender } from "@erp/shared";
import { apiRequest, formatInr, uploadFileToErp } from "../api";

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
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Create BG/EMD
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
      setMsg("BG/EMD instrument added with automated expiry tracking.");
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
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          4. Tender Management, Checklists & BG/EMD Expiry Alerts
        </h2>
        <p className="text-sm text-slate-500">
          Predefined document checklist verification, instant missing-document identification, and internal reminders for upcoming BG/EMD expiry dates.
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

      {/* Tender Cards with Checklist & Missing Documents */}
      {tenders.map((t) => (
        <div
          key={t.id}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
            <div>
              <div className="text-xs font-mono font-semibold text-amber-700">
                {t.tenderNo} · {t.authority}
              </div>
              <h3 className="text-lg font-bold text-slate-900">{t.title}</h3>
              <div className="text-xs text-slate-500">
                {t.location} · Value: {formatInr(t.estimatedValue)} · Deadline:{" "}
                <strong>{t.submissionDeadline}</strong>
              </div>
            </div>
            <div className="text-right">
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  t.checklistSummary.isReady
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-red-100 text-red-800"
                }`}
              >
                {t.checklistSummary.isReady
                  ? "100% READY TO SUBMIT"
                  : `${t.checklistSummary.completionPct}% · ${t.checklistSummary.missingItems.length} DOC(S) MISSING`}
              </span>
            </div>
          </div>

          {!t.checklistSummary.isReady && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              <div className="flex items-center gap-1.5 font-semibold">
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
                  <span className={c.verified ? "text-slate-800" : "font-medium text-red-700"}>
                    {c.documentName}
                  </span>
                  {c.uploadedFileName && (
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                      {c.uploadedFileName}
                    </span>
                  )}
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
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
        </div>
      ))}

      {/* BG / EMD Register + Form */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 font-semibold text-slate-900">
          BG / EMD Register & Automated Expiry Tracking
        </h3>
        <form onSubmit={handleAddBgEmd} className="mb-4 grid gap-2.5 md:grid-cols-6">
          <select
            value={tenderId}
            onChange={(e) => setTenderId(e.target.value)}
            className="rounded-lg border border-slate-300 px-2 py-2 text-sm"
          >
            {tenders.map((t) => (
              <option key={t.id} value={t.id}>
                {t.tenderNo}
              </option>
            ))}
          </select>
          <select
            value={instrumentType}
            onChange={(e) => setInstrumentType(e.target.value as "BG" | "EMD")}
            className="rounded-lg border border-slate-300 px-2 py-2 text-sm"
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
          <div className="flex gap-1">
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
              required
            />
            <button
              type="submit"
              className="inline-flex items-center rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Number & Tender</th>
                <th className="px-3 py-2">Bank</th>
                <th className="px-3 py-2 text-right">Amount</th>
                <th className="px-3 py-2">Expiry Date</th>
                <th className="px-3 py-2">Alert</th>
                <th className="px-3 py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bgEmds.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2 font-semibold">{r.instrumentType}</td>
                  <td className="px-3 py-2">
                    <div className="font-mono text-xs font-semibold">{r.instrumentNumber}</div>
                    <div className="text-xs text-slate-500">{r.tenderNo}</div>
                  </td>
                  <td className="px-3 py-2">{r.bankName}</td>
                  <td className="px-3 py-2 text-right font-semibold">{formatInr(r.amount)}</td>
                  <td className="px-3 py-2">{r.expiryDate}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                        r.expiryInfo.expiryAlertLevel === "EXPIRED" ||
                        r.expiryInfo.expiryAlertLevel === "CRITICAL_7D"
                          ? "bg-red-100 text-red-800"
                          : r.expiryInfo.expiryAlertLevel === "WARNING_15D" ||
                              r.expiryInfo.expiryAlertLevel === "UPCOMING_30D"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {r.expiryInfo.expiryAlertLevel} ({r.expiryInfo.daysRemaining}d)
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    {r.status === "ACTIVE" && (
                      <button
                        onClick={() => handleReleaseBg(r.id)}
                        className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50"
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
    </div>
  );
}
