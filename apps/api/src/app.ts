import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import type { AppConfig } from "./config.js";
import type { ErpStore } from "./db/store.js";
import { createAuthRouter } from "./routes/authRoutes.js";
import { createRoleRouter } from "./routes/roleRoutes.js";
import { createSettingsRouter } from "./routes/settingsRoutes.js";
import { createMasterTablesRouter } from "./routes/masterTablesRoutes.js";
import { createFileRouter } from "./routes/fileRoutes.js";
import { createMasterRouter } from "./routes/masterRoutes.js";
import { createPurchaseRouter } from "./routes/purchaseRoutes.js";
import { createBoqRouter } from "./routes/boqRoutes.js";
import { createBillingRouter } from "./routes/billingRoutes.js";
import { createTenderRouter } from "./routes/tenderRoutes.js";
import { createAttendanceRouter } from "./routes/attendanceRoutes.js";
import { createDprRouter } from "./routes/dprRoutes.js";
import { createNotificationRouter } from "./routes/notificationRoutes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp(store: ErpStore, config: AppConfig) {
  const app = express();
  app.set("trust proxy", 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
    }),
  );
  app.use(
    cors({
      origin: true,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "15mb" }));
  app.use(cookieParser());

  app.use(
    "/api/auth/login",
    rateLimit({
      windowMs: 60 * 1000,
      max: 60,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  app.get("/api/healthz", async (_req, res) => {
    try {
      const ok = await store.ready();
      res.json({
        ok,
        databaseMode: store.mode,
        aiEnabled: config.aiEnabled,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(503).json({
        ok: false,
        error: err instanceof Error ? err.message : "Database unavailable",
      });
    }
  });

  app.use("/api/auth", createAuthRouter(store, config));
  app.use("/api/roles", createRoleRouter(store, config));
  app.use("/api/settings", createSettingsRouter(store, config));
  app.use("/api/masters", createMasterTablesRouter(store, config));
  app.use("/api/files", createFileRouter(store, config));
  app.use("/api", createMasterRouter(store, config));
  app.use("/api", createPurchaseRouter(store, config));
  app.use("/api/boq", createBoqRouter(store, config));
  app.use("/api", createBillingRouter(store, config));
  app.use("/api", createTenderRouter(store, config));
  app.use("/api/attendance", createAttendanceRouter(store, config));
  app.use("/api", createDprRouter(store, config));
  app.use("/api", createNotificationRouter(store, config));

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API route not found" });
  });

  // Serve built Web Admin SPA if present (production & single-command local mode)
  const webDistDir = path.resolve(__dirname, "../../web/dist");
  if (fs.existsSync(webDistDir)) {
    app.use(express.static(webDistDir));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile(path.join(webDistDir, "index.html"));
    });
  }

  return app;
}
