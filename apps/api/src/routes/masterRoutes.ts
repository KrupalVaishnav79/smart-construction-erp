import { Router } from "express";
import { z } from "zod";
import {
  calculateBoqMetrics,
  evaluateBgEmdExpiry,
  evaluateTenderChecklist,
  round2,
  type BgEmdRecord,
  type BoqItem,
  type ContractorBill,
  type DprReport,
  type InternalNotification,
  type LabourAttendanceRecord,
  type PurchaseEntry,
  type Site,
  type StaffAttendance,
  type Tender,
  type Vendor,
} from "@erp/shared";
import type { AppConfig } from "../config.js";
import type { ErpStore } from "../db/store.js";
import {
  assertSiteAccess,
  createAuthMiddleware,
  requirePermission,
} from "../middleware/auth.js";
import { newId, nowIso, todayIso } from "../utils/id.js";
import { writeAuditLog } from "../services/notificationService.js";

const siteSchema = z.object({
  code: z.string().min(2).max(32),
  name: z.string().min(2).max(120),
  city: z.string().min(2).max(80),
  address: z.string().min(3).max(250),
  clientName: z.string().min(2).max(120),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  geofenceRadiusMeters: z.number().min(20).max(5000).default(200),
  budgetAmount: z.number().positive(),
  startDate: z.string().min(8),
  status: z.enum(["ACTIVE", "COMPLETED", "ON_HOLD"]).default("ACTIVE"),
});

const updateSiteSchema = siteSchema.partial();

const vendorSchema = z.object({
  name: z.string().min(2).max(120),
  gstin: z.string().min(5).max(20),
  phone: z.string().min(6).max(24),
  email: z.string().email().or(z.literal("")),
  address: z.string().min(2).max(200),
  category: z.string().min(2).max(80),
});

export function createMasterRouter(store: ErpStore, config: AppConfig): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(store, config.jwtSecret);

  router.get("/sites", requireAuth, requirePermission("sites:read"), async (req, res) => {
    const sites = await store.findAll<Site>("sites", (s) =>
      assertSiteAccess(req.auth!, s.id),
    );
    res.json({ sites });
  });

  router.post("/sites", requireAuth, requirePermission("sites:write"), async (req, res) => {
    const parsed = siteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid site payload" });
      return;
    }
    const site: Site = {
      id: newId("site"),
      ...parsed.data,
      code: parsed.data.code.trim().toUpperCase(),
      createdAt: nowIso(),
    };
    await store.runInTransaction(async (tx) => {
      await tx.insert("sites", site);
      await writeAuditLog(tx, {
        userId: req.auth!.userId,
        userName: req.auth!.name,
        action: "CREATE_SITE",
        module: "SITE_MASTER",
        referenceId: site.id,
        detail: `Created site ${site.code} (${site.name})`,
      });
    });
    res.status(201).json({ site });
  });

  router.patch("/sites/:id", requireAuth, requirePermission("sites:write"), async (req, res) => {
    const parsed = updateSiteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid site update" });
      return;
    }
    const updated = await store.runInTransaction(async (tx) => {
      const site = await tx.updateById<Site>(
        "sites",
        String(req.params.id),
        (cur) => ({
          ...cur,
          ...parsed.data,
          ...(parsed.data.code ? { code: parsed.data.code.trim().toUpperCase() } : {}),
        }),
      );
      if (!site) return null;
      await writeAuditLog(tx, {
        userId: req.auth!.userId,
        userName: req.auth!.name,
        action: "UPDATE_SITE",
        module: "SITE_MASTER",
        referenceId: site.id,
        detail: `Updated site ${site.code} (status=${site.status})`,
      });
      return site;
    });
    if (!updated) {
      res.status(404).json({ error: "Site not found" });
      return;
    }
    res.json({ site: updated });
  });

  router.delete("/sites/:id", requireAuth, requirePermission("sites:write"), async (req, res) => {
    const ok = await store.deleteById("sites", String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "Site not found" });
      return;
    }
    res.json({ ok: true });
  });

  router.get("/vendors", requireAuth, requirePermission("purchase:read"), async (_req, res) => {
    const vendors = await store.findAll<Vendor>("vendors");
    res.json({ vendors });
  });

  router.post("/vendors", requireAuth, requirePermission("purchase:create"), async (req, res) => {
    const parsed = vendorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid vendor payload" });
      return;
    }
    const vendor: Vendor = {
      id: newId("vnd"),
      ...parsed.data,
      gstin: parsed.data.gstin.trim().toUpperCase(),
      createdAt: nowIso(),
    };
    await store.insert("vendors", vendor);
    res.status(201).json({ vendor });
  });

  router.patch("/vendors/:id", requireAuth, requirePermission("purchase:create"), async (req, res) => {
    const parsed = vendorSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid vendor update" });
      return;
    }
    const updated = await store.updateById<Vendor>(
      "vendors",
      String(req.params.id),
      (cur) => ({ ...cur, ...parsed.data }),
    );
    if (!updated) {
      res.status(404).json({ error: "Vendor not found" });
      return;
    }
    res.json({ vendor: updated });
  });

  router.delete("/vendors/:id", requireAuth, requirePermission("purchase:create"), async (req, res) => {
    const ok = await store.deleteById("vendors", String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "Vendor not found" });
      return;
    }
    res.json({ ok: true });
  });

  router.get("/dashboard", requireAuth, async (req, res) => {
    const siteIdFilter =
      typeof req.query.siteId === "string" && req.query.siteId !== "ALL"
        ? req.query.siteId
        : undefined;
    const today = todayIso();

    const sites = await store.findAll<Site>("sites", (s) =>
      assertSiteAccess(req.auth!, s.id) &&
      (!siteIdFilter || s.id === siteIdFilter),
    );
    const allowedSiteIds = new Set(sites.map((s) => s.id));

    const purchases = await store.findAll<PurchaseEntry>("purchases", (p) =>
      allowedSiteIds.has(p.siteId),
    );
    const boqItems = await store.findAll<BoqItem>("boq_items", (b) =>
      allowedSiteIds.has(b.siteId),
    );
    const bills = await store.findAll<ContractorBill>("contractor_bills", (b) =>
      allowedSiteIds.has(b.siteId),
    );
    const tenders = await store.findAll<Tender>("tenders");
    const bgEmds = await store.findAll<BgEmdRecord>("bg_emd");
    const staffAttendance = await store.findAll<StaffAttendance>(
      "staff_attendance",
      (a) => allowedSiteIds.has(a.siteId) && a.attendanceDate === today,
    );
    const labourToday = await store.findAll<LabourAttendanceRecord>(
      "labour_attendance",
      (l) => allowedSiteIds.has(l.siteId) && l.attendanceDate === today,
    );
    const dprs = await store.findAll<DprReport>("dpr_reports", (d) =>
      allowedSiteIds.has(d.siteId),
    );
    const notifications = await store.findAll<InternalNotification>(
      "notifications",
      (n) =>
        (n.targetRoles.includes(req.auth!.role) ||
          n.targetUserId === req.auth!.userId) &&
        (!n.siteId || allowedSiteIds.has(n.siteId)),
    );

    const postedPurchases = purchases.filter((p) => p.status === "POSTED");
    const totalPurchaseSpend = round2(
      postedPurchases.reduce((acc, p) => acc + p.grandTotal, 0),
    );
    const pendingPurchasesList = purchases.filter((p) => p.status === "SUBMITTED");

    const boqAlerts = boqItems
      .map((item) => ({ item, metrics: calculateBoqMetrics(item) }))
      .filter((x) => x.metrics.status !== "OK");

    const totalContractorPayable = round2(
      bills
        .filter((b) => b.status !== "PAID")
        .reduce((acc, b) => acc + b.netPayable, 0),
    );

    const incompleteTenders = tenders.filter(
      (t) => !evaluateTenderChecklist(t.checklist).isReady,
    ).length;

    const expiringBgEmd = bgEmds.filter((bg) => {
      const ev = evaluateBgEmdExpiry(bg, today);
      return ev.expiryAlertLevel !== "OK" && ev.expiryAlertLevel !== "RELEASED";
    }).length;

    const unreadNotifications = notifications.filter(
      (n) => !n.readByUserIds.includes(req.auth!.userId),
    ).length;

    const siteAnalytics = sites.map((site) => {
      const sitePurchaseSpend = round2(
        postedPurchases
          .filter((p) => p.siteId === site.id)
          .reduce((a, b) => a + b.grandTotal, 0),
      );
      const siteContractorBilling = round2(
        bills
          .filter((b) => b.siteId === site.id)
          .reduce((a, b) => a + b.grossAmount, 0),
      );
      const siteLabourToday = labourToday.filter(
        (l) => l.siteId === site.id && l.shift !== "ABSENT",
      ).length;
      const siteBoqAlerts = boqAlerts.filter((b) => b.item.siteId === site.id).length;

      return {
        siteId: site.id,
        siteCode: site.code,
        siteName: site.name,
        city: site.city,
        budgetAmount: site.budgetAmount,
        purchaseSpend: sitePurchaseSpend,
        contractorBilling: siteContractorBilling,
        labourToday: siteLabourToday,
        boqAlerts: siteBoqAlerts,
      };
    });

    const catMap = new Map<string, number>();
    for (const l of labourToday) {
      if (l.shift === "ABSENT") continue;
      catMap.set(l.category, (catMap.get(l.category) ?? 0) + 1);
    }
    const labourByCategory = Array.from(catMap.entries()).map(([category, count]) => ({
      category,
      count,
    }));

    const pendingDprsList = dprs.filter((d) => d.status === "SUBMITTED");
    const pendingBillsList = bills.filter((b) => b.status === "GENERATED");

    res.json({
      summary: {
        activeSitesCount: sites.filter((s) => s.status === "ACTIVE").length,
        totalPurchaseSpend,
        pendingPurchases: pendingPurchasesList.length,
        boqAlertsCount: boqAlerts.length,
        boqExcessCount: boqAlerts.filter((b) => b.metrics.status === "EXCEEDED").length,
        totalContractorPayable,
        incompleteTenders,
        expiringBgEmd,
        staffCheckedInToday: staffAttendance.length,
        labourCountToday: labourToday.filter((l) => l.shift !== "ABSENT").length,
        dprsSubmittedToday: dprs.filter((d) => d.reportDate === today).length,
        pendingDprApprovals: pendingDprsList.length,
        unreadNotifications,
      },
      sites,
      siteAnalytics,
      labourByCategory,
      pendingApprovals: {
        purchases: pendingPurchasesList.slice(0, 5),
        dprs: pendingDprsList.slice(0, 5),
        bills: pendingBillsList.slice(0, 5),
      },
      boqAlerts: boqAlerts.map((b) => ({
        id: b.item.id,
        siteId: b.item.siteId,
        materialName: b.item.materialName,
        unit: b.item.unit,
        approvedQty: b.item.approvedQty,
        consumedQty: b.item.consumedQty,
        ...b.metrics,
      })),
      recentDprs: dprs.slice(0, 5),
      recentNotifications: notifications.slice(0, 8),
    });
  });

  return router;
}
