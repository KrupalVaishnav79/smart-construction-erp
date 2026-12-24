import React, { useEffect, useState } from "react";
import { Clock, Download, Edit3, MapPin, Navigation, Plus, Trash2 } from "lucide-react";
import type { LocationLog, Site, StaffAttendance, User } from "@erp/shared";
import { apiRequest } from "../api";
import { Modal, PageHeader, StatusBadge } from "../components/UiKit";

interface HrReportRow {
  userId: string;
  userName: string;
  employeeCode: string;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  checkedInDays: number;
  totalWorkedHours: number;
  totalOvertimeHours: number;
}

export function AttendancePage({
  siteId,
  sites,
  currentUserId,
  quickAction,
}: {
  siteId: string;
  sites: Site[];
  currentUserId: string;
  quickAction?: { tab: string; modal: string; nonce: number } | null;
}) {
  const [records, setRecords] = useState<StaffAttendance[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [report, setReport] = useState<HrReportRow[]>([]);
  const [selectedLogs, setSelectedLogs] = useState<LocationLog[]>([]);
  const [selectedAttName, setSelectedAttName] = useState("");
  const [regRecord, setRegRecord] = useState<StaffAttendance | null>(null);
  const [regForm, setRegForm] = useState({
    status: "PRESENT" as "PRESENT" | "HALF_DAY" | "ABSENT",
    workedHours: "8",
    overtimeHours: "0",
    notes: "",
  });

  // Manual Attendance Modal (HR)
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualForm, setManualForm] = useState({
    userId: "",
    siteId: siteId !== "ALL" ? siteId : sites[0]?.id ?? "",
    attendanceDate: new Date().toISOString().slice(0, 10),
    workedHours: "8",
    notes: "Manual HR entry",
  });

  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const [punchSiteId, setPunchSiteId] = useState(
    siteId !== "ALL" ? siteId : sites[0]?.id ?? "",
  );
  const [lat, setLat] = useState(String(sites[0]?.latitude ?? 23.1125));
  const [lng, setLng] = useState(String(sites[0]?.longitude ?? 72.5411));

  async function loadAll() {
    setErr("");
    try {
      const [attRes, repRes, usrRes] = await Promise.all([
        apiRequest<{ records: StaffAttendance[] }>(`/api/attendance?siteId=${siteId}`),
        apiRequest<{ summary: HrReportRow[] }>(
          `/api/attendance/report?period=${period}&siteId=${siteId}`,
        ).catch(() => ({ summary: [] })),
        apiRequest<{ users: User[] }>("/api/auth/users").catch(() => ({ users: [] })),
      ]);
      setRecords(attRes.records);
      setReport(repRes.summary);
      setUsers(usrRes.users);
      if (!manualForm.userId && usrRes.users[0]) {
        setManualForm((prev) => ({ ...prev, userId: usrRes.users[0].id }));
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load attendance");
    }
  }

  useEffect(() => {
    const targetSite =
      sites.find((s) => s.id === (siteId !== "ALL" ? siteId : punchSiteId)) ?? sites[0];
    if (targetSite) {
      setPunchSiteId(targetSite.id);
      setLat(String(targetSite.latitude));
      setLng(String(targetSite.longitude));
      setManualForm((prev) => ({ ...prev, siteId: targetSite.id }));
    }
    loadAll();
  }, [siteId, period, sites.length]);

  useEffect(() => {
    if (quickAction?.tab === "attendance") {
      setShowManualModal(true);
    }
  }, [quickAction?.nonce]);

  const activeSession = records.find(
    (r) => r.userId === currentUserId && r.status === "CHECKED_IN",
  );

  async function handlePunchIn() {
    setErr("");
    setMsg("");
    try {
      const res = await apiRequest<{ attendance: StaffAttendance }>(
        "/api/attendance/punch-in",
        {
          method: "POST",
          body: JSON.stringify({
            siteId: punchSiteId,
            latitude: Number(lat),
            longitude: Number(lng),
            notes: "Checked in via GPS",
          }),
        },
      );
      setMsg(
        `Punched IN at ${res.attendance.siteName} (${res.attendance.distanceFromSiteMeters}m from center, Geofence: ${res.attendance.withinGeofence ? "INSIDE" : "OUTSIDE"}).`,
      );
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Punch-in failed");
    }
  }

  async function handlePing() {
    if (!activeSession) return;
    setErr("");
    setMsg("");
    try {
      const res = await apiRequest<{ distanceMeters: number }>(
        "/api/attendance/location-ping",
        {
          method: "POST",
          body: JSON.stringify({
            attendanceId: activeSession.id,
            latitude: Number(lat) + 0.0002,
            longitude: Number(lng) + 0.0002,
            accuracyMeters: 12,
          }),
        },
      );
      setMsg(`Working-hour GPS ping logged (${res.distanceMeters}m from site).`);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Location ping failed");
    }
  }

  async function handlePunchOut() {
    if (!activeSession) return;
    setErr("");
    setMsg("");
    try {
      const res = await apiRequest<{ attendance: StaffAttendance }>(
        "/api/attendance/punch-out",
        {
          method: "POST",
          body: JSON.stringify({
            attendanceId: activeSession.id,
            latitude: Number(lat),
            longitude: Number(lng),
          }),
        },
      );
      setMsg(
        `Punched OUT. Worked: ${res.attendance.workedHours}h, Overtime: ${res.attendance.overtimeHours}h -> Auto Status: ${res.attendance.status}`,
      );
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Punch-out failed");
    }
  }

  async function viewLocationLogs(att: StaffAttendance) {
    const res = await apiRequest<{ logs: LocationLog[] }>(
      `/api/attendance/${att.id}/locations`,
    );
    setSelectedLogs(res.logs);
    setSelectedAttName(`${att.userName} (${att.attendanceDate})`);
  }

  async function handleRegularize(e: React.FormEvent) {
    e.preventDefault();
    if (!regRecord) return;
    setErr("");
    setMsg("");
    try {
      await apiRequest(`/api/attendance/${regRecord.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: regForm.status,
          workedHours: Number(regForm.workedHours),
          overtimeHours: Number(regForm.overtimeHours),
          notes: regForm.notes,
        }),
      });
      setRegRecord(null);
      setMsg("Attendance updated by HR.");
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Regularization failed");
    }
  }

  async function handleManualAdd(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      await apiRequest("/api/attendance/manual", {
        method: "POST",
        body: JSON.stringify({
          ...manualForm,
          workedHours: Number(manualForm.workedHours),
        }),
      });
      setShowManualModal(false);
      setMsg("Added manual staff attendance record.");
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to add attendance");
    }
  }

  async function handleDeleteAttendance(id: string) {
    try {
      await apiRequest(`/api/attendance/${id}`, { method: "DELETE" });
      setMsg("Deleted attendance record.");
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Delete failed");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="5. Staff GPS Attendance, Working-Hour Tracking & HR Reports"
        subtitle="Geofenced check-in, manual HR attendance entry, edit/regularize, working-hour GPS logs, and attendance CSV reports."
        actions={
          users.length > 0 ? (
            <button
              onClick={() => setShowManualModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-sm hover:bg-amber-400"
            >
              <Plus className="h-4 w-4" /> Add Manual Attendance (HR)
            </button>
          ) : undefined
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

      {/* GPS Attendance Action Panel */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="mb-3 text-sm font-bold text-slate-900">
          My GPS Shift Check-In / Working-Hour Tracking
        </h3>
        <div className="grid gap-3 md:grid-cols-4">
          <select
            value={punchSiteId}
            onChange={(e) => {
              const s = sites.find((x) => x.id === e.target.value);
              setPunchSiteId(e.target.value);
              if (s) {
                setLat(String(s.latitude));
                setLng(String(s.longitude));
              }
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            placeholder="Latitude"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
          />
          <input
            value={lng}
            onChange={(e) => setLng(e.target.value)}
            placeholder="Longitude"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
          />
          <div className="flex flex-wrap gap-2">
            {!activeSession ? (
              <button
                onClick={handlePunchIn}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700"
              >
                <MapPin className="h-4 w-4" /> GPS Punch In
              </button>
            ) : (
              <>
                <button
                  onClick={handlePing}
                  className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white"
                >
                  <Navigation className="h-3.5 w-3.5" /> Log Ping
                </button>
                <button
                  onClick={handlePunchOut}
                  className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white"
                >
                  <Clock className="h-3.5 w-3.5" /> Punch Out
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Attendance Logs Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Site & Date</th>
              <th className="px-4 py-3">Geofence</th>
              <th className="px-4 py-3 text-right">Worked Hrs</th>
              <th className="px-4 py-3 text-right">Overtime</th>
              <th className="px-4 py-3">Auto Status</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {records.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3">
                  <div className="font-semibold">{r.userName}</div>
                  <div className="font-mono text-xs text-slate-500">
                    {r.employeeCode}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div>{r.siteName}</div>
                  <div className="text-xs text-slate-500">{r.attendanceDate}</div>
                </td>
                <td className="px-4 py-3 text-xs">
                  <span
                    className={`rounded-full px-2 py-0.5 font-semibold ${
                      r.withinGeofence
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    {r.withinGeofence ? "Inside" : "Outside"} ({r.distanceFromSiteMeters}m)
                  </span>
                </td>
                <td className="px-4 py-3 text-right">{r.workedHours}h</td>
                <td className="px-4 py-3 text-right">{r.overtimeHours}h</td>
                <td className="px-4 py-3">
                  <StatusBadge status={r.status} />
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      onClick={() => viewLocationLogs(r)}
                      className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700"
                    >
                      GPS Trail
                    </button>
                    <button
                      onClick={() => {
                        setRegRecord(r);
                        setRegForm({
                          status:
                            r.status === "CHECKED_IN" ? "PRESENT" : r.status,
                          workedHours: String(r.workedHours || 8),
                          overtimeHours: String(r.overtimeHours || 0),
                          notes: r.notes ?? "",
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700"
                    >
                      <Edit3 className="h-3 w-3" /> Edit
                    </button>
                    <button
                      onClick={() => handleDeleteAttendance(r.id)}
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

      {/* Location Trail Modal */}
      <Modal
        open={selectedLogs.length > 0}
        onClose={() => setSelectedLogs([])}
        title={`Working-Hour GPS Log — ${selectedAttName}`}
      >
        <div className="grid gap-2.5 md:grid-cols-2">
          {selectedLogs.map((l) => (
            <div
              key={l.id}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
            >
              <div className="font-mono font-bold text-slate-900">
                {l.latitude.toFixed(5)}, {l.longitude.toFixed(5)}
              </div>
              <div className="mt-0.5 text-slate-600">
                {new Date(l.recordedAt).toLocaleString()} ·{" "}
                {l.withinGeofence ? "Inside Geofence" : "Outside Geofence"}
              </div>
            </div>
          ))}
        </div>
      </Modal>

      {/* Manual HR Attendance Modal */}
      <Modal
        open={showManualModal}
        onClose={() => setShowManualModal(false)}
        title="Add Manual Staff Attendance (HR)"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleManualAdd} className="space-y-3">
          <select
            value={manualForm.userId}
            onChange={(e) =>
              setManualForm({ ...manualForm, userId: e.target.value })
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            required
          >
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.employeeCode} — {u.name}
              </option>
            ))}
          </select>
          <select
            value={manualForm.siteId}
            onChange={(e) =>
              setManualForm({ ...manualForm, siteId: e.target.value })
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            required
          >
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="date"
              value={manualForm.attendanceDate}
              onChange={(e) =>
                setManualForm({ ...manualForm, attendanceDate: e.target.value })
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              type="number"
              step="0.5"
              placeholder="Worked Hours"
              value={manualForm.workedHours}
              onChange={(e) =>
                setManualForm({ ...manualForm, workedHours: e.target.value })
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <input
            placeholder="Remarks"
            value={manualForm.notes}
            onChange={(e) =>
              setManualForm({ ...manualForm, notes: e.target.value })
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowManualModal(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Save Attendance
            </button>
          </div>
        </form>
      </Modal>

      {/* HR Regularization Modal */}
      <Modal
        open={Boolean(regRecord)}
        onClose={() => setRegRecord(null)}
        title={`Edit / Regularize Attendance — ${regRecord?.userName ?? ""}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRegularize} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Attendance Status
            </label>
            <select
              value={regForm.status}
              onChange={(e) =>
                setRegForm({
                  ...regForm,
                  status: e.target.value as "PRESENT" | "HALF_DAY" | "ABSENT",
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="PRESENT">PRESENT</option>
              <option value="HALF_DAY">HALF_DAY</option>
              <option value="ABSENT">ABSENT</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Worked Hours
              </label>
              <input
                type="number"
                step="0.5"
                value={regForm.workedHours}
                onChange={(e) =>
                  setRegForm({ ...regForm, workedHours: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Overtime Hours
              </label>
              <input
                type="number"
                step="0.5"
                value={regForm.overtimeHours}
                onChange={(e) =>
                  setRegForm({ ...regForm, overtimeHours: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <input
            placeholder="HR Remarks"
            value={regForm.notes}
            onChange={(e) => setRegForm({ ...regForm, notes: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRegRecord(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Save Attendance
            </button>
          </div>
        </form>
      </Modal>

      {/* Daily / Weekly / Monthly HR Report */}
      {report.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Head Office Attendance Summary Report
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1">
                {(["daily", "weekly", "monthly"] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => setPeriod(p)}
                    className={`rounded-lg px-3 py-1 text-xs font-bold uppercase ${
                      period === p
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <a
                href={`/api/attendance/report?period=${period}&siteId=${siteId}&format=csv`}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1 text-xs font-bold text-slate-950"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </a>
            </div>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Employee</th>
                <th className="px-3 py-2.5 text-right">Present</th>
                <th className="px-3 py-2.5 text-right">Half-Day</th>
                <th className="px-3 py-2.5 text-right">Absent</th>
                <th className="px-3 py-2.5 text-right">Total Hours</th>
                <th className="px-3 py-2.5 text-right">Overtime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.map((row) => (
                <tr key={row.userId}>
                  <td className="px-3 py-2.5 font-medium">
                    {row.userName} ({row.employeeCode})
                  </td>
                  <td className="px-3 py-2.5 text-right">{row.presentDays}</td>
                  <td className="px-3 py-2.5 text-right">{row.halfDays}</td>
                  <td className="px-3 py-2.5 text-right">{row.absentDays}</td>
                  <td className="px-3 py-2.5 text-right">{row.totalWorkedHours}h</td>
                  <td className="px-3 py-2.5 text-right font-bold text-amber-700">
                    {row.totalOvertimeHours}h
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
