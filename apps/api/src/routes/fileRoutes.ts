import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import type { ErpStore, StoredFileRecord } from "../db/store.js";
import { createAuthMiddleware } from "../middleware/auth.js";
import { newId, nowIso } from "../utils/id.js";

const uploadSchema = z.object({
  fileName: z.string().min(1).max(180),
  mimeType: z.string().min(1).max(100).default("application/octet-stream"),
  base64Data: z.string().min(1),
});

export function createFileRouter(store: ErpStore, config: AppConfig): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(store, config.jwtSecret);

  fs.mkdirSync(config.uploadDir, { recursive: true });

  router.post("/upload", requireAuth, async (req, res) => {
    const parsed = uploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid file upload payload" });
      return;
    }

    const cleanBase64 = parsed.data.base64Data.includes(",")
      ? parsed.data.base64Data.split(",")[1] ?? ""
      : parsed.data.base64Data;
    const buffer = Buffer.from(cleanBase64, "base64");
    if (buffer.length > 10 * 1024 * 1024) {
      res.status(413).json({ error: "File exceeds 10 MB limit" });
      return;
    }

    const fileId = newId("file");
    const safeName = parsed.data.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    const diskName = `${fileId}_${safeName}`;
    const storagePath = path.join(config.uploadDir, diskName);
    fs.writeFileSync(storagePath, buffer);

    const record: StoredFileRecord = {
      id: fileId,
      fileName: safeName,
      mimeType: parsed.data.mimeType,
      sizeBytes: buffer.length,
      url: `/api/files/${fileId}`,
      uploadedBy: req.auth!.userId,
      uploadedAt: nowIso(),
      storagePath,
    };
    await store.insert("files", record);

    const { storagePath: _hidden, ...meta } = record;
    res.status(201).json({ file: meta });
  });

  router.get("/:id", requireAuth, async (req, res) => {
    const record = await store.findById<StoredFileRecord>("files", String(req.params.id));
    if (!record) {
      res.status(404).json({ error: "File not found" });
      return;
    }
    if (!fs.existsSync(record.storagePath)) {
      res.status(404).json({ error: "File data missing on disk" });
      return;
    }
    res.setHeader("Content-Type", record.mimeType);
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${record.fileName}"`,
    );
    fs.createReadStream(record.storagePath).pipe(res);
  });

  return router;
}
