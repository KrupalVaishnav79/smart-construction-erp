import { Router } from "express";
import { z } from "zod";
import {
  LABOUR_CATEGORIES,
  round2,
  type DprReport,
  type LabourAttendanceRecord,
  type Site,
} from "@erp/shared";
import type { AppConfig } from "../config.js";
import type { ErpStore } from "../db/store.js";
import {
  assertSiteAccess,
  createAuthMiddleware,
  requirePermission,
} from "../middleware/auth.js";
import { newId, nowIso, todayIso } from "../utils/id.js";
import { pushNotification, writeAuditLog } from "../services/notificationService.js";
import { recordConsumptionWithinTx } from "./boqRoutes.js";

const markLabourSchema = z.object({
  siteId: z.string().min(1),
  attendanceDate: z.string().min(8).default(todayIso()),
  contractorId: z.string().optional(),
  entries: z
    .array(
      z.object({
        workerName: z.string().min(1).max(100),
        category: z.enum(LABOUR_CATEGORIES),
        shift: z.enum(["FULL_DAY", "HALF_DAY", "ABSENT"]),
        overtimeHours: z.number().min(0).max(12).default(0),
        dailyWage: z.number().nonnegative(),
      }),
    )
    .min(1),
});

const createDprSchema = z.object({
  siteId: z.string().min(1),
  reportDate: z.string().min(8).default(todayIso()),
  weather: z.enum(["CLEAR", "CLOUDY", "RAINY", "EXTREME_HEAT"]).default("CLEAR"),
  workSummary: z.string().min(5).max(1000),
  activities: z
    .array(
      z.object({
        activityName: z.string().min(2).max(150),
        locationArea: z.string().min(1).max(120),
        quantityDone: z.number().nonnegative(),
        unit: z.string().min(1).max(24),
        progressPct: z.number().min(0).max(100),
      }),
    )
    .default([]),
  labourSummary: z.record(z.number().int().nonnegative()).optional(),
  materialsUsed: z
    .array(
      z.object({
        boqItemId: z.string().optional(),
        materialName: z.string().min(1),
        qty: z.number().positive(),
        unit: z.string().min(1),
      }),
    )
    .default([]),
  machineryUsed: z.array(z.string()).default([]),
  hindrances: z.string().max(500).optional(),
  photoFileIds: z.array(z.string()).default([]),
});

export function createDprRouter(store: ErpStore, config: AppConfig): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(store, config.jwtSecret);

  router.get("/labour", requireAuth, requirePermission("labour:read"), async (req, res) => {
    const siteId = typeof req.query.siteId === "string" ? req.query.siteId : undefined;
    const date = typeof req.query.date === "string" ? req.query.date : undefined;

    const records = await store.findAll<LabourAttendanceRecord>(
      "labour_attendance",
      (l) =>
        assertSiteAccess(req.auth!, l.siteId) &&
        (!siteId || siteId === "ALL" || l.siteId === siteId) &&
        (!date || l.attendanceDate === date),
    );
    res.json({ records });
  });

  router.get("/labour/summary", requireAuth, requirePermission("labour:read"), async (req, res) => {
    const siteId = typeof req.query.siteId === "string" ? req.query.siteId : undefined;
    const date = typeof req.query.date === "string" ? req.query.date : todayIso();

    const records = await store.findAll<LabourAttendanceRecord>(
      "labour_attendance",
      (l) =>
        assertSiteAccess(req.auth!, l.siteId) &&
        (!siteId || siteId === "ALL" || l.siteId === siteId) &&
        l.attendanceDate === date &&
        l.shift !== "ABSENT",
    );

    const byCategory: Record<string, { count: number; totalWage: number }> = {};
    let totalWorkers = 0;
    let totalWage = 0;

    for (const r of records) {
      totalWorkers += 1;
      totalWage = round2(totalWage + r.totalWage);
      const cur = byCategory[r.category] ?? { count: 0, totalWage: 0 };
      cur.count += 1;
      cur.totalWage = round2(cur.totalWage + r.totalWage);
      byCategory[r.category] = cur;
    }

    res.json({ date, totalWorkers, totalWage, byCategory });
  });

  router.post("/labour/mark", requireAuth, requirePermission("labour:mark"), async (req, res) => {
    const parsed = markLabourSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid labour payload" });
      return;
    }
    if (!assertSiteAccess(req.auth!, parsed.data.siteId)) {
      res.status(403).json({ error: "No access to this site" });
      return;
    }

    const timestamp = nowIso();
    const created: LabourAttendanceRecord[] = [];

    await store.runInTransaction(async (tx) => {
      for (const item of parsed.data.entries) {
        const shiftFactor =
          item.shift === "FULL_DAY" ? 1 : item.shift === "HALF_DAY" ? 0.5 : 0;
        const hourlyRate = item.dailyWage / 8;
        const totalWage = round2(
          item.dailyWage * shiftFactor + item.overtimeHours * hourlyRate,
        );
        const rec: LabourAttendanceRecord = {
          id: newId("lab"),
          siteId: parsed.data.siteId,
          contractorId: parsed.data.contractorId,
          attendanceDate: parsed.data.attendanceDate,
          workerName: item.workerName.trim(),
          category: item.category,
          shift: item.shift,
          overtimeHours: item.overtimeHours,
          dailyWage: item.dailyWage,
          totalWage,
          markedBy: req.auth!.userId,
          createdAt: timestamp,
        };
        await tx.insert("labour_attendance", rec);
        created.push(rec);
      }
    });

    res.status(201).json({ records: created });
  });

  router.get("/dprs", requireAuth, requirePermission("dpr:read"), async (req, res) => {
    const siteId = typeof req.query.siteId === "string" ? req.query.siteId : undefined;
    const dprs = await store.findAll<DprReport>(
      "dpr_reports",
      (d) => assertSiteAccess(req.auth!, d.siteId) && (!siteId || siteId === "ALL" || d.siteId === siteId),
    );
    res.json({ dprs });
  });

  router.post("/dprs", requireAuth, requirePermission("dpr:submit"), async (req, res) => {
    const parsed = createDprSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid DPR payload" });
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

    const dpr = await store.runInTransaction(async (tx) => {
      // Auto-aggregate labour deployed from Labour Attendance if caller omitted labourSummary
      let labourSummary = parsed.data.labourSummary;
      if (!labourSummary || Object.keys(labourSummary).length === 0) {
        const dayLabour = await tx.findAll<LabourAttendanceRecord>(
          "labour_attendance",
          (l) =>
            l.siteId === site.id &&
            l.attendanceDate === parsed.data.reportDate &&
            l.shift !== "ABSENT",
        );
        labourSummary = {};
        for (const l of dayLabour) {
          labourSummary[l.category] = (labourSummary[l.category] ?? 0) + 1;
        }
      }

      const totalLabourCount = Object.values(labourSummary).reduce(
        (acc, n) => acc + n,
        0,
      );

      const dprId = newId("dpr");
      const report: DprReport = {
        id: dprId,
        siteId: site.id,
        siteName: site.name,
        reportDate: parsed.data.reportDate,
        weather: parsed.data.weather,
        workSummary: parsed.data.workSummary.trim(),
        activities: parsed.data.activities,
        labourSummary,
        totalLabourCount,
        materialsUsed: parsed.data.materialsUsed,
        machineryUsed: parsed.data.machineryUsed,
        hindrances: parsed.data.hindrances,
        photoFileIds: parsed.data.photoFileIds,
        status: "SUBMITTED",
        submittedBy: req.auth!.userId,
        submittedByName: req.auth!.name,
        createdAt: nowIso(),
      };
      await tx.insert("dpr_reports", report);

      // Automatically propagate BOQ material consumption if linked
      for (const mat of parsed.data.materialsUsed) {
        if (mat.boqItemId) {
          await recordConsumptionWithinTx(tx, {
            siteId: site.id,
            boqItemId: mat.boqItemId,
            qtyConsumed: mat.qty,
            consumptionDate: parsed.data.reportDate,
            workArea: `DPR ${parsed.data.reportDate}`,
            dprId,
            actor: { userId: req.auth!.userId, userName: req.auth!.name },
          });
        }
      }

      await pushNotification(tx, {
        targetRoles: ["ADMIN", "PROJECT_MANAGER"],
        siteId: site.id,
        module: "DPR",
        severity: "INFO",
        title: `DPR Submitted: ${site.name} (${report.reportDate})`,
        message: `${req.auth!.name} submitted DPR (${totalLabourCount} workers): ${report.workSummary.slice(0, 90)}`,
        referenceId: report.id,
      });

      await writeAuditLog(tx, {
        userId: req.auth!.userId,
        userName: req.auth!.name,
        action: "SUBMIT_DPR",
        module: "DPR",
        referenceId: report.id,
        detail: `DPR submitted for ${site.name} (${report.reportDate})`,
      });

      return report;
    });

    res.status(201).json({ dpr });
  });

  router.post("/dprs/:id/review", requireAuth, requirePermission("dpr:approve"), async (req, res) => {
    const decision = req.body?.status;
    if (decision !== "APPROVED" && decision !== "RETURNED") {
      res.status(400).json({ error: "Decision must be APPROVED or RETURNED" });
      return;
    }

    const updated = await store.updateById<DprReport>(
      "dpr_reports",
      String(req.params.id),
      (cur) => ({
        ...cur,
        status: decision,
        reviewRemarks:
          typeof req.body?.remarks === "string" ? req.body.remarks : cur.reviewRemarks,
        reviewedBy: req.auth!.userId,
        reviewedAt: nowIso(),
      }),
    );

    if (!updated) {
      res.status(404).json({ error: "DPR not found" });
      return;
    }

    await store.runInTransaction(async (tx) => {
      await pushNotification(tx, {
        targetRoles: ["SITE_ENGINEER", "SUPERVISOR"],
        targetUserId: updated.submittedBy,
        siteId: updated.siteId,
        module: "DPR",
        severity: decision === "RETURNED" ? "WARNING" : "INFO",
        title: `DPR ${decision}: ${updated.siteName}`,
        message: `DPR for ${updated.reportDate} marked ${decision} by ${req.auth!.name}.`,
        referenceId: updated.id,
      });
    });

    res.json({ dpr: updated });
  });

  router.patch("/labour/:id", requireAuth, requirePermission("labour:mark"), async (req, res) => {
    const updated = await store.updateById<LabourAttendanceRecord>(
      "labour_attendance",
      String(req.params.id),
      (cur) => {
        const shift = (req.body?.shift ?? cur.shift) as LabourAttendanceRecord["shift"];
        const dailyWage = Number(req.body?.dailyWage ?? cur.dailyWage);
        const overtimeHours = Number(req.body?.overtimeHours ?? cur.overtimeHours);
        const shiftFactor = shift === "FULL_DAY" ? 1 : shift === "HALF_DAY" ? 0.5 : 0;
        const totalWage = round2(dailyWage * shiftFactor + overtimeHours * (dailyWage / 8));
        return {
          ...cur,
          workerName: typeof req.body?.workerName === "string" ? req.body.workerName.trim() : cur.workerName,
          category: req.body?.category ?? cur.category,
          shift,
          dailyWage,
          overtimeHours,
          totalWage,
        };
      },
    );
    if (!updated) {
      res.status(404).json({ error: "Labour record not found" });
      return;
    }
    res.json({ record: updated });
  });

  router.delete("/labour/:id", requireAuth, requirePermission("labour:mark"), async (req, res) => {
    const ok = await store.deleteById("labour_attendance", String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "Labour record not found" });
      return;
    }
    res.json({ ok: true });
  });

  router.patch("/dprs/:id", requireAuth, requirePermission("dpr:submit"), async (req, res) => {
    const updated = await store.updateById<DprReport>(
      "dpr_reports",
      String(req.params.id),
      (cur) => ({
        ...cur,
        ...(typeof req.body?.workSummary === "string" ? { workSummary: req.body.workSummary } : {}),
        ...(req.body?.weather ? { weather: req.body.weather } : {}),
        ...(typeof req.body?.hindrances === "string" ? { hindrances: req.body.hindrances } : {}),
      }),
    );
    if (!updated) {
      res.status(404).json({ error: "DPR not found" });
      return;
    }
    res.json({ dpr: updated });
  });

  router.delete("/dprs/:id", requireAuth, requirePermission("dpr:submit"), async (req, res) => {
    const ok = await store.deleteById("dpr_reports", String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "DPR not found" });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
