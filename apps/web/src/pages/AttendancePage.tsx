import React, { useEffect, useState } from "react";
import { Clock, MapPin, Navigation } from "lucide-react";
import type { LocationLog, Site, StaffAttendance } from "@erp/shared";
import { apiRequest } from "../api";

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
}: {
  siteId: string;
  sites: Site[];
  currentUserId: string;
}) {
  const [records, setRecords] = useState<StaffAttendance[]>([]);
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [report, setReport] = useState<HrReportRow[]>([]);
  const [selectedLogs, setSelectedLogs] = useState<LocationLog[]>([]);
  const [selectedAttName, setSelectedAttName] = useState("");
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
      const [attRes, repRes] = await Promise.all([
        apiRequest<{ records: StaffAttendance[] }>(`/api/attendance?siteId=${siteId}`),
        apiRequest<{ summary: HrReportRow[] }>(
          `/api/attendance/report?period=${period}&siteId=${siteId}`,
        ).catch(() => ({ summary: [] })),
      ]);
      setRecords(attRes.records);
      setReport(repRes.summary);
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
    }
    loadAll();
  }, [siteId, period, sites.length]);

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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          5. Staff GPS Attendance, Working-Hour Tracking & HR Reports
        </h2>
        <p className="text-sm text-slate-500">
          Geofenced mobile/web GPS punch-in, authorized working-hours tracking, automatic Present / Half-Day / Absent & Overtime calculation.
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

      {/* GPS Attendance Action Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 font-semibold text-slate-900">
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
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <MapPin className="h-4 w-4" /> GPS Punch In
              </button>
            ) : (
              <>
                <button
                  onClick={handlePing}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white"
                >
                  <Navigation className="h-3.5 w-3.5" /> Log Ping
                </button>
                <button
                  onClick={handlePunchOut}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white"
                >
                  <Clock className="h-3.5 w-3.5" /> Punch Out
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Attendance Logs Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Site & Date</th>
              <th className="px-4 py-3">Geofence</th>
              <th className="px-4 py-3 text-right">Worked Hrs</th>
              <th className="px-4 py-3 text-right">Overtime</th>
              <th className="px-4 py-3">Auto Status</th>
              <th className="px-4 py-3">Tracking</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {records.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3">
                  <div className="font-medium">{r.userName}</div>
                  <div className="text-xs text-slate-500">{r.employeeCode}</div>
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
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                      r.status === "PRESENT"
                        ? "bg-emerald-100 text-emerald-800"
                        : r.status === "HALF_DAY"
                          ? "bg-amber-100 text-amber-800"
                          : r.status === "CHECKED_IN"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-red-100 text-red-800"
                    }`}
                  >
                    {r.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => viewLocationLogs(r)}
                    className="text-xs font-medium text-blue-600 hover:underline"
                  >
                    View GPS Trail
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Location Trail Drawer */}
      {selectedLogs.length > 0 && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm">
          <div className="mb-2 flex items-center justify-between font-semibold text-blue-900">
            <span>Working-Hour GPS Log: {selectedAttName}</span>
            <button
              onClick={() => setSelectedLogs([])}
              className="text-xs underline"
            >
              Close
            </button>
          </div>
          <div className="grid gap-2 md:grid-cols-3">
            {selectedLogs.map((l) => (
              <div key={l.id} className="rounded bg-white p-2 text-xs">
                <div className="font-mono">
                  {l.latitude.toFixed(5)}, {l.longitude.toFixed(5)}
                </div>
                <div className="text-slate-500">
                  {new Date(l.recordedAt).toLocaleTimeString()} ·{" "}
                  {l.withinGeofence ? "Inside Geofence" : "Outside Geofence"}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Daily / Weekly / Monthly HR Report */}
      {report.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">
              Head Office Attendance Summary Report
            </h3>
            <div className="flex gap-1">
              {(["daily", "weekly", "monthly"] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`rounded px-3 py-1 text-xs font-semibold uppercase ${
                    period === p
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Employee</th>
                <th className="px-3 py-2 text-right">Present</th>
                <th className="px-3 py-2 text-right">Half-Day</th>
                <th className="px-3 py-2 text-right">Absent</th>
                <th className="px-3 py-2 text-right">Total Hours</th>
                <th className="px-3 py-2 text-right">Overtime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.map((row) => (
                <tr key={row.userId}>
                  <td className="px-3 py-2 font-medium">
                    {row.userName} ({row.employeeCode})
                  </td>
                  <td className="px-3 py-2 text-right">{row.presentDays}</td>
                  <td className="px-3 py-2 text-right">{row.halfDays}</td>
                  <td className="px-3 py-2 text-right">{row.absentDays}</td>
                  <td className="px-3 py-2 text-right">{row.totalWorkedHours}h</td>
                  <td className="px-3 py-2 text-right font-semibold text-amber-700">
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
