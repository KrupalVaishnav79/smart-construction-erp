import { Router } from "express";
import { z } from "zod";
import type { CompanySettings } from "@erp/shared";
import type { AppConfig } from "../config.js";
import type { ErpStore } from "../db/store.js";
import { createAuthMiddleware, requirePermission } from "../middleware/auth.js";
import { writeAuditLog } from "../services/notificationService.js";
import {
  buildDefaultCompanySettings,
  COMPANY_SETTINGS_ID,
  ensureCompanySettingsSeeded,
} from "../services/seedService.js";
import { nowIso } from "../utils/id.js";

const updateSettingsSchema = z.object({
  companyName: z.string().min(2).max(160),
  shortName: z.string().min(2).max(80),
  tagline: z.string().max(180).default(""),
  certificationBadge: z.string().max(200).default(""),
  logoDataUrl: z
    .string()
    .max(2_000_000)
    .refine(
      (v) =>
        v === "" ||
        v.startsWith("data:image/") ||
        v.startsWith("https://") ||
        v.startsWith("http://") ||
        v.startsWith("/"),
      "Logo must be a valid image upload or http/https URL",
    )
    .default(""),
  gstin: z.string().max(30).default(""),
  pan: z.string().max(20).default(""),
  cin: z.string().max(40).default(""),
  pfNumber: z.string().max(50).default(""),
  registeredAddress: z.string().max(300).default(""),
  city: z.string().max(80).default(""),
  state: z.string().max(80).default(""),
  pincode: z.string().max(15).default(""),
  phone: z.string().max(40).default(""),
  email: z.string().max(120).default(""),
  website: z.string().max(140).default(""),
  bankName: z.string().max(120).default(""),
  accountNumber: z.string().max(50).default(""),
  ifscCode: z.string().max(25).default(""),
  branchName: z.string().max(120).default(""),
  defaultGstMode: z.enum(["CGST_SGST", "IGST"]).default("CGST_SGST"),
  defaultRetentionPct: z.coerce.number().min(0).max(50).default(5),
  defaultTdsPct: z.coerce.number().min(0).max(30).default(2),
  defaultAlertThresholdPct: z.coerce.number().min(50).max(100).default(90),
  documentFooterNote: z.string().max(250).default(""),
  authorizedSignatoryLabel: z.string().max(140).default(""),
});

export function createSettingsRouter(store: ErpStore, config: AppConfig): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(store, config.jwtSecret);

  // Public non-sensitive branding endpoint for Login Page & App Boot Header
  router.get("/public", async (_req, res) => {
    const s = await ensureCompanySettingsSeeded(store);
    res.json({
      branding: {
        companyName: s.companyName,
        shortName: s.shortName,
        tagline: s.tagline,
        certificationBadge: s.certificationBadge,
        logoDataUrl: s.logoDataUrl,
        city: s.city,
        state: s.state,
      },
    });
  });

  // Full Company Settings (Authenticated ERP users / Print Letterheads)
  router.get("/", requireAuth, async (_req, res) => {
    const settings = await ensureCompanySettingsSeeded(store);
    res.json({ settings });
  });

  // Update Company Settings & Logo Branding (Admin / Governance role)
  router.put("/", requireAuth, requirePermission("sites:write"), async (req, res) => {
    const parsed = updateSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? "Invalid company settings payload",
      });
      return;
    }

    const updated = await store.runInTransaction(async (tx) => {
      const existing =
        (await tx.findById<CompanySettings>("company_settings", COMPANY_SETTINGS_ID)) ??
        buildDefaultCompanySettings();

      const next: CompanySettings = {
        ...existing,
        ...parsed.data,
        id: COMPANY_SETTINGS_ID,
        gstin: parsed.data.gstin.trim().toUpperCase(),
        pan: parsed.data.pan.trim().toUpperCase(),
        cin: parsed.data.cin.trim().toUpperCase(),
        ifscCode: parsed.data.ifscCode.trim().toUpperCase(),
        updatedAt: nowIso(),
        updatedBy: req.auth!.name,
      };
      await tx.upsertById("company_settings", next);
      await writeAuditLog(tx, {
        userId: req.auth!.userId,
        userName: req.auth!.name,
        action: "UPDATE_COMPANY_SETTINGS",
        module: "COMPANY_SETTINGS",
        referenceId: COMPANY_SETTINGS_ID,
        detail: `Updated company profile '${next.companyName}' (GSTIN: ${next.gstin || "N/A"})`,
      });
      return next;
    });

    res.json({ settings: updated });
  });

  return router;
}
