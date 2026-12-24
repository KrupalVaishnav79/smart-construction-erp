import { Router } from "express";
import { z } from "zod";
import {
  calculateHaversineDistanceMeters,
  evaluateAttendanceStatus,
  hasPermission,
  round2,
  type LocationLog,
  type Site,
  type StaffAttendance,
} from "@erp/shared";
import type { AppConfig } from "../config.js";
import type { ErpStore, UserRecord } from "../db/store.js";
import {
  assertSiteAccess,
  createAuthMiddleware,
  requirePermission,
} from "../middleware/auth.js";
import { newId, nowIso, todayIso } from "../utils/id.js";

const punchInSchema = z.object({
  siteId: z.string().min(1),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  notes: z.string().max(300).optional(),
  punchInAt: z.string().optional(), // optional ISO override for tests/admin sync
});

const locationPingSchema = z.object({
  attendanceId: z.string().min(1),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyMeters: z.number().nonnegative().optional(),
});

const punchOutSchema = z.object({
  attendanceId: z.string().optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  notes: z.string().max(300).optional(),
  punchOutAt: z.string().optional(),
});

export function createAttendanceRouter(store: ErpStore, config: AppConfig): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(store, config.jwtSecret);

  router.post("/punch-in", requireAuth, requirePermission("attendance:self"), async (req, res) => {
    const parsed = punchInSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid GPS punch-in" });
      return;
    }

    if (!assertSiteAccess(req.auth!, parsed.data.siteId)) {
      res.status(403).json({ error: "No access to this site" });
      return;
    }

    const site = await store.findById<Site>("sites", parsed.data.siteId);
    if (!site) {
      res.status(404).json({ error: "Site not found" });
      return;
    }

    const user = await store.findById<UserRecord>("users", req.auth!.userId);
    const punchInAt = parsed.data.punchInAt ?? nowIso();
    const attendanceDate = punchInAt.slice(0, 10);

    const active = await store.findAll<StaffAttendance>(
      "staff_attendance",
      (a) => a.userId === req.auth!.userId && a.status === "CHECKED_IN",
    );
    if (active.length > 0) {
      res.status(409).json({
        error: "Already checked in. Please punch out before checking in again.",
        activeAttendance: active[0],
      });
      return;
    }

    const distance = calculateHaversineDistanceMeters(
      parsed.data.latitude,
      parsed.data.longitude,
      site.latitude,
      site.longitude,
    );
    const withinGeofence = distance <= site.geofenceRadiusMeters;

    const record = await store.runInTransaction(async (tx) => {
      const att: StaffAttendance = {
        id: newId("att"),
        userId: req.auth!.userId,
        userName: req.auth!.name,
        employeeCode: user?.employeeCode ?? "EMP",
        siteId: site.id,
        siteName: site.name,
        attendanceDate,
        punchInAt,
        punchInLat: parsed.data.latitude,
        punchInLng: parsed.data.longitude,
        distanceFromSiteMeters: distance,
        withinGeofence,
        workedHours: 0,
        overtimeHours: 0,
        status: "CHECKED_IN",
        notes: parsed.data.notes,
      };
      await tx.insert("staff_attendance", att);
      await tx.insert<LocationLog>("location_logs", {
        id: newId("loc"),
        attendanceId: att.id,
        userId: req.auth!.userId,
        siteId: site.id,
        latitude: parsed.data.latitude,
        longitude: parsed.data.longitude,
        withinGeofence,
        recordedAt: punchInAt,
      });
      return att;
    });

    res.status(201).json({ attendance: record });
  });

  router.post("/location-ping", requireAuth, requirePermission("attendance:self"), async (req, res) => {
    const parsed = locationPingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid GPS coordinates" });
      return;
    }

    const att = await store.findById<StaffAttendance>(
      "staff_attendance",
      parsed.data.attendanceId,
    );
    if (!att || att.userId !== req.auth!.userId) {
      res.status(404).json({ error: "Active attendance session not found" });
      return;
    }
    if (att.status !== "CHECKED_IN") {
      res.status(409).json({
        error: "Working-hour tracking is permitted only while checked in",
      });
      return;
    }

    const site = await store.findById<Site>("sites", att.siteId);
    const distance = site
      ? calculateHaversineDistanceMeters(
          parsed.data.latitude,
          parsed.data.longitude,
          site.latitude,
          site.longitude,
        )
      : 0;
    const withinGeofence = site ? distance <= site.geofenceRadiusMeters : true;

    const log: LocationLog = {
      id: newId("loc"),
      attendanceId: att.id,
      userId: req.auth!.userId,
      siteId: att.siteId,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      accuracyMeters: parsed.data.accuracyMeters,
      withinGeofence,
      recordedAt: nowIso(),
    };
    await store.insert("location_logs", log);
    res.status(201).json({ log, distanceMeters: distance });
  });

  router.post("/punch-out", requireAuth, requirePermission("attendance:self"), async (req, res) => {
    const parsed = punchOutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid punch-out payload" });
      return;
    }

    let att: StaffAttendance | null = null;
    if (parsed.data.attendanceId) {
      att = await store.findById<StaffAttendance>(
        "staff_attendance",
        parsed.data.attendanceId,
      );
    } else {
      const open = await store.findAll<StaffAttendance>(
        "staff_attendance",
        (a) => a.userId === req.auth!.userId && a.status === "CHECKED_IN",
      );
      att = open[0] ?? null;
    }

    if (!att || att.userId !== req.auth!.userId) {
      res.status(404).json({ error: "No active check-in found" });
      return;
    }
    if (att.status !== "CHECKED_IN") {
      res.status(409).json({ error: "Attendance already punched out" });
      return;
    }

    const punchOutAt = parsed.data.punchOutAt ?? nowIso();
    const diffHours =
      (new Date(punchOutAt).getTime() - new Date(att.punchInAt).getTime()) /
      3600000;
    const evaluated = evaluateAttendanceStatus(Math.max(0, diffHours));

    const updated = await store.runInTransaction(async (tx) => {
      const site = await tx.findById<Site>("sites", att!.siteId);
      const distance = site
        ? calculateHaversineDistanceMeters(
            parsed.data.latitude,
            parsed.data.longitude,
            site.latitude,
            site.longitude,
          )
        : 0;

      const next = (await tx.updateById<StaffAttendance>(
        "staff_attendance",
        att!.id,
        (cur) => ({
          ...cur,
          punchOutAt,
          punchOutLat: parsed.data.latitude,
          punchOutLng: parsed.data.longitude,
          workedHours: evaluated.workedHours,
          overtimeHours: evaluated.overtimeHours,
          status: evaluated.status,
          notes: parsed.data.notes ?? cur.notes,
        }),
      ))!;

      await tx.insert<LocationLog>("location_logs", {
        id: newId("loc"),
        attendanceId: att!.id,
        userId: req.auth!.userId,
        siteId: att!.siteId,
        latitude: parsed.data.latitude,
        longitude: parsed.data.longitude,
        withinGeofence: site ? distance <= site.geofenceRadiusMeters : true,
        recordedAt: punchOutAt,
      });

      return next;
    });

    res.json({ attendance: updated });
  });

  router.get("/", requireAuth, async (req, res) => {
    const canReadAll = hasPermission(req.auth!.role, "attendance:read_all");
    const siteId = typeof req.query.siteId === "string" ? req.query.siteId : undefined;
    const from = typeof req.query.from === "string" ? req.query.from : undefined;
    const to = typeof req.query.to === "string" ? req.query.to : undefined;

    const records = await store.findAll<StaffAttendance>("staff_attendance", (a) => {
      if (!canReadAll && a.userId !== req.auth!.userId) return false;
      if (!assertSiteAccess(req.auth!, a.siteId)) return false;
      if (siteId && siteId !== "ALL" && a.siteId !== siteId) return false;
      if (from && a.attendanceDate < from) return false;
      if (to && a.attendanceDate > to) return false;
      return true;
    });

    res.json({ records });
  });

  router.get("/:id/locations", requireAuth, async (req, res) => {
    const att = await store.findById<StaffAttendance>("staff_attendance", String(req.params.id));
    if (!att) {
      res.status(404).json({ error: "Attendance record not found" });
      return;
    }
    const canReadAll = hasPermission(req.auth!.role, "attendance:read_all");
    if (!canReadAll && att.userId !== req.auth!.userId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    const logs = await store.findAll<LocationLog>(
      "location_logs",
      (l) => l.attendanceId === att.id,
    );
    res.json({ logs: logs.reverse() });
  });

  router.get("/report", requireAuth, requirePermission("attendance:read_all"), async (req, res) => {
    const period = typeof req.query.period === "string" ? req.query.period : "monthly";
    const siteId = typeof req.query.siteId === "string" ? req.query.siteId : undefined;
    const today = todayIso();
    const d = new Date(`${today}T00:00:00Z`);
    if (period === "daily") {
      // today only
    } else if (period === "weekly") {
      d.setUTCDate(d.getUTCDate() - 6);
    } else {
      d.setUTCDate(d.getUTCDate() - 29);
    }
    const fromDate = period === "daily" ? today : d.toISOString().slice(0, 10);

    const records = await store.findAll<StaffAttendance>(
      "staff_attendance",
      (a) =>
        assertSiteAccess(req.auth!, a.siteId) &&
        (!siteId || siteId === "ALL" || a.siteId === siteId) &&
        a.attendanceDate >= fromDate,
    );

    const byEmployee = new Map<
      string,
      {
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
    >();

    for (const r of records) {
      const cur = byEmployee.get(r.userId) ?? {
        userId: r.userId,
        userName: r.userName,
        employeeCode: r.employeeCode,
        presentDays: 0,
        halfDays: 0,
        absentDays: 0,
        checkedInDays: 0,
        totalWorkedHours: 0,
        totalOvertimeHours: 0,
      };
      if (r.status === "PRESENT") cur.presentDays += 1;
      else if (r.status === "HALF_DAY") cur.halfDays += 1;
      else if (r.status === "ABSENT") cur.absentDays += 1;
      else cur.checkedInDays += 1;

      cur.totalWorkedHours = round2(cur.totalWorkedHours + r.workedHours);
      cur.totalOvertimeHours = round2(cur.totalOvertimeHours + r.overtimeHours);
      byEmployee.set(r.userId, cur);
    }

    const summaryList = Array.from(byEmployee.values());
    if (req.query.format === "csv") {
      const header =
        "Employee Code,Name,Present Days,Half Days,Absent Days,Worked Hours,Overtime Hours\n";
      const rows = summaryList
        .map(
          (s) =>
            `"${s.employeeCode}","${s.userName}",${s.presentDays},${s.halfDays},${s.absentDays},${s.totalWorkedHours},${s.totalOvertimeHours}`,
        )
        .join("\n");
      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", `attachment; filename="hr-attendance-${period}.csv"`);
      res.send(header + rows);
      return;
    }

    res.json({
      period,
      fromDate,
      toDate: today,
      summary: summaryList,
      totalRecords: records.length,
    });
  });

  router.patch("/:id", requireAuth, requirePermission("attendance:manage"), async (req, res) => {
    const status = req.body?.status;
    if (!["PRESENT", "HALF_DAY", "ABSENT"].includes(status)) {
      res.status(400).json({ error: "Status must be PRESENT, HALF_DAY, or ABSENT" });
      return;
    }
    const workedHours =
      typeof req.body?.workedHours === "number" && req.body.workedHours >= 0
        ? round2(req.body.workedHours)
        : undefined;
    const overtimeHours =
      typeof req.body?.overtimeHours === "number" && req.body.overtimeHours >= 0
        ? round2(req.body.overtimeHours)
        : undefined;

    const updated = await store.updateById<StaffAttendance>(
      "staff_attendance",
      String(req.params.id),
      (cur) => ({
        ...cur,
        status,
        ...(workedHours !== undefined ? { workedHours } : {}),
        ...(overtimeHours !== undefined ? { overtimeHours } : {}),
        ...(typeof req.body?.notes === "string" ? { notes: req.body.notes } : {}),
      }),
    );
    if (!updated) {
      res.status(404).json({ error: "Attendance record not found" });
      return;
    }
    res.json({ attendance: updated });
  });

  router.post("/manual", requireAuth, requirePermission("attendance:manage"), async (req, res) => {
    const userId = String(req.body?.userId ?? "");
    const siteId = String(req.body?.siteId ?? "");
    const attendanceDate = String(req.body?.attendanceDate ?? todayIso());
    const workedHours = Number(req.body?.workedHours ?? 8);
    const notes = typeof req.body?.notes === "string" ? req.body.notes : "Manual HR entry";

    const [user, site] = await Promise.all([
      store.findById<UserRecord>("users", userId),
      store.findById<Site>("sites", siteId),
    ]);
    if (!user || !site) {
      res.status(404).json({ error: "Employee or Site not found" });
      return;
    }
    const ev = evaluateAttendanceStatus(workedHours);
    const record: StaffAttendance = {
      id: newId("att"),
      userId: user.id,
      userName: user.name,
      employeeCode: user.employeeCode,
      siteId: site.id,
      siteName: site.name,
      attendanceDate,
      punchInAt: `${attendanceDate}T09:00:00.000Z`,
      punchOutAt: `${attendanceDate}T17:00:00.000Z`,
      punchInLat: site.latitude,
      punchInLng: site.longitude,
      punchOutLat: site.latitude,
      punchOutLng: site.longitude,
      distanceFromSiteMeters: 0,
      withinGeofence: true,
      workedHours: ev.workedHours,
      overtimeHours: ev.overtimeHours,
      status: ev.status,
      notes,
    };
    await store.insert("staff_attendance", record);
    res.status(201).json({ attendance: record });
  });

  router.delete("/:id", requireAuth, requirePermission("attendance:manage"), async (req, res) => {
    const ok = await store.deleteById("staff_attendance", String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "Attendance record not found" });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
