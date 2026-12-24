import { Router } from "express";
import { z } from "zod";
import type {
  Contractor,
  LabourTradeMaster,
  MachineryMaster,
  MaterialMaster,
  Site,
  UnitMaster,
  Vendor,
  WorkActivityMaster,
  WorkerMaster,
} from "@erp/shared";
import type { AppConfig } from "../config.js";
import type { ErpStore } from "../db/store.js";
import { createAuthMiddleware, requirePermission } from "../middleware/auth.js";
import { newId, nowIso } from "../utils/id.js";

const unitSchema = z.object({
  code: z.string().min(1).max(20),
  name: z.string().min(1).max(80),
  active: z.boolean().default(true),
});

const materialSchema = z.object({
  materialCode: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  category: z.string().min(2).max(80),
  unit: z.string().min(1).max(24),
  defaultRate: z.number().nonnegative(),
  gstRatePct: z.number().min(0).max(28).default(18),
  hsnCode: z.string().max(20).optional(),
  active: z.boolean().default(true),
});

const tradeSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(80),
  defaultDailyWage: z.number().nonnegative(),
  overtimeMultiplier: z.number().min(1).max(3).default(1),
  active: z.boolean().default(true),
});

const workerSchema = z.object({
  workerCode: z.string().min(2).max(32),
  name: z.string().min(2).max(120),
  tradeCode: z.string().min(2).max(40),
  contractorId: z.string().optional(),
  siteId: z.string().optional(),
  phone: z.string().max(24).optional(),
  dailyWage: z.number().nonnegative(),
  active: z.boolean().default(true),
});

const machinerySchema = z.object({
  equipmentCode: z.string().min(2).max(32),
  name: z.string().min(2).max(120),
  category: z.string().min(2).max(80),
  ownership: z.enum(["OWNED", "RENTED"]).default("OWNED"),
  dailyRate: z.number().nonnegative(),
  siteId: z.string().optional(),
  status: z.enum(["OPERATIONAL", "MAINTENANCE"]).default("OPERATIONAL"),
});

const activitySchema = z.object({
  code: z.string().min(2).max(32),
  name: z.string().min(2).max(120),
  defaultUnit: z.string().min(1).max(24),
  category: z.string().min(2).max(80),
  active: z.boolean().default(true),
});

export function createMasterTablesRouter(
  store: ErpStore,
  config: AppConfig,
): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(store, config.jwtSecret);

  // Unified lookup endpoint for dropdown references across all modules
  router.get("/all", requireAuth, async (_req, res) => {
    const [
      units,
      materials,
      trades,
      workers,
      machinery,
      activities,
      vendors,
      contractors,
      sites,
    ] = await Promise.all([
      store.findAll<UnitMaster>("units"),
      store.findAll<MaterialMaster>("materials"),
      store.findAll<LabourTradeMaster>("labour_trades"),
      store.findAll<WorkerMaster>("workers"),
      store.findAll<MachineryMaster>("machinery"),
      store.findAll<WorkActivityMaster>("work_activities"),
      store.findAll<Vendor>("vendors"),
      store.findAll<Contractor>("contractors"),
      store.findAll<Site>("sites"),
    ]);

    res.json({
      units,
      materials,
      trades,
      workers,
      machinery,
      activities,
      vendors,
      contractors,
      sites,
    });
  });

  // 1. Unit Master
  router.get("/units", requireAuth, async (_req, res) => {
    res.json({ units: await store.findAll<UnitMaster>("units") });
  });
  router.post("/units", requireAuth, requirePermission("sites:write"), async (req, res) => {
    const parsed = unitSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid unit" });
      return;
    }
    const unit: UnitMaster = {
      id: newId("uom"),
      ...parsed.data,
      code: parsed.data.code.trim(),
      createdAt: nowIso(),
    };
    await store.insert("units", unit);
    res.status(201).json({ unit });
  });
  router.patch("/units/:id", requireAuth, requirePermission("sites:write"), async (req, res) => {
    const parsed = unitSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid unit update" });
      return;
    }
    const updated = await store.updateById<UnitMaster>("units", String(req.params.id), (c) => ({
      ...c,
      ...parsed.data,
    }));
    if (!updated) {
      res.status(404).json({ error: "Unit not found" });
      return;
    }
    res.json({ unit: updated });
  });
  router.delete("/units/:id", requireAuth, requirePermission("sites:write"), async (req, res) => {
    const ok = await store.deleteById("units", String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "Unit not found" });
      return;
    }
    res.json({ ok: true });
  });

  // 2. Material Master
  router.get("/materials", requireAuth, async (_req, res) => {
    res.json({ materials: await store.findAll<MaterialMaster>("materials") });
  });
  router.post("/materials", requireAuth, requirePermission("boq:write"), async (req, res) => {
    const parsed = materialSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid material" });
      return;
    }
    const material: MaterialMaster = {
      id: newId("mat"),
      ...parsed.data,
      materialCode: parsed.data.materialCode.trim().toUpperCase(),
      createdAt: nowIso(),
    };
    await store.insert("materials", material);
    res.status(201).json({ material });
  });
  router.patch("/materials/:id", requireAuth, requirePermission("boq:write"), async (req, res) => {
    const parsed = materialSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid material update" });
      return;
    }
    const updated = await store.updateById<MaterialMaster>(
      "materials",
      String(req.params.id),
      (c) => ({ ...c, ...parsed.data }),
    );
    if (!updated) {
      res.status(404).json({ error: "Material not found" });
      return;
    }
    res.json({ material: updated });
  });
  router.delete("/materials/:id", requireAuth, requirePermission("boq:write"), async (req, res) => {
    const ok = await store.deleteById("materials", String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "Material not found" });
      return;
    }
    res.json({ ok: true });
  });

  // 3. Labour Trade Master
  router.get("/trades", requireAuth, async (_req, res) => {
    res.json({ trades: await store.findAll<LabourTradeMaster>("labour_trades") });
  });
  router.post("/trades", requireAuth, requirePermission("labour:mark"), async (req, res) => {
    const parsed = tradeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid trade" });
      return;
    }
    const trade: LabourTradeMaster = {
      id: newId("trd"),
      ...parsed.data,
      code: parsed.data.code.trim().toUpperCase().replace(/\s+/g, "_"),
      createdAt: nowIso(),
    };
    await store.insert("labour_trades", trade);
    res.status(201).json({ trade });
  });
  router.patch("/trades/:id", requireAuth, requirePermission("labour:mark"), async (req, res) => {
    const parsed = tradeSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid trade update" });
      return;
    }
    const updated = await store.updateById<LabourTradeMaster>(
      "labour_trades",
      String(req.params.id),
      (c) => ({ ...c, ...parsed.data }),
    );
    if (!updated) {
      res.status(404).json({ error: "Trade not found" });
      return;
    }
    res.json({ trade: updated });
  });
  router.delete("/trades/:id", requireAuth, requirePermission("labour:mark"), async (req, res) => {
    const ok = await store.deleteById("labour_trades", String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "Trade not found" });
      return;
    }
    res.json({ ok: true });
  });

  // 4. Worker Master
  router.get("/workers", requireAuth, async (_req, res) => {
    res.json({ workers: await store.findAll<WorkerMaster>("workers") });
  });
  router.post("/workers", requireAuth, requirePermission("labour:mark"), async (req, res) => {
    const parsed = workerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid worker" });
      return;
    }
    const worker: WorkerMaster = {
      id: newId("wrk"),
      ...parsed.data,
      workerCode: parsed.data.workerCode.trim().toUpperCase(),
      createdAt: nowIso(),
    };
    await store.insert("workers", worker);
    res.status(201).json({ worker });
  });
  router.patch("/workers/:id", requireAuth, requirePermission("labour:mark"), async (req, res) => {
    const parsed = workerSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid worker update" });
      return;
    }
    const updated = await store.updateById<WorkerMaster>(
      "workers",
      String(req.params.id),
      (c) => ({ ...c, ...parsed.data }),
    );
    if (!updated) {
      res.status(404).json({ error: "Worker not found" });
      return;
    }
    res.json({ worker: updated });
  });
  router.delete("/workers/:id", requireAuth, requirePermission("labour:mark"), async (req, res) => {
    const ok = await store.deleteById("workers", String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "Worker not found" });
      return;
    }
    res.json({ ok: true });
  });

  // 5. Machinery & Equipment Master
  router.get("/machinery", requireAuth, async (_req, res) => {
    res.json({ machinery: await store.findAll<MachineryMaster>("machinery") });
  });
  router.post("/machinery", requireAuth, requirePermission("sites:write"), async (req, res) => {
    const parsed = machinerySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid machinery" });
      return;
    }
    const machine: MachineryMaster = {
      id: newId("eqp"),
      ...parsed.data,
      equipmentCode: parsed.data.equipmentCode.trim().toUpperCase(),
      createdAt: nowIso(),
    };
    await store.insert("machinery", machine);
    res.status(201).json({ machine });
  });
  router.patch("/machinery/:id", requireAuth, requirePermission("sites:write"), async (req, res) => {
    const parsed = machinerySchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid machinery update" });
      return;
    }
    const updated = await store.updateById<MachineryMaster>(
      "machinery",
      String(req.params.id),
      (c) => ({ ...c, ...parsed.data }),
    );
    if (!updated) {
      res.status(404).json({ error: "Machinery not found" });
      return;
    }
    res.json({ machine: updated });
  });
  router.delete("/machinery/:id", requireAuth, requirePermission("sites:write"), async (req, res) => {
    const ok = await store.deleteById("machinery", String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "Machinery not found" });
      return;
    }
    res.json({ ok: true });
  });

  // 6. Work Activity Master
  router.get("/activities", requireAuth, async (_req, res) => {
    res.json({ activities: await store.findAll<WorkActivityMaster>("work_activities") });
  });
  router.post("/activities", requireAuth, requirePermission("dpr:submit"), async (req, res) => {
    const parsed = activitySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid activity" });
      return;
    }
    const activity: WorkActivityMaster = {
      id: newId("act"),
      ...parsed.data,
      code: parsed.data.code.trim().toUpperCase(),
      createdAt: nowIso(),
    };
    await store.insert("work_activities", activity);
    res.status(201).json({ activity });
  });
  router.patch("/activities/:id", requireAuth, requirePermission("dpr:submit"), async (req, res) => {
    const parsed = activitySchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid activity update" });
      return;
    }
    const updated = await store.updateById<WorkActivityMaster>(
      "work_activities",
      String(req.params.id),
      (c) => ({ ...c, ...parsed.data }),
    );
    if (!updated) {
      res.status(404).json({ error: "Activity not found" });
      return;
    }
    res.json({ activity: updated });
  });
  router.delete("/activities/:id", requireAuth, requirePermission("dpr:submit"), async (req, res) => {
    const ok = await store.deleteById("work_activities", String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "Activity not found" });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
