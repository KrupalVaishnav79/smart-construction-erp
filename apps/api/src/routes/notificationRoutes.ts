import { Router } from "express";
import type { AuditLog, InternalNotification } from "@erp/shared";
import type { AppConfig } from "../config.js";
import type { ErpStore } from "../db/store.js";
import {
  assertSiteAccess,
  createAuthMiddleware,
  requirePermission,
} from "../middleware/auth.js";
import {
  getPhase3AiReadiness,
  runAutomationChecks,
} from "../services/automationService.js";

export function createNotificationRouter(
  store: ErpStore,
  config: AppConfig,
): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(store, config.jwtSecret);

  router.get("/notifications", requireAuth, async (req, res) => {
    const notifications = await store.findAll<InternalNotification>(
      "notifications",
      (n) =>
        (n.targetRoles.includes(req.auth!.role) ||
          n.targetUserId === req.auth!.userId) &&
        (!n.siteId || assertSiteAccess(req.auth!, n.siteId)),
    );
    const enriched = notifications.map((n) => ({
      ...n,
      isRead: n.readByUserIds.includes(req.auth!.userId),
    }));
    res.json({
      notifications: enriched,
      unreadCount: enriched.filter((n) => !n.isRead).length,
    });
  });

  router.post("/notifications/:id/read", requireAuth, async (req, res) => {
    const updated = await store.updateById<InternalNotification>(
      "notifications",
      String(req.params.id),
      (cur) => ({
        ...cur,
        readByUserIds: cur.readByUserIds.includes(req.auth!.userId)
          ? cur.readByUserIds
          : [...cur.readByUserIds, req.auth!.userId],
      }),
    );
    if (!updated) {
      res.status(404).json({ error: "Notification not found" });
      return;
    }
    res.json({ ok: true });
  });

  router.post("/notifications/read-all", requireAuth, async (req, res) => {
    const all = await store.findAll<InternalNotification>("notifications");
    await store.runInTransaction(async (tx) => {
      for (const n of all) {
        if (
          (n.targetRoles.includes(req.auth!.role) ||
            n.targetUserId === req.auth!.userId) &&
          !n.readByUserIds.includes(req.auth!.userId)
        ) {
          await tx.updateById<InternalNotification>(
            "notifications",
            n.id,
            (cur) => ({
              ...cur,
              readByUserIds: [...cur.readByUserIds, req.auth!.userId],
            }),
          );
        }
      }
    });
    res.json({ ok: true });
  });

  router.post(
    "/automation/run-checks",
    requireAuth,
    requirePermission("automation:run"),
    async (req, res) => {
      const summary = await runAutomationChecks(store, {
        userId: req.auth!.userId,
        userName: req.auth!.name,
      });
      res.json({ summary });
    },
  );

  router.get("/audit-logs", requireAuth, requirePermission("reports:read"), async (req, res) => {
    const mod = typeof req.query.module === "string" && req.query.module !== "ALL"
      ? req.query.module
      : undefined;
    const search = typeof req.query.search === "string"
      ? req.query.search.trim().toLowerCase()
      : "";
    const logs = await store.findAll<AuditLog>("audit_logs", (l) => {
      if (mod && l.module !== mod) return false;
      if (
        search &&
        !`${l.userName} ${l.action} ${l.module} ${l.detail}`.toLowerCase().includes(search)
      ) {
        return false;
      }
      return true;
    });
    res.json({ logs: logs.slice(0, 150) });
  });

  router.get("/system/status", requireAuth, async (_req, res) => {
    res.json({
      databaseMode: store.mode,
      externalApisUsed: {
        gstApi: false,
        eWayBillApi: false,
        bankApi: false,
        smsOrWhatsappApi: false,
      },
      phase3Ai: getPhase3AiReadiness(config.aiEnabled),
    });
  });

  return router;
}
