import React, { useEffect, useState } from "react";
import { Building2, Edit3, MapPin, Plus, Trash2 } from "lucide-react";
import type { Site } from "@erp/shared";
import { apiRequest, formatInr } from "../api";
import { Modal, PageHeader, StatusBadge } from "../components/UiKit";

export function SitesMasterPage({
  sites,
  onSitesChanged,
  quickAction,
}: {
  sites: Site[];
  onSitesChanged: () => void;
  quickAction?: { tab: string; modal: string; nonce: number } | null;
}) {
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Site | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (quickAction?.tab === "sites") {
      openCreate();
    }
  }, [quickAction?.nonce]);

  const [form, setForm] = useState({
    code: "",
    name: "",
    city: "",
    address: "",
    clientName: "",
    latitude: "23.0225",
    longitude: "72.5714",
    geofenceRadiusMeters: "250",
    budgetAmount: "120000000",
    startDate: new Date().toISOString().slice(0, 10),
    status: "ACTIVE" as "ACTIVE" | "COMPLETED" | "ON_HOLD",
  });

  function openCreate() {
    setEditing(null);
    setForm({
      code: "",
      name: "",
      city: "",
      address: "",
      clientName: "",
      latitude: "23.0225",
      longitude: "72.5714",
      geofenceRadiusMeters: "250",
      budgetAmount: "120000000",
      startDate: new Date().toISOString().slice(0, 10),
      status: "ACTIVE",
    });
    setShowModal(true);
  }

  function openEdit(site: Site) {
    setEditing(site);
    setForm({
      code: site.code,
      name: site.name,
      city: site.city,
      address: site.address,
      clientName: site.clientName,
      latitude: String(site.latitude),
      longitude: String(site.longitude),
      geofenceRadiusMeters: String(site.geofenceRadiusMeters),
      budgetAmount: String(site.budgetAmount),
      startDate: site.startDate,
      status: site.status,
    });
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const payload = {
      code: form.code,
      name: form.name,
      city: form.city,
      address: form.address,
      clientName: form.clientName,
      latitude: Number(form.latitude),
      longitude: Number(form.longitude),
      geofenceRadiusMeters: Number(form.geofenceRadiusMeters),
      budgetAmount: Number(form.budgetAmount),
      startDate: form.startDate,
      status: form.status,
    };

    try {
      if (editing) {
        await apiRequest(`/api/sites/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setMsg(`Updated project site ${payload.code}.`);
      } else {
        await apiRequest("/api/sites", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setMsg(`Created new project site ${payload.code}.`);
      }
      setShowModal(false);
      onSitesChanged();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to save site");
    }
  }

  async function handleDeleteSite(site: Site) {
    try {
      await apiRequest(`/api/sites/${site.id}`, { method: "DELETE" });
      setMsg(`Deleted site ${site.code}.`);
      onSitesChanged();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to delete site");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Project & Site Master (Geofence & Budget Configuration)"
        subtitle="Manage active construction sites, project budgets, client details, and GPS geofence coordinates for mobile staff attendance."
        actions={
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-sm hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" /> Add Construction Site
          </button>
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

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {sites.map((s) => (
          <div
            key={s.id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-amber-700">
                  <Building2 className="h-4 w-4" /> {s.code}
                </span>
                <StatusBadge status={s.status} />
              </div>
              <h3 className="mt-2 text-base font-bold text-slate-900">{s.name}</h3>
              <p className="text-xs text-slate-500">
                {s.city} · {s.address}
              </p>
              <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-700">
                <div className="flex justify-between">
                  <span className="text-slate-500">Client</span>
                  <strong className="text-right">{s.clientName}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Project Budget</span>
                  <strong>{formatInr(s.budgetAmount)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">GPS Geofence</span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <MapPin className="h-3 w-3 text-emerald-600" />
                    {s.latitude.toFixed(4)}, {s.longitude.toFixed(4)} ({s.geofenceRadiusMeters}m)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Start Date</span>
                  <span>{s.startDate}</span>
                </div>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                onClick={() => openEdit(s)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Edit3 className="h-3.5 w-3.5" /> Edit Site
              </button>
              <button
                onClick={() => handleDeleteSite(s)}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? `Edit Site — ${editing.code}` : "Create New Construction Site"}
        subtitle="GPS coordinates and radius control geofenced punch-in validation in the Mobile App."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Site Code
              </label>
              <input
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="SITE-VAD-04"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Project / Site Name
              </label>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Alkapuri Commercial Plaza"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                City
              </label>
              <input
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="Vadodara"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Client Name
              </label>
              <input
                value={form.clientName}
                onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                placeholder="Apex Urban Developers"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Full Address
              </label>
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Project Budget (₹)
              </label>
              <input
                type="number"
                value={form.budgetAmount}
                onChange={(e) => setForm({ ...form, budgetAmount: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Status & Start Date
              </label>
              <div className="flex gap-2">
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      status: e.target.value as "ACTIVE" | "COMPLETED" | "ON_HOLD",
                    })
                  }
                  className="rounded-lg border border-slate-300 px-2 py-2 text-sm"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="ON_HOLD">ON_HOLD</option>
                  <option value="COMPLETED">COMPLETED</option>
                </select>
                <input
                  type="date"
                  value={form.startDate}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  className="flex-1 rounded-lg border border-slate-300 px-2 py-2 text-sm"
                  required
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Latitude / Longitude
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="any"
                  value={form.latitude}
                  onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm font-mono"
                  required
                />
                <input
                  type="number"
                  step="any"
                  value={form.longitude}
                  onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm font-mono"
                  required
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Geofence Radius (Meters)
              </label>
              <input
                type="number"
                value={form.geofenceRadiusMeters}
                onChange={(e) =>
                  setForm({ ...form, geofenceRadiusMeters: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              {editing ? "Save Site" : "Create Site"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
