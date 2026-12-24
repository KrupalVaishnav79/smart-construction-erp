import React, { useEffect, useState } from "react";
import {
  Building2,
  CheckCircle2,
  FileText,
  Landmark,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import type { CompanySettings } from "@erp/shared";
import { apiRequest } from "../api";
import { useCompanySettings } from "../components/CompanySettingsContext";
import { PageHeader } from "../components/UiKit";

async function fileToOptimizedLogoDataUrl(file: File): Promise<string> {
  if (file.type === "image/svg+xml") {
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read SVG logo"));
      reader.readAsDataURL(file);
    });
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read logo image"));
    reader.readAsDataURL(file);
  });

  // Resize large photos down neatly while preserving transparency on PNG/WebP
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Unsupported image format"));
    el.src = rawDataUrl;
  });

  const maxDim = 360;
  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const scale = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return rawDataUrl;
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL("image/png");
}

export function CompanySettingsPage() {
  const { refreshSettings } = useCompanySettings();
  const [form, setForm] = useState<CompanySettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function loadSettings() {
    setErr("");
    try {
      const res = await apiRequest<{ settings: CompanySettings }>("/api/settings");
      setForm(res.settings);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load company settings");
    }
  }

  useEffect(() => {
    loadSettings();
  }, []);

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !form) return;
    setErr("");
    try {
      const dataUrl = await fileToOptimizedLogoDataUrl(file);
      setForm({ ...form, logoDataUrl: dataUrl });
      setMsg("Logo loaded into preview — click Save Company Settings to apply everywhere.");
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Logo upload failed");
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setErr("");
    setMsg("");
    try {
      const res = await apiRequest<{ settings: CompanySettings }>("/api/settings", {
        method: "PUT",
        body: JSON.stringify(form),
      });
      setForm(res.settings);
      await refreshSettings(true);
      setMsg(
        "Company settings, logo & A4 PDF letterhead saved! Sidebar and all print documents now reflect these changes.",
      );
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Failed to update settings");
    } finally {
      setSaving(false);
    }
  }

  if (!form) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading Company Settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Company Settings, Logo & PDF Letterhead Configuration"
        subtitle="Configure your legal company profile, brand logo, GST/PAN/CIN numbers, bank account, and A4 PDF print defaults."
        actions={
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-sm hover:bg-amber-400 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Company Settings"}
          </button>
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

      {/* Live Preview Banner (Shows Exact Sidebar + PDF Letterhead Look) */}
      <div className="rounded-2xl border border-slate-300 bg-white p-5 shadow-xs">
        <div className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Live A4 Print Letterhead &amp; Sidebar Brand Preview
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border-2 border-slate-900 bg-slate-50 p-4">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-300 bg-white p-1.5">
              {form.logoDataUrl ? (
                <img
                  src={form.logoDataUrl}
                  alt={form.companyName}
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <Building2 className="h-8 w-8 text-amber-600" />
              )}
            </div>
            <div>
              <div className="text-lg font-black tracking-tight text-slate-950 uppercase">
                {form.companyName || "Your Construction Company Pvt. Ltd."}
              </div>
              <div className="text-xs font-medium text-slate-600">
                {form.tagline}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {form.registeredAddress}
                {form.city ? `, ${form.city}` : ""}
                {form.state ? `, ${form.state}` : ""}
                {form.pincode ? ` - ${form.pincode}` : ""}
                {form.gstin ? ` · GSTIN: ${form.gstin}` : ""}
              </div>
            </div>
          </div>
          <div className="text-right text-xs text-slate-600">
            <div className="font-bold text-slate-900">Sidebar Title: {form.shortName}</div>
            <div>{form.phone}</div>
            <div>{form.email}</div>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* 1. Identity & Logo Branding */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5 text-sm font-bold text-slate-900">
            <Building2 className="h-4 w-4 text-amber-600" /> 1. Company Identity &amp; Brand Logo
          </div>

          <div className="grid gap-4 md:grid-cols-12">
            <div className="md:col-span-4 space-y-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center">
              <div className="mx-auto flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-2">
                {form.logoDataUrl ? (
                  <img
                    src={form.logoDataUrl}
                    alt="Company Logo Preview"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <Building2 className="h-10 w-10 text-slate-300" />
                )}
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800">
                  <Upload className="h-3.5 w-3.5" /> Upload Logo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleLogoUpload}
                  />
                </label>
                {form.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, logoDataUrl: "" })}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                PNG, JPG, WebP or SVG supported. Saved directly to central database.
              </p>
            </div>

            <div className="md:col-span-8 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Full Company Legal Name (PDF Letterhead &amp; Bills)
                </label>
                <input
                  value={form.companyName}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  placeholder="e.g. Patel Infra Projects Pvt. Ltd."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Sidebar &amp; Portal Short Name
                </label>
                <input
                  value={form.shortName}
                  onChange={(e) => setForm({ ...form, shortName: e.target.value })}
                  placeholder="e.g. Patel Infra ERP"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Business Tagline / Subtitle
                </label>
                <input
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Certification / ISO Subtitle
                </label>
                <input
                  value={form.certificationBadge}
                  onChange={(e) => setForm({ ...form, certificationBadge: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Or External Logo URL (Optional)
                </label>
                <input
                  value={form.logoDataUrl.startsWith("data:") ? "" : form.logoDataUrl}
                  onChange={(e) => setForm({ ...form, logoDataUrl: e.target.value })}
                  placeholder="https://yourdomain.com/logo.png"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 2. Office Contact & Address + Statutory IDs */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5 text-sm font-bold text-slate-900">
            <Landmark className="h-4 w-4 text-amber-600" /> 2. Registered Address, Contact &amp; Tax Registration
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Registered Head Office Address
              </label>
              <input
                value={form.registeredAddress}
                onChange={(e) => setForm({ ...form, registeredAddress: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">City</label>
              <input
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">State</label>
                <input
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Pincode</label>
                <input
                  value={form.pincode}
                  onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">GSTIN</label>
              <input
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">PAN Number</label>
              <input
                value={form.pan}
                onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">CIN / Reg. No</label>
              <input
                value={form.cin}
                onChange={(e) => setForm({ ...form, cin: e.target.value.toUpperCase() })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">PF / ESIC Code</label>
              <input
                value={form.pfNumber}
                onChange={(e) => setForm({ ...form, pfNumber: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Official Phone</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Official Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Website URL</label>
              <input
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        </section>

        {/* 3. Bank & Print Defaults */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5 text-sm font-bold text-slate-900">
            <FileText className="h-4 w-4 text-amber-600" /> 3. Banking Details &amp; ERP / PDF Defaults
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Bank Name</label>
              <input
                value={form.bankName}
                onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Account Number</label>
              <input
                value={form.accountNumber}
                onChange={(e) => setForm({ ...form, accountNumber: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">IFSC Code</label>
              <input
                value={form.ifscCode}
                onChange={(e) => setForm({ ...form, ifscCode: e.target.value.toUpperCase() })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Branch</label>
              <input
                value={form.branchName}
                onChange={(e) => setForm({ ...form, branchName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Default GST Mode</label>
              <select
                value={form.defaultGstMode}
                onChange={(e) =>
                  setForm({ ...form, defaultGstMode: e.target.value as "CGST_SGST" | "IGST" })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="CGST_SGST">CGST + SGST (Intra-State)</option>
                <option value="IGST">IGST (Inter-State)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Default Retention %
              </label>
              <input
                type="number"
                step="0.5"
                value={form.defaultRetentionPct}
                onChange={(e) =>
                  setForm({ ...form, defaultRetentionPct: Number(e.target.value || 0) })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Default TDS %
              </label>
              <input
                type="number"
                step="0.5"
                value={form.defaultTdsPct}
                onChange={(e) =>
                  setForm({ ...form, defaultTdsPct: Number(e.target.value || 0) })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                BOQ Alert Threshold %
              </label>
              <input
                type="number"
                value={form.defaultAlertThresholdPct}
                onChange={(e) =>
                  setForm({ ...form, defaultAlertThresholdPct: Number(e.target.value || 90) })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                PDF Footer Note / Jurisdiction
              </label>
              <input
                value={form.documentFooterNote}
                onChange={(e) => setForm({ ...form, documentFooterNote: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Authorized Signatory Label on A4 PDFs
              </label>
              <input
                value={form.authorizedSignatoryLabel}
                onChange={(e) =>
                  setForm({ ...form, authorizedSignatoryLabel: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-2.5 text-sm font-bold text-slate-950 shadow-sm hover:bg-amber-400 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save All Company Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
