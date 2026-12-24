import React from "react";
import { createPortal } from "react-dom";
import { Building2, CheckCircle2, Printer, X } from "lucide-react";
import type {
  BoqItem,
  ContractorBill,
  DprReport,
  PurchaseEntry,
  Site,
} from "@erp/shared";
import { formatInr } from "../api";
import { useCompanySettings } from "./CompanySettingsContext";

interface PrintPortalProps {
  documentTitle: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function PrintDocumentPortal({
  documentTitle,
  subtitle,
  onClose,
  children,
}: PrintPortalProps) {
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      id="erp-print-portal-root"
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/85 backdrop-blur-xs"
    >
      {/* Screen-only toolbar */}
      <div className="no-print sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 bg-slate-950 px-5 py-3 text-white shadow-md">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold">
            <span className="rounded bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-950">
              A4 Print Preview
            </span>
            <span>{documentTitle}</span>
          </div>
          {subtitle && (
            <div className="mt-0.5 text-xs text-slate-400">{subtitle}</div>
          )}
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-sm hover:bg-amber-400"
          >
            <Printer className="h-4 w-4" /> Print / Save A4 PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            <X className="h-4 w-4" /> Close
          </button>
        </div>
      </div>

      {/* Full-width A4 corporate paper canvas */}
      <div className="p-4 sm:p-6">
        <article
          id="erp-print-sheet"
          className="mx-auto w-full max-w-[210mm] min-h-[285mm] border border-slate-300 bg-white p-7 sm:p-10 text-slate-900 shadow-2xl"
        >
          {children}
        </article>
      </div>
    </div>,
    document.body,
  );
}

function CorporateLetterhead({
  docTitle,
  docCode,
  docRef,
  docDate,
  statusLabel,
}: {
  docTitle: string;
  docCode: string;
  docRef: string;
  docDate: string;
  statusLabel?: string;
}) {
  const { company } = useCompanySettings();
  const addressLine = [
    company.registeredAddress,
    company.city,
    company.state,
    company.pincode ? `- ${company.pincode}` : "",
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <header className="border-b-2 border-slate-900 pb-4 mb-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          {company.logoDataUrl ? (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-300 bg-white p-1">
              <img
                src={company.logoDataUrl}
                alt={company.companyName}
                className="max-h-full max-w-full object-contain"
              />
            </div>
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-amber-400">
              <Building2 className="h-6 w-6" />
            </div>
          )}
          <div>
            <div className="text-base font-black tracking-tight text-slate-950 uppercase">
              {company.companyName}
            </div>
            {company.tagline && (
              <div className="text-[11px] font-medium text-slate-700">
                {company.tagline}
              </div>
            )}
            {addressLine && (
              <div className="text-[10px] text-slate-600">{addressLine}</div>
            )}
            <div className="text-[10px] text-slate-500 space-x-2">
              {company.gstin && <span>GSTIN: <strong>{company.gstin}</strong></span>}
              {company.pan && <span>&middot; PAN: <strong>{company.pan}</strong></span>}
              {company.phone && <span>&middot; Tel: {company.phone}</span>}
              {company.email && <span>&middot; {company.email}</span>}
            </div>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="inline-block rounded bg-slate-900 px-2.5 py-1 text-[10px] font-bold tracking-widest text-amber-400 uppercase">
            {docCode}
          </div>
          <div className="mt-1.5 text-lg font-extrabold tracking-tight text-slate-900 uppercase">
            {docTitle}
          </div>
          <div className="text-[11px] text-slate-600">
            Ref: <strong className="font-mono text-slate-900">{docRef}</strong> &middot; Date:{" "}
            <strong>{docDate}</strong>
          </div>
          {statusLabel && (
            <div className="mt-1 inline-block rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-800">
              Status: {statusLabel}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

function SignatureFooter({
  roles,
}: {
  roles: [string, string, string];
}) {
  const { company } = useCompanySettings();
  const displayRoles: [string, string, string] = [
    roles[0],
    roles[1],
    company.authorizedSignatoryLabel || roles[2],
  ];

  return (
    <footer className="print-avoid-break mt-10 border-t border-slate-300 pt-6">
      <div className="grid grid-cols-3 gap-8 pt-6 text-center text-xs">
        {displayRoles.map((r) => (
          <div key={r}>
            <div className="mx-auto mb-2 h-10 border-b border-dashed border-slate-400" />
            <div className="font-bold text-slate-900">{r}</div>
            <div className="text-[10px] text-slate-500">Name, Signature &amp; Stamp</div>
          </div>
        ))}
      </div>
      <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-2 text-[10px] text-slate-500">
        <span>
          {company.documentFooterNote || `Verified ERP document · ${company.companyName}`}
        </span>
        <span>Printed on {new Date().toISOString().slice(0, 10)}</span>
      </div>
    </footer>
  );
}

/* ============================================================================
 * 1. DAILY PROGRESS REPORT (DPR) — FULL A4 CORPORATE PRINT SHEET
 * ========================================================================== */
export function PrintableDprReport({
  dpr,
  site,
  onClose,
}: {
  dpr: DprReport;
  site?: Site;
  onClose: () => void;
}) {
  const labourEntries = Object.entries(dpr.labourSummary || {});

  return (
    <PrintDocumentPortal
      documentTitle={`Daily Progress Report — ${dpr.siteName}`}
      subtitle={`Date: ${dpr.reportDate} · Submitted by ${dpr.submittedByName}`}
      onClose={onClose}
    >
      <CorporateLetterhead
        docCode="FORM DPR-01"
        docTitle="Daily Progress Report"
        docRef={dpr.id.toUpperCase()}
        docDate={dpr.reportDate}
        statusLabel={dpr.status}
      />

      {/* Project & Shift Metadata Grid */}
      <section className="mb-5 grid grid-cols-2 gap-3 rounded-lg border border-slate-300 bg-slate-50 p-3.5 text-xs sm:grid-cols-4">
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Project / Site</div>
          <div className="mt-0.5 font-bold text-slate-900">{dpr.siteName}</div>
          {site && <div className="text-[10px] text-slate-500">{site.code} &middot; {site.city} ({site.address})</div>}
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Report Date</div>
          <div className="mt-0.5 font-bold text-slate-900">{dpr.reportDate}</div>
          <div className="text-[10px] text-slate-500">Weather: {dpr.weather}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Site Engineer</div>
          <div className="mt-0.5 font-bold text-slate-900">{dpr.submittedByName}</div>
          {site && <div className="text-[10px] text-slate-500">Client: {site.clientName}</div>}
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Manpower Strength</div>
          <div className="mt-0.5 text-sm font-black text-slate-900">{dpr.totalLabourCount} Workers</div>
          <div className="text-[10px] text-slate-500">{labourEntries.length} Skilled/Unskilled Trades</div>
        </div>
      </section>

      {/* Executive Work Summary */}
      <section className="mb-5">
        <h3 className="mb-1.5 border-l-4 border-amber-500 pl-2 text-xs font-extrabold uppercase tracking-wide text-slate-800">
          1. Work Executed Summary
        </h3>
        <div className="rounded border border-slate-300 bg-white p-3 text-xs leading-relaxed text-slate-800">
          {dpr.workSummary || "No descriptive work summary recorded."}
        </div>
      </section>

      {/* Activities Table */}
      <section className="mb-5 print-avoid-break">
        <h3 className="mb-1.5 border-l-4 border-amber-500 pl-2 text-xs font-extrabold uppercase tracking-wide text-slate-800">
          2. Site Activities &amp; Physical Progress
        </h3>
        <table className="w-full border-collapse border border-slate-300 text-xs">
          <thead>
            <tr className="bg-slate-900 text-white">
              <th className="border border-slate-300 px-2.5 py-2 text-left w-10">#</th>
              <th className="border border-slate-300 px-2.5 py-2 text-left">Activity Description</th>
              <th className="border border-slate-300 px-2.5 py-2 text-left">Location / Block</th>
              <th className="border border-slate-300 px-2.5 py-2 text-right">Qty Executed</th>
              <th className="border border-slate-300 px-2.5 py-2 text-center">Unit</th>
              <th className="border border-slate-300 px-2.5 py-2 text-right">Progress %</th>
            </tr>
          </thead>
          <tbody>
            {dpr.activities.length === 0 ? (
              <tr>
                <td colSpan={6} className="border border-slate-300 px-3 py-3 text-center text-slate-500">
                  No line-item activities entered for this DPR.
                </td>
              </tr>
            ) : (
              dpr.activities.map((a, idx) => (
                <tr key={idx} className={idx % 2 === 1 ? "bg-slate-50" : "bg-white"}>
                  <td className="border border-slate-300 px-2.5 py-1.5 font-mono">{idx + 1}</td>
                  <td className="border border-slate-300 px-2.5 py-1.5 font-semibold text-slate-900">
                    {a.activityName}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1.5">{a.locationArea}</td>
                  <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono font-semibold">
                    {a.quantityDone}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1.5 text-center">{a.unit}</td>
                  <td className="border border-slate-300 px-2.5 py-1.5 text-right font-semibold">
                    {a.progressPct}%
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      {/* Trade-wise Labour Deployment */}
      <section className="mb-5 print-avoid-break">
        <h3 className="mb-1.5 border-l-4 border-amber-500 pl-2 text-xs font-extrabold uppercase tracking-wide text-slate-800">
          3. Trade-Wise Labour Deployment
        </h3>
        <table className="w-full border-collapse border border-slate-300 text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-800">
              <th className="border border-slate-300 px-2.5 py-1.5 text-left">Trade / Category</th>
              <th className="border border-slate-300 px-2.5 py-1.5 text-right">Headcount Deployed</th>
            </tr>
          </thead>
          <tbody>
            {labourEntries.length === 0 ? (
              <tr>
                <td colSpan={2} className="border border-slate-300 px-3 py-2 text-center text-slate-500">
                  No category-wise labour muster linked.
                </td>
              </tr>
            ) : (
              labourEntries.map(([trade, count]) => (
                <tr key={trade}>
                  <td className="border border-slate-300 px-2.5 py-1.5 font-medium">{trade}</td>
                  <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono font-bold">
                    {count}
                  </td>
                </tr>
              ))
            )}
            <tr className="bg-slate-900 font-bold text-white">
              <td className="border border-slate-300 px-2.5 py-1.5">TOTAL SITE MANPOWER DEPLOYED</td>
              <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">
                {dpr.totalLabourCount} Nos
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* Materials & Machinery Side-by-Side */}
      <section className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 print-avoid-break">
        <div>
          <h3 className="mb-1.5 border-l-4 border-amber-500 pl-2 text-xs font-extrabold uppercase tracking-wide text-slate-800">
            4. Materials Consumed
          </h3>
          <table className="w-full border-collapse border border-slate-300 text-xs">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 px-2 py-1.5 text-left">Material</th>
                <th className="border border-slate-300 px-2 py-1.5 text-right">Qty</th>
              </tr>
            </thead>
            <tbody>
              {(dpr.materialsUsed || []).length === 0 ? (
                <tr>
                  <td colSpan={2} className="border border-slate-300 px-2 py-2 text-slate-500">
                    None reported today
                  </td>
                </tr>
              ) : (
                dpr.materialsUsed.map((m, idx) => (
                  <tr key={idx}>
                    <td className="border border-slate-300 px-2 py-1.5">{m.materialName}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                      {m.qty} {m.unit}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div>
          <h3 className="mb-1.5 border-l-4 border-amber-500 pl-2 text-xs font-extrabold uppercase tracking-wide text-slate-800">
            5. Plant, Machinery &amp; Hindrances
          </h3>
          <div className="rounded border border-slate-300 p-2.5 text-xs space-y-2">
            <div>
              <span className="font-bold text-slate-700">Machinery Active: </span>
              <span>
                {(dpr.machineryUsed || []).length > 0
                  ? dpr.machineryUsed.join(", ")
                  : "Standard hand tools / None logged"}
              </span>
            </div>
            <div>
              <span className="font-bold text-slate-700">Site Hindrances / Remarks: </span>
              <span>{dpr.hindrances || "No delays or hindrances reported."}</span>
            </div>
          </div>
        </div>
      </section>

      <SignatureFooter
        roles={["Prepared By (Site Engineer)", "Verified By (Project Manager)", "Approved By (Head Office)"]}
      />
    </PrintDocumentPortal>
  );
}

/* ============================================================================
 * 2. CONTRACTOR RA BILL CERTIFICATE — FULL A4 CORPORATE PRINT SHEET
 * ========================================================================== */
export function PrintableRaBill({
  bill,
  site,
  onClose,
}: {
  bill: ContractorBill;
  site?: Site;
  onClose: () => void;
}) {
  return (
    <PrintDocumentPortal
      documentTitle={`Contractor RA Bill — ${bill.billNumber}`}
      subtitle={`Contractor: ${bill.contractorName} · Period: ${bill.periodStart} to ${bill.periodEnd}`}
      onClose={onClose}
    >
      <CorporateLetterhead
        docCode="FORM RA-BILL"
        docTitle="Contractor Payment Certificate"
        docRef={bill.billNumber}
        docDate={bill.periodEnd}
        statusLabel={bill.status}
      />

      <section className="mb-5 grid grid-cols-2 gap-3 rounded-lg border border-slate-300 bg-slate-50 p-3.5 text-xs sm:grid-cols-3">
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Contractor Name</div>
          <div className="mt-0.5 text-sm font-bold text-slate-900">{bill.contractorName}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Project / Site</div>
          <div className="mt-0.5 font-bold text-slate-900">{site?.name || bill.siteId || "Construction Site"}</div>
          {site && <div className="text-[10px] text-slate-500">{site.city} ({site.address})</div>}
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Measurement Period</div>
          <div className="mt-0.5 font-bold text-slate-900">
            {bill.periodStart} to {bill.periodEnd}
          </div>
          <div className="text-[10px] text-slate-500">Status: {bill.status}</div>
        </div>
      </section>

      <section className="mb-5 print-avoid-break">
        <h3 className="mb-1.5 border-l-4 border-amber-500 pl-2 text-xs font-extrabold uppercase tracking-wide text-slate-800">
          1. Certified Measurement &amp; BOQ Valuation Abstract
        </h3>
        <table className="w-full border-collapse border border-slate-300 text-xs">
          <thead>
            <tr className="bg-slate-900 text-white">
              <th className="border border-slate-300 px-2.5 py-2 text-left w-10">#</th>
              <th className="border border-slate-300 px-2.5 py-2 text-left">Item Code</th>
              <th className="border border-slate-300 px-2.5 py-2 text-left">Work Description</th>
              <th className="border border-slate-300 px-2.5 py-2 text-right">Qty</th>
              <th className="border border-slate-300 px-2.5 py-2 text-center">Unit</th>
              <th className="border border-slate-300 px-2.5 py-2 text-right">BOQ Rate</th>
              <th className="border border-slate-300 px-2.5 py-2 text-right">Certified Amount</th>
            </tr>
          </thead>
          <tbody>
            {bill.lines.map((l, idx) => (
              <tr key={idx} className={idx % 2 === 1 ? "bg-slate-50" : "bg-white"}>
                <td className="border border-slate-300 px-2.5 py-1.5 font-mono">{idx + 1}</td>
                <td className="border border-slate-300 px-2.5 py-1.5 font-mono">{l.itemCode}</td>
                <td className="border border-slate-300 px-2.5 py-1.5 font-medium">{l.description}</td>
                <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">{l.quantity}</td>
                <td className="border border-slate-300 px-2.5 py-1.5 text-center">{l.unit}</td>
                <td className="border border-slate-300 px-2.5 py-1.5 text-right">{formatInr(l.approvedRate)}</td>
                <td className="border border-slate-300 px-2.5 py-1.5 text-right font-bold">
                  {formatInr(l.amount)}
                </td>
              </tr>
            ))}
            <tr className="bg-slate-100 font-bold">
              <td colSpan={6} className="border border-slate-300 px-2.5 py-2 text-right">
                GROSS WORK CERTIFIED VALUE
              </td>
              <td className="border border-slate-300 px-2.5 py-2 text-right font-mono">
                {formatInr(bill.grossAmount)}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="mb-6 print-avoid-break">
        <h3 className="mb-1.5 border-l-4 border-amber-500 pl-2 text-xs font-extrabold uppercase tracking-wide text-slate-800">
          2. Statutory Deductions, Recoveries &amp; Net Payable
        </h3>
        <div className="ml-auto max-w-md border border-slate-300 text-xs">
          <div className="flex justify-between border-b border-slate-200 px-3 py-2">
            <span>Gross Certified Work Value</span>
            <strong className="font-mono">{formatInr(bill.grossAmount)}</strong>
          </div>
          <div className="flex justify-between border-b border-slate-200 px-3 py-1.5 text-red-700">
            <span>Less: Mobilization Advance Recovery</span>
            <span className="font-mono">-{formatInr(bill.advanceDeduction)}</span>
          </div>
          <div className="flex justify-between border-b border-slate-200 px-3 py-1.5 text-red-700">
            <span>Less: Security Deposit / Retention</span>
            <span className="font-mono">-{formatInr(bill.securityDeposit)}</span>
          </div>
          <div className="flex justify-between border-b border-slate-200 px-3 py-1.5 text-red-700">
            <span>Less: Statutory TDS Deduction</span>
            <span className="font-mono">-{formatInr(bill.tdsDeduction)}</span>
          </div>
          <div className="flex justify-between border-b border-slate-200 px-3 py-1.5 text-red-700">
            <span>Less: Other Site Recoveries</span>
            <span className="font-mono">-{formatInr(bill.otherDeductions)}</span>
          </div>
          <div className="flex justify-between bg-slate-900 px-3 py-2.5 text-sm font-extrabold text-white">
            <span>NET PAYABLE AMOUNT</span>
            <span className="font-mono text-amber-400">{formatInr(bill.netPayable)}</span>
          </div>
        </div>
      </section>

      <SignatureFooter
        roles={["Quantity Surveyor (Site)", "Project Manager Approval", "Accounts & Finance Pass"]}
      />
    </PrintDocumentPortal>
  );
}

/* ============================================================================
 * 3. PURCHASE VOUCHER & 4-REGISTER SYNC — FULL A4 CORPORATE PRINT SHEET
 * ========================================================================== */
export function PrintablePurchaseVoucher({
  purchase,
  site,
  onClose,
}: {
  purchase: PurchaseEntry;
  site?: Site;
  onClose: () => void;
}) {
  return (
    <PrintDocumentPortal
      documentTitle={`Purchase Voucher — ${purchase.invoiceNumber}`}
      subtitle={`Vendor: ${purchase.vendorName} · GSTIN: ${purchase.vendorGstin}`}
      onClose={onClose}
    >
      <CorporateLetterhead
        docCode="FORM PUR-04"
        docTitle="Purchase Voucher &amp; Ledger Advice"
        docRef={purchase.invoiceNumber}
        docDate={purchase.invoiceDate}
        statusLabel={purchase.syncedRegisters ? "POSTED · 4-SYNCED" : purchase.status}
      />

      <section className="mb-5 grid grid-cols-2 gap-3 rounded-lg border border-slate-300 bg-slate-50 p-3.5 text-xs sm:grid-cols-4">
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Vendor / Supplier</div>
          <div className="mt-0.5 font-bold text-slate-900">{purchase.vendorName}</div>
          <div className="font-mono text-[10px] text-slate-600">GSTIN: {purchase.vendorGstin}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Receiving Site</div>
          <div className="mt-0.5 font-bold text-slate-900">{site?.name || purchase.siteId}</div>
          {site && <div className="text-[10px] text-slate-500">{site.city} ({site.address})</div>}
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Invoice &amp; Tax Mode</div>
          <div className="mt-0.5 font-bold text-slate-900">{purchase.invoiceNumber}</div>
          <div className="text-[10px] text-slate-500">
            {purchase.invoiceDate} &middot; {purchase.gstMode === "CGST_SGST" ? "CGST + SGST" : "IGST"}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Grand Invoice Value</div>
          <div className="mt-0.5 text-sm font-black text-slate-900">{formatInr(purchase.grandTotal)}</div>
          <div className="text-[10px] text-slate-500">Entered By: {purchase.createdBy || "Accounts"}</div>
        </div>
      </section>

      <section className="mb-5 print-avoid-break">
        <h3 className="mb-1.5 border-l-4 border-amber-500 pl-2 text-xs font-extrabold uppercase tracking-wide text-slate-800">
          1. Material Line Items &amp; GST Tax Schedule
        </h3>
        <table className="w-full border-collapse border border-slate-300 text-xs">
          <thead>
            <tr className="bg-slate-900 text-white">
              <th className="border border-slate-300 px-2 py-2 text-left">#</th>
              <th className="border border-slate-300 px-2 py-2 text-left">Code</th>
              <th className="border border-slate-300 px-2 py-2 text-left">Material Description</th>
              <th className="border border-slate-300 px-2 py-2 text-right">Qty</th>
              <th className="border border-slate-300 px-2 py-2 text-center">Unit</th>
              <th className="border border-slate-300 px-2 py-2 text-right">Rate</th>
              <th className="border border-slate-300 px-2 py-2 text-right">Taxable</th>
              <th className="border border-slate-300 px-2 py-2 text-right">GST %</th>
              <th className="border border-slate-300 px-2 py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {purchase.items.map((item, idx) => {
              const taxable = item.qty * item.rate;
              const gstAmt = (taxable * item.gstRatePct) / 100;
              return (
                <tr key={idx} className={idx % 2 === 1 ? "bg-slate-50" : "bg-white"}>
                  <td className="border border-slate-300 px-2 py-1.5 font-mono">{idx + 1}</td>
                  <td className="border border-slate-300 px-2 py-1.5 font-mono">{item.materialCode}</td>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold">{item.materialName}</td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{item.qty}</td>
                  <td className="border border-slate-300 px-2 py-1.5 text-center">{item.unit}</td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right">{formatInr(item.rate)}</td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right">{formatInr(taxable)}</td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right">{item.gstRatePct}%</td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right font-bold">
                    {formatInr(taxable + gstAmt)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 print-avoid-break">
        <div className="rounded border border-slate-300 p-3 text-xs">
          <div className="mb-2 font-extrabold uppercase text-slate-800">
            Interdepartmental 4-Register Sync Audit
          </div>
          <ul className="space-y-1.5 text-slate-700">
            {[
              "Purchase Register (Site Voucher Book)",
              "Internal GST ITC Register (CGST/SGST/IGST)",
              "Project Site Inventory Stock Balance",
              "Double-Entry Accounts Ledger (Dr/Cr Balanced)",
            ].map((label) => (
              <li key={label} className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                <span>
                  {label}: <strong>{purchase.syncedRegisters ? "POSTED" : "PENDING POST"}</strong>
                </span>
              </li>
            ))}
          </ul>
          {purchase.notes && (
            <div className="mt-2 border-t border-slate-200 pt-2 text-[11px] text-slate-600">
              <strong>Notes:</strong> {purchase.notes}
            </div>
          )}
        </div>

        <div className="border border-slate-300 text-xs">
          <div className="flex justify-between border-b border-slate-200 px-3 py-1.5">
            <span>Taxable Subtotal</span>
            <strong className="font-mono">{formatInr(purchase.subtotal)}</strong>
          </div>
          <div className="flex justify-between border-b border-slate-200 px-3 py-1.5">
            <span>CGST Input Tax</span>
            <span className="font-mono">{formatInr(purchase.cgstTotal)}</span>
          </div>
          <div className="flex justify-between border-b border-slate-200 px-3 py-1.5">
            <span>SGST Input Tax</span>
            <span className="font-mono">{formatInr(purchase.sgstTotal)}</span>
          </div>
          <div className="flex justify-between border-b border-slate-200 px-3 py-1.5">
            <span>IGST Input Tax</span>
            <span className="font-mono">{formatInr(purchase.igstTotal)}</span>
          </div>
          <div className="flex justify-between bg-slate-900 px-3 py-2 text-sm font-extrabold text-white">
            <span>TOTAL PAYABLE TO VENDOR</span>
            <span className="font-mono text-amber-400">{formatInr(purchase.grandTotal)}</span>
          </div>
        </div>
      </section>

      <SignatureFooter
        roles={["Store Receiving Verification", "Procurement Officer", "Head Office Accounts Approval"]}
      />
    </PrintDocumentPortal>
  );
}

/* ============================================================================
 * 4. BOQ VS ACTUAL CONSUMPTION REPORT — FULL A4 CORPORATE PRINT SHEET
 * ========================================================================== */
export interface PrintableBoqItem extends BoqItem {
  metrics: {
    remainingBoqBalance: number;
    stockInHand: number;
    utilizationPct: number;
    status: "OK" | "WARNING" | "EXCEEDED";
  };
}

export function PrintableBoqReport({
  items,
  siteLabel,
  totalBoqVal,
  totalConsumedVal,
  exceededCount,
  onClose,
}: {
  items: PrintableBoqItem[];
  siteLabel: string;
  totalBoqVal: number;
  totalConsumedVal: number;
  exceededCount: number;
  onClose: () => void;
}) {
  return (
    <PrintDocumentPortal
      documentTitle={`BOQ vs Actual Material Consumption Statement — ${siteLabel}`}
      subtitle={`${items.length} BOQ Line Items · Excess Alerts: ${exceededCount}`}
      onClose={onClose}
    >
      <CorporateLetterhead
        docCode="FORM BOQ-03"
        docTitle="BOQ vs Actual Consumption Report"
        docRef={siteLabel.replace(/\s+/g, "-").toUpperCase()}
        docDate={new Date().toISOString().slice(0, 10)}
        statusLabel={exceededCount > 0 ? `${exceededCount} EXCESS ALERTS` : "WITHIN BUDGET"}
      />

      <section className="mb-5 grid grid-cols-3 gap-3 rounded-lg border border-slate-300 bg-slate-50 p-3.5 text-xs">
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Approved BOQ Value</div>
          <div className="mt-0.5 text-sm font-black text-slate-900">{formatInr(totalBoqVal)}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Actual Consumed Value</div>
          <div className="mt-0.5 text-sm font-black text-slate-900">{formatInr(totalConsumedVal)}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">BOQ Overrun Alerts</div>
          <div className={`mt-0.5 text-sm font-black ${exceededCount > 0 ? "text-red-700" : "text-emerald-700"}`}>
            {exceededCount} Items Exceeded
          </div>
        </div>
      </section>

      <section className="mb-5">
        <table className="w-full border-collapse border border-slate-300 text-[11px]">
          <thead>
            <tr className="bg-slate-900 text-white">
              <th className="border border-slate-300 px-2 py-2 text-left">Code</th>
              <th className="border border-slate-300 px-2 py-2 text-left">Material &amp; Category</th>
              <th className="border border-slate-300 px-2 py-2 text-center">Unit</th>
              <th className="border border-slate-300 px-2 py-2 text-right">Approved</th>
              <th className="border border-slate-300 px-2 py-2 text-right">Purchased</th>
              <th className="border border-slate-300 px-2 py-2 text-right">Consumed</th>
              <th className="border border-slate-300 px-2 py-2 text-right">Rem. BOQ</th>
              <th className="border border-slate-300 px-2 py-2 text-right">Util %</th>
              <th className="border border-slate-300 px-2 py-2 text-center">Status</th>
            </tr>
          </thead>
          <tbody>
            {items.map((b, idx) => (
              <tr key={b.id} className={idx % 2 === 1 ? "bg-slate-50" : "bg-white"}>
                <td className="border border-slate-300 px-2 py-1.5 font-mono">{b.itemCode}</td>
                <td className="border border-slate-300 px-2 py-1.5">
                  <div className="font-semibold text-slate-900">{b.materialName}</div>
                  <div className="text-[10px] text-slate-500">{b.category}</div>
                </td>
                <td className="border border-slate-300 px-2 py-1.5 text-center">{b.unit}</td>
                <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{b.approvedQty}</td>
                <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{b.purchasedQty}</td>
                <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-bold">{b.consumedQty}</td>
                <td
                  className={`border border-slate-300 px-2 py-1.5 text-right font-mono font-bold ${
                    b.metrics.remainingBoqBalance < 0 ? "text-red-700" : "text-emerald-700"
                  }`}
                >
                  {b.metrics.remainingBoqBalance}
                </td>
                <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                  {b.metrics.utilizationPct}%
                </td>
                <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">
                  {b.metrics.status}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <SignatureFooter
        roles={["Quantity Surveyor", "Project Manager", "Director / Planning Control"]}
      />
    </PrintDocumentPortal>
  );
}
