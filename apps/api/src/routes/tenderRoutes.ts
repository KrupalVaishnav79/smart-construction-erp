import { Router } from "express";
import { z } from "zod";
import {
  evaluateBgEmdExpiry,
  evaluateTenderChecklist,
  type BgEmdRecord,
  type Tender,
  type TenderChecklistItem,
} from "@erp/shared";
import type { AppConfig } from "../config.js";
import type { ErpStore } from "../db/store.js";
import { createAuthMiddleware, requirePermission } from "../middleware/auth.js";
import { newId, nowIso, todayIso } from "../utils/id.js";
import { pushNotification } from "../services/notificationService.js";

const DEFAULT_CHECKLIST_DOCS = [
  "Company Registration & PAN Card",
  "GST Registration Certificate",
  "Last 3 Years Audited Balance Sheet",
  "Work Experience & Completion Certificates",
  "Bank Solvency Certificate",
  "EMD / Bid Security Receipt",
];

const createTenderSchema = z.object({
  tenderNo: z.string().min(2).max(60),
  title: z.string().min(3).max(160),
  authority: z.string().min(2).max(120),
  location: z.string().min(2).max(120),
  estimatedValue: z.number().positive(),
  submissionDeadline: z.string().min(8),
  checklistDocs: z.array(z.string().min(2)).optional(),
});

const verifyChecklistSchema = z.object({
  uploadedFileId: z.string().optional(),
  uploadedFileName: z.string().optional(),
  verified: z.boolean().optional(),
  remarks: z.string().max(300).optional(),
});

const createBgEmdSchema = z.object({
  tenderId: z.string().min(1),
  instrumentType: z.enum(["BG", "EMD"]),
  instrumentNumber: z.string().min(2).max(60),
  bankName: z.string().min(2).max(120),
  amount: z.number().positive(),
  issueDate: z.string().min(8),
  expiryDate: z.string().min(8),
  claimExpiryDate: z.string().optional(),
});

export function createTenderRouter(store: ErpStore, config: AppConfig): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(store, config.jwtSecret);

  router.get("/tenders", requireAuth, requirePermission("tender:read"), async (_req, res) => {
    const tenders = await store.findAll<Tender>("tenders");
    const enriched = tenders.map((t) => ({
      ...t,
      checklistSummary: evaluateTenderChecklist(t.checklist),
    }));
    res.json({ tenders: enriched });
  });

  router.post("/tenders", requireAuth, requirePermission("tender:write"), async (req, res) => {
    const parsed = createTenderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid tender payload" });
      return;
    }

    const docs =
      parsed.data.checklistDocs && parsed.data.checklistDocs.length > 0
        ? parsed.data.checklistDocs
        : DEFAULT_CHECKLIST_DOCS;

    const checklist: TenderChecklistItem[] = docs.map((name, idx) => ({
      id: `chk_${idx + 1}_${newId("c").slice(-4)}`,
      documentName: name,
      required: true,
      verified: false,
    }));

    const timestamp = nowIso();
    const tender: Tender = {
      id: newId("ten"),
      tenderNo: parsed.data.tenderNo.trim(),
      title: parsed.data.title.trim(),
      authority: parsed.data.authority.trim(),
      location: parsed.data.location.trim(),
      estimatedValue: parsed.data.estimatedValue,
      submissionDeadline: parsed.data.submissionDeadline,
      status: "PREPARATION",
      checklist,
      createdBy: req.auth!.userId,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    await store.insert("tenders", tender);
    res.status(201).json({
      tender: {
        ...tender,
        checklistSummary: evaluateTenderChecklist(tender.checklist),
      },
    });
  });

  router.post(
    "/tenders/:id/checklist",
    requireAuth,
    requirePermission("tender:write"),
    async (req, res) => {
      const docName =
        typeof req.body?.documentName === "string" ? req.body.documentName.trim() : "";
      if (docName.length < 2) {
        res.status(400).json({ error: "Document name must be at least 2 characters" });
        return;
      }
      const updated = await store.updateById<Tender>("tenders", String(req.params.id), (cur) => ({
        ...cur,
        checklist: [
          ...cur.checklist,
          {
            id: `chk_${newId("c").slice(-6)}`,
            documentName: docName,
            required: req.body?.required !== false,
            verified: false,
          },
        ],
        updatedAt: nowIso(),
      }));
      if (!updated) {
        res.status(404).json({ error: "Tender not found" });
        return;
      }
      res.status(201).json({
        tender: {
          ...updated,
          checklistSummary: evaluateTenderChecklist(updated.checklist),
        },
      });
    },
  );

  router.post(
    "/tenders/:id/checklist/:itemId",
    requireAuth,
    requirePermission("tender:verify"),
    async (req, res) => {
      const parsed = verifyChecklistSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Invalid checklist update" });
        return;
      }

      const updated = await store.updateById<Tender>("tenders", String(req.params.id), (cur) => {
        const nextChecklist = cur.checklist.map((item) => {
          if (item.id !== String(req.params.itemId)) return item;
          const nextFileId = parsed.data.uploadedFileId ?? item.uploadedFileId;
          const nextVerified =
            parsed.data.verified !== undefined
              ? parsed.data.verified && Boolean(nextFileId)
              : item.verified;
          return {
            ...item,
            uploadedFileId: nextFileId,
            uploadedFileName: parsed.data.uploadedFileName ?? item.uploadedFileName,
            verified: nextVerified,
            verifiedBy: nextVerified ? req.auth!.userId : undefined,
            verifiedAt: nextVerified ? nowIso() : undefined,
            remarks: parsed.data.remarks ?? item.remarks,
          };
        });
        return {
          ...cur,
          checklist: nextChecklist,
          updatedAt: nowIso(),
        };
      });

      if (!updated) {
        res.status(404).json({ error: "Tender not found" });
        return;
      }

      res.json({
        tender: {
          ...updated,
          checklistSummary: evaluateTenderChecklist(updated.checklist),
        },
      });
    },
  );

  router.patch("/tenders/:id/status", requireAuth, requirePermission("tender:write"), async (req, res) => {
    const status = req.body?.status;
    if (!["PREPARATION", "SUBMITTED", "WON", "LOST"].includes(status)) {
      res.status(400).json({ error: "Invalid tender status" });
      return;
    }
    const updated = await store.updateById<Tender>("tenders", String(req.params.id), (cur) => ({
      ...cur,
      status,
      updatedAt: nowIso(),
    }));
    if (!updated) {
      res.status(404).json({ error: "Tender not found" });
      return;
    }
    res.json({
      tender: {
        ...updated,
        checklistSummary: evaluateTenderChecklist(updated.checklist),
      },
    });
  });

  router.get("/bg-emd", requireAuth, requirePermission("tender:read"), async (_req, res) => {
    const records = await store.findAll<BgEmdRecord>("bg_emd");
    const today = todayIso();
    const enriched = records.map((r) => ({
      ...r,
      expiryInfo: evaluateBgEmdExpiry(r, today),
    }));
    res.json({ records: enriched });
  });

  router.post("/bg-emd", requireAuth, requirePermission("tender:write"), async (req, res) => {
    const parsed = createBgEmdSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid BG/EMD payload" });
      return;
    }

    const tender = await store.findById<Tender>("tenders", parsed.data.tenderId);
    if (!tender) {
      res.status(404).json({ error: "Tender not found" });
      return;
    }

    const record: BgEmdRecord = {
      id: newId("bg"),
      tenderId: tender.id,
      tenderNo: tender.tenderNo,
      instrumentType: parsed.data.instrumentType,
      instrumentNumber: parsed.data.instrumentNumber,
      bankName: parsed.data.bankName,
      amount: parsed.data.amount,
      issueDate: parsed.data.issueDate,
      expiryDate: parsed.data.expiryDate,
      claimExpiryDate: parsed.data.claimExpiryDate,
      status: "ACTIVE",
      createdAt: nowIso(),
    };

    const expiryInfo = evaluateBgEmdExpiry(record, todayIso());
    await store.runInTransaction(async (tx) => {
      await tx.insert("bg_emd", record);
      if (expiryInfo.expiryAlertLevel !== "OK") {
        await pushNotification(tx, {
          targetRoles: ["ADMIN", "TENDER_EXECUTIVE", "ACCOUNTS"],
          module: "TENDER",
          severity:
            expiryInfo.expiryAlertLevel === "CRITICAL_7D" ||
            expiryInfo.expiryAlertLevel === "EXPIRED"
              ? "CRITICAL"
              : "WARNING",
          title: `${record.instrumentType} Upcoming Expiry (${record.instrumentNumber})`,
          message: `${record.instrumentType} of ₹${record.amount.toLocaleString("en-IN")} expires on ${record.expiryDate} (${expiryInfo.daysRemaining} days remaining).`,
          referenceId: `${record.id}:${expiryInfo.expiryAlertLevel}`,
        });
      }
    });

    res.status(201).json({ record: { ...record, expiryInfo } });
  });

  router.patch("/tenders/:id", requireAuth, requirePermission("tender:write"), async (req, res) => {
    const parsed = createTenderSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid tender update" });
      return;
    }
    const updated = await store.updateById<Tender>("tenders", String(req.params.id), (cur) => ({
      ...cur,
      ...parsed.data,
      updatedAt: nowIso(),
    }));
    if (!updated) {
      res.status(404).json({ error: "Tender not found" });
      return;
    }
    res.json({
      tender: {
        ...updated,
        checklistSummary: evaluateTenderChecklist(updated.checklist),
      },
    });
  });

  router.delete("/tenders/:id", requireAuth, requirePermission("tender:write"), async (req, res) => {
    const ok = await store.deleteById("tenders", String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "Tender not found" });
      return;
    }
    res.json({ ok: true });
  });

  router.post("/bg-emd/:id/release", requireAuth, requirePermission("tender:write"), async (req, res) => {
    const updated = await store.updateById<BgEmdRecord>(
      "bg_emd",
      String(req.params.id),
      (cur) => ({ ...cur, status: "RELEASED" }),
    );
    if (!updated) {
      res.status(404).json({ error: "BG/EMD record not found" });
      return;
    }
    res.json({ record: { ...updated, expiryInfo: evaluateBgEmdExpiry(updated) } });
  });

  router.patch("/bg-emd/:id", requireAuth, requirePermission("tender:write"), async (req, res) => {
    const parsed = createBgEmdSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid BG/EMD update" });
      return;
    }
    const updated = await store.updateById<BgEmdRecord>(
      "bg_emd",
      String(req.params.id),
      (cur) => ({ ...cur, ...parsed.data }),
    );
    if (!updated) {
      res.status(404).json({ error: "BG/EMD record not found" });
      return;
    }
    res.json({ record: { ...updated, expiryInfo: evaluateBgEmdExpiry(updated) } });
  });

  router.delete("/bg-emd/:id", requireAuth, requirePermission("tender:write"), async (req, res) => {
    const ok = await store.deleteById("bg_emd", String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "BG/EMD record not found" });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
