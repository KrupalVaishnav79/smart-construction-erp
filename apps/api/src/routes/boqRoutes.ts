import { Router } from "express";
import { z } from "zod";
import {
  calculateBoqMetrics,
  round2,
  type BoqItem,
  type InventoryMovement,
  type InventoryStock,
  type MaterialConsumptionEntry,
  type Site,
} from "@erp/shared";
import type { AppConfig } from "../config.js";
import type { ErpStore, TxContext } from "../db/store.js";
import {
  assertSiteAccess,
  createAuthMiddleware,
  requirePermission,
} from "../middleware/auth.js";
import { newId, nowIso, todayIso } from "../utils/id.js";
import { pushNotification, writeAuditLog } from "../services/notificationService.js";

const createBoqSchema = z.object({
  siteId: z.string().min(1),
  itemCode: z.string().min(2).max(40),
  category: z.string().min(2).max(80),
  materialName: z.string().min(2).max(120),
  unit: z.string().min(1).max(24),
  approvedQty: z.number().positive(),
  approvedRate: z.number().nonnegative(),
  alertThresholdPct: z.number().min(50).max(100).default(90),
});

const consumeSchema = z.object({
  siteId: z.string().min(1),
  boqItemId: z.string().min(1),
  qtyConsumed: z.number().positive(),
  consumptionDate: z.string().min(8).default(todayIso()),
  workArea: z.string().min(2).max(150),
  dprId: z.string().optional(),
});

export async function recordConsumptionWithinTx(
  tx: TxContext,
  input: {
    siteId: string;
    boqItemId: string;
    qtyConsumed: number;
    consumptionDate: string;
    workArea: string;
    dprId?: string;
    actor: { userId: string; userName: string };
  },
) {
  const boq = await tx.findById<BoqItem>("boq_items", input.boqItemId);
  if (!boq || boq.siteId !== input.siteId) {
    throw Object.assign(new Error("BOQ item not found for this site"), { status: 404 });
  }

  const timestamp = nowIso();
  const nextConsumed = round2(boq.consumedQty + input.qtyConsumed);
  const updatedBoq: BoqItem = {
    ...boq,
    consumedQty: nextConsumed,
    updatedAt: timestamp,
  };
  await tx.upsertById("boq_items", updatedBoq);

  const entry: MaterialConsumptionEntry = {
    id: newId("cons"),
    siteId: input.siteId,
    boqItemId: boq.id,
    materialCode: boq.itemCode,
    materialName: boq.materialName,
    unit: boq.unit,
    qtyConsumed: round2(input.qtyConsumed),
    consumptionDate: input.consumptionDate,
    workArea: input.workArea,
    dprId: input.dprId,
    recordedBy: input.actor.userId,
    createdAt: timestamp,
  };
  await tx.insert("material_consumptions", entry);

  // Deduct from site inventory stock if present
  const stocks = await tx.findAll<InventoryStock>(
    "inventory_stock",
    (s) =>
      s.siteId === input.siteId &&
      (s.boqItemId === boq.id ||
        s.materialCode.toLowerCase() === boq.itemCode.toLowerCase()),
  );
  const stock = stocks[0];
  if (stock) {
    await tx.upsertById<InventoryStock>("inventory_stock", {
      ...stock,
      currentQty: round2(stock.currentQty - input.qtyConsumed),
      totalConsumedQty: round2(stock.totalConsumedQty + input.qtyConsumed),
      lastUpdatedAt: timestamp,
    });
    await tx.insert<InventoryMovement>("inventory_movements", {
      id: newId("mov"),
      siteId: input.siteId,
      stockId: stock.id,
      materialCode: boq.itemCode,
      materialName: boq.materialName,
      movementType: "CONSUMPTION_OUT",
      qty: round2(input.qtyConsumed),
      referenceType: input.dprId ? "DPR" : "CONSUMPTION",
      referenceId: input.dprId ?? entry.id,
      remarks: input.workArea,
      createdBy: input.actor.userId,
      createdAt: timestamp,
    });
  }

  const metrics = calculateBoqMetrics(updatedBoq);
  if (metrics.status === "EXCEEDED" || metrics.status === "WARNING") {
    const site = await tx.findById<Site>("sites", input.siteId);
    await pushNotification(tx, {
      targetRoles: ["ADMIN", "PROJECT_MANAGER", "PURCHASE_MANAGER"],
      siteId: input.siteId,
      module: "BOQ",
      severity: metrics.status === "EXCEEDED" ? "CRITICAL" : "WARNING",
      title:
        metrics.status === "EXCEEDED"
          ? `Excess Material Alert: ${boq.materialName}`
          : `BOQ ${metrics.utilizationPct}% Consumed: ${boq.materialName}`,
      message: `${site?.name ?? input.siteId}: Consumed ${updatedBoq.consumedQty} ${boq.unit} against approved BOQ ${boq.approvedQty} ${boq.unit} (Remaining: ${metrics.remainingBoqBalance} ${boq.unit}).`,
      referenceId: `${boq.id}:${metrics.status}`,
    });
  }

  await writeAuditLog(tx, {
    userId: input.actor.userId,
    userName: input.actor.userName,
    action: "RECORD_MATERIAL_CONSUMPTION",
    module: "BOQ",
    referenceId: entry.id,
    detail: `${boq.materialName}: -${input.qtyConsumed} ${boq.unit} (${input.workArea})`,
  });

  return { entry, boq: updatedBoq, metrics };
}

export function createBoqRouter(store: ErpStore, config: AppConfig): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(store, config.jwtSecret);

  router.get("/", requireAuth, requirePermission("boq:read"), async (req, res) => {
    const siteId = typeof req.query.siteId === "string" ? req.query.siteId : undefined;
    const items = await store.findAll<BoqItem>(
      "boq_items",
      (b) => assertSiteAccess(req.auth!, b.siteId) && (!siteId || siteId === "ALL" || b.siteId === siteId),
    );
    const enriched = items.map((item) => ({
      ...item,
      metrics: calculateBoqMetrics(item),
    }));
    res.json({ items: enriched });
  });

  router.post("/", requireAuth, requirePermission("boq:write"), async (req, res) => {
    const parsed = createBoqSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid BOQ item" });
      return;
    }
    const timestamp = nowIso();
    const item: BoqItem = {
      id: newId("boq"),
      ...parsed.data,
      purchasedQty: 0,
      consumedQty: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await store.insert("boq_items", item);
    res.status(201).json({ item: { ...item, metrics: calculateBoqMetrics(item) } });
  });

  router.patch("/:id", requireAuth, requirePermission("boq:write"), async (req, res) => {
    const parsed = createBoqSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid BOQ update payload" });
      return;
    }
    const updated = await store.updateById<BoqItem>(
      "boq_items",
      String(req.params.id),
      (cur) => ({
        ...cur,
        ...parsed.data,
        updatedAt: nowIso(),
      }),
    );
    if (!updated) {
      res.status(404).json({ error: "BOQ item not found" });
      return;
    }
    res.json({ item: { ...updated, metrics: calculateBoqMetrics(updated) } });
  });

  router.delete("/:id", requireAuth, requirePermission("boq:write"), async (req, res) => {
    const ok = await store.deleteById("boq_items", String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "BOQ item not found" });
      return;
    }
    res.json({ ok: true });
  });

  router.post("/consume", requireAuth, requirePermission("inventory:consume"), async (req, res) => {
    const parsed = consumeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid consumption payload" });
      return;
    }
    if (!assertSiteAccess(req.auth!, parsed.data.siteId)) {
      res.status(403).json({ error: "No access to this site" });
      return;
    }

    try {
      const result = await store.runInTransaction((tx) =>
        recordConsumptionWithinTx(tx, {
          ...parsed.data,
          actor: { userId: req.auth!.userId, userName: req.auth!.name },
        }),
      );
      res.status(201).json(result);
    } catch (err: unknown) {
      const status =
        typeof (err as { status?: number })?.status === "number"
          ? (err as { status: number }).status
          : 500;
      res.status(status).json({
        error: err instanceof Error ? err.message : "Failed to record consumption",
      });
    }
  });

  router.get("/consumption-history", requireAuth, requirePermission("boq:read"), async (req, res) => {
    const siteId = typeof req.query.siteId === "string" ? req.query.siteId : undefined;
    const records = await store.findAll<MaterialConsumptionEntry>(
      "material_consumptions",
      (c) => assertSiteAccess(req.auth!, c.siteId) && (!siteId || siteId === "ALL" || c.siteId === siteId),
    );
    res.json({ records });
  });

  router.get("/report", requireAuth, requirePermission("boq:read"), async (req, res) => {
    const siteId = typeof req.query.siteId === "string" ? req.query.siteId : undefined;
    const sites = await store.findAll<Site>("sites", (s) =>
      assertSiteAccess(req.auth!, s.id) && (!siteId || siteId === "ALL" || s.id === siteId),
    );
    const items = await store.findAll<BoqItem>("boq_items", (b) =>
      assertSiteAccess(req.auth!, b.siteId) && (!siteId || siteId === "ALL" || b.siteId === siteId),
    );

    const bySite = sites.map((site) => {
      const siteItems = items
        .filter((i) => i.siteId === site.id)
        .map((i) => ({ ...i, metrics: calculateBoqMetrics(i) }));
      return {
        siteId: site.id,
        siteName: site.name,
        totalApprovedValue: round2(
          siteItems.reduce((a, b) => a + b.approvedQty * b.approvedRate, 0),
        ),
        totalConsumedValue: round2(
          siteItems.reduce((a, b) => a + b.consumedQty * b.approvedRate, 0),
        ),
        exceededCount: siteItems.filter((i) => i.metrics.status === "EXCEEDED").length,
        warningCount: siteItems.filter((i) => i.metrics.status === "WARNING").length,
        items: siteItems,
      };
    });

    res.json({ report: bySite });
  });

  return router;
}
