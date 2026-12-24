import { Router } from "express";
import { z } from "zod";
import {
  calculatePurchaseTotals,
  hasPermission,
  round2,
  type AccountsLedgerEntry,
  type GstRegisterRecord,
  type InventoryMovement,
  type InventoryStock,
  type PurchaseEntry,
  type PurchaseRegisterRecord,
  type Vendor,
} from "@erp/shared";
import type { AppConfig } from "../config.js";
import type { ErpStore } from "../db/store.js";
import {
  assertSiteAccess,
  createAuthMiddleware,
  requirePermission,
} from "../middleware/auth.js";
import { newId, nowIso } from "../utils/id.js";
import { postPurchaseWithinTx } from "../services/purchaseService.js";

const purchaseInputSchema = z.object({
  siteId: z.string().min(1),
  vendorId: z.string().min(1),
  invoiceNumber: z.string().min(1).max(60),
  invoiceDate: z.string().min(8),
  gstMode: z.enum(["CGST_SGST", "IGST"]).default("CGST_SGST"),
  invoiceFileId: z.string().optional(),
  invoiceFileName: z.string().optional(),
  notes: z.string().max(500).optional(),
  autoPost: z.boolean().default(false),
  items: z
    .array(
      z.object({
        boqItemId: z.string().optional(),
        materialCode: z.string().min(1),
        materialName: z.string().min(1),
        unit: z.string().min(1),
        qty: z.number().positive(),
        rate: z.number().nonnegative(),
        gstRatePct: z.number().min(0).max(28).default(18),
      }),
    )
    .min(1),
});

export function createPurchaseRouter(store: ErpStore, config: AppConfig): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(store, config.jwtSecret);

  router.get("/purchases", requireAuth, requirePermission("purchase:read"), async (req, res) => {
    const siteId = typeof req.query.siteId === "string" ? req.query.siteId : undefined;
    const purchases = await store.findAll<PurchaseEntry>(
      "purchases",
      (p) => assertSiteAccess(req.auth!, p.siteId) && (!siteId || siteId === "ALL" || p.siteId === siteId),
    );
    res.json({ purchases });
  });

  router.post("/purchases", requireAuth, requirePermission("purchase:create"), async (req, res) => {
    const parsed = purchaseInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid purchase payload" });
      return;
    }

    if (!assertSiteAccess(req.auth!, parsed.data.siteId)) {
      res.status(403).json({ error: "No access to this site" });
      return;
    }

    const vendor = await store.findById<Vendor>("vendors", parsed.data.vendorId);
    if (!vendor) {
      res.status(404).json({ error: "Vendor not found" });
      return;
    }

    const canAutoPost =
      parsed.data.autoPost && hasPermission(req.auth!.role, "purchase:approve");

    const totals = calculatePurchaseTotals(parsed.data.items, parsed.data.gstMode);

    const created = await store.runInTransaction(async (tx) => {
      const entry: PurchaseEntry = {
        id: newId("pur"),
        siteId: parsed.data.siteId,
        vendorId: vendor.id,
        vendorName: vendor.name,
        vendorGstin: vendor.gstin,
        invoiceNumber: parsed.data.invoiceNumber.trim(),
        invoiceDate: parsed.data.invoiceDate,
        gstMode: parsed.data.gstMode,
        invoiceFileId: parsed.data.invoiceFileId,
        invoiceFileName: parsed.data.invoiceFileName,
        notes: parsed.data.notes,
        items: totals.items,
        subtotal: totals.subtotal,
        cgstTotal: totals.cgstTotal,
        sgstTotal: totals.sgstTotal,
        igstTotal: totals.igstTotal,
        totalGst: totals.totalGst,
        grandTotal: totals.grandTotal,
        status: "SUBMITTED",
        syncedRegisters: false,
        createdBy: req.auth!.userId,
        createdAt: nowIso(),
      };
      await tx.insert("purchases", entry);

      if (canAutoPost) {
        return postPurchaseWithinTx(tx, entry.id, {
          userId: req.auth!.userId,
          userName: req.auth!.name,
        });
      }
      return entry;
    });

    res.status(201).json({ purchase: created });
  });

  router.post(
    "/purchases/:id/post",
    requireAuth,
    requirePermission("purchase:approve"),
    async (req, res) => {
      try {
        const posted = await store.runInTransaction((tx) =>
          postPurchaseWithinTx(tx, String(req.params.id), {
            userId: req.auth!.userId,
            userName: req.auth!.name,
          }),
        );
        res.json({ purchase: posted });
      } catch (err: unknown) {
        const status =
          typeof (err as { status?: number })?.status === "number"
            ? (err as { status: number }).status
            : 500;
        res.status(status).json({
          error: err instanceof Error ? err.message : "Failed to post purchase",
        });
      }
    },
  );

  router.post(
    "/purchases/:id/reject",
    requireAuth,
    requirePermission("purchase:approve"),
    async (req, res) => {
      const updated = await store.updateById<PurchaseEntry>(
        "purchases",
        String(req.params.id),
        (cur) => {
          if (cur.status === "POSTED") {
            throw Object.assign(new Error("Cannot reject an already posted purchase"), {
              status: 409,
            });
          }
          return {
            ...cur,
            status: "REJECTED",
            approvedBy: req.auth!.userId,
          };
        },
      );
      if (!updated) {
        res.status(404).json({ error: "Purchase not found" });
        return;
      }
      res.json({ purchase: updated });
    },
  );

  router.patch("/purchases/:id", requireAuth, requirePermission("purchase:create"), async (req, res) => {
    const parsed = purchaseInputSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid purchase update" });
      return;
    }
    const existing = await store.findById<PurchaseEntry>("purchases", String(req.params.id));
    if (!existing) {
      res.status(404).json({ error: "Purchase not found" });
      return;
    }
    if (existing.status === "POSTED" || existing.syncedRegisters) {
      res.status(409).json({ error: "Posted purchase synced to accounts ledger cannot be edited" });
      return;
    }

    let vendorName = existing.vendorName;
    let vendorGstin = existing.vendorGstin;
    const nextVendorId = parsed.data.vendorId ?? existing.vendorId;
    if (parsed.data.vendorId) {
      const v = await store.findById<Vendor>("vendors", parsed.data.vendorId);
      if (!v) {
        res.status(404).json({ error: "Vendor not found" });
        return;
      }
      vendorName = v.name;
      vendorGstin = v.gstin;
    }

    const nextGstMode = parsed.data.gstMode ?? existing.gstMode;
    const nextRawItems = parsed.data.items ?? existing.items;
    const totals = calculatePurchaseTotals(nextRawItems, nextGstMode);

    const updated = await store.updateById<PurchaseEntry>(
      "purchases",
      existing.id,
      (cur) => ({
        ...cur,
        siteId: parsed.data.siteId ?? cur.siteId,
        vendorId: nextVendorId,
        vendorName,
        vendorGstin,
        invoiceNumber: parsed.data.invoiceNumber?.trim() ?? cur.invoiceNumber,
        invoiceDate: parsed.data.invoiceDate ?? cur.invoiceDate,
        gstMode: nextGstMode,
        invoiceFileId: parsed.data.invoiceFileId ?? cur.invoiceFileId,
        invoiceFileName: parsed.data.invoiceFileName ?? cur.invoiceFileName,
        notes: parsed.data.notes ?? cur.notes,
        items: totals.items,
        subtotal: totals.subtotal,
        cgstTotal: totals.cgstTotal,
        sgstTotal: totals.sgstTotal,
        igstTotal: totals.igstTotal,
        totalGst: totals.totalGst,
        grandTotal: totals.grandTotal,
      }),
    );
    res.json({ purchase: updated });
  });

  router.delete("/purchases/:id", requireAuth, requirePermission("purchase:create"), async (req, res) => {
    const existing = await store.findById<PurchaseEntry>("purchases", String(req.params.id));
    if (!existing) {
      res.status(404).json({ error: "Purchase not found" });
      return;
    }
    if (existing.status === "POSTED" || existing.syncedRegisters) {
      res.status(409).json({ error: "Posted purchase synced to accounts ledger cannot be deleted" });
      return;
    }
    await store.deleteById("purchases", existing.id);
    res.json({ ok: true });
  });

  router.get("/registers/purchase", requireAuth, requirePermission("purchase:read"), async (req, res) => {
    const siteId = typeof req.query.siteId === "string" ? req.query.siteId : undefined;
    const records = await store.findAll<PurchaseRegisterRecord>(
      "purchase_register",
      (r) => assertSiteAccess(req.auth!, r.siteId) && (!siteId || siteId === "ALL" || r.siteId === siteId),
    );
    if (req.query.format === "csv") {
      const header = "Invoice No,Date,Vendor,Taxable,GST,Grand Total,Posted At\n";
      const rows = records
        .map(
          (r) =>
            `"${r.invoiceNumber}","${r.invoiceDate}","${r.vendorName}",${r.taxableAmount},${r.totalGst},${r.grandTotal},"${r.postedAt}"`,
        )
        .join("\n");
      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", 'attachment; filename="purchase-register.csv"');
      res.send(header + rows);
      return;
    }
    res.json({ records });
  });

  router.get("/registers/gst", requireAuth, requirePermission("gst:read"), async (req, res) => {
    const siteId = typeof req.query.siteId === "string" ? req.query.siteId : undefined;
    const records = await store.findAll<GstRegisterRecord>(
      "gst_register",
      (r) => !siteId || siteId === "ALL" || r.siteId === siteId,
    );
    const format = req.query.format;
    if (format === "csv") {
      const header =
        "Invoice No,Invoice Date,Vendor Name,GSTIN,Mode,Taxable,CGST,SGST,IGST,Total ITC\n";
      const rows = records
        .map(
          (r) =>
            `"${r.invoiceNumber}","${r.invoiceDate}","${r.vendorName}","${r.vendorGstin}","${r.gstMode}",${r.taxableAmount},${r.cgstAmount},${r.sgstAmount},${r.igstAmount},${r.totalItcGst}`,
        )
        .join("\n");
      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", 'attachment; filename="internal-gst-register.csv"');
      res.send(header + rows);
      return;
    }

    const summary = {
      taxableTotal: round2(records.reduce((a, b) => a + b.taxableAmount, 0)),
      cgstTotal: round2(records.reduce((a, b) => a + b.cgstAmount, 0)),
      sgstTotal: round2(records.reduce((a, b) => a + b.sgstAmount, 0)),
      igstTotal: round2(records.reduce((a, b) => a + b.igstAmount, 0)),
      itcTotal: round2(records.reduce((a, b) => a + b.totalItcGst, 0)),
    };
    res.json({ records, summary });
  });

  router.get("/inventory", requireAuth, requirePermission("inventory:read"), async (req, res) => {
    const siteId = typeof req.query.siteId === "string" ? req.query.siteId : undefined;
    const stock = await store.findAll<InventoryStock>(
      "inventory_stock",
      (s) => assertSiteAccess(req.auth!, s.siteId) && (!siteId || siteId === "ALL" || s.siteId === siteId),
    );
    const movements = await store.findAll<InventoryMovement>(
      "inventory_movements",
      (m) => assertSiteAccess(req.auth!, m.siteId) && (!siteId || siteId === "ALL" || m.siteId === siteId),
    );
    res.json({ stock, movements });
  });

  router.get("/accounts/ledger", requireAuth, requirePermission("accounts:read"), async (req, res) => {
    const siteId = typeof req.query.siteId === "string" ? req.query.siteId : undefined;
    const entries = await store.findAll<AccountsLedgerEntry>(
      "accounts_ledger",
      (e) => !siteId || siteId === "ALL" || e.siteId === siteId,
    );
    if (req.query.format === "csv") {
      const header = "Voucher No,Account Head,Category,Debit,Credit,Narration,Posted At\n";
      const rows = entries
        .map(
          (l) =>
            `"${l.voucherNo}","${l.accountHead}","${l.accountCategory}",${l.debit},${l.credit},"${l.narration}","${l.postedAt}"`,
        )
        .join("\n");
      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", 'attachment; filename="accounts-ledger.csv"');
      res.send(header + rows);
      return;
    }
    const totalDebit = round2(entries.reduce((a, b) => a + b.debit, 0));
    const totalCredit = round2(entries.reduce((a, b) => a + b.credit, 0));
    res.json({
      entries,
      totals: {
        totalDebit,
        totalCredit,
        isBalanced: Math.abs(totalDebit - totalCredit) < 0.01,
      },
    });
  });

  router.get("/accounts/vendor-summary", requireAuth, requirePermission("accounts:read"), async (req, res) => {
    const siteId = typeof req.query.siteId === "string" ? req.query.siteId : undefined;
    const records = await store.findAll<PurchaseRegisterRecord>(
      "purchase_register",
      (r) => !siteId || siteId === "ALL" || r.siteId === siteId,
    );
    const byVendor = new Map<
      string,
      { vendorId: string; vendorName: string; invoiceCount: number; taxable: number; gst: number; totalPayable: number }
    >();
    for (const r of records) {
      const cur = byVendor.get(r.vendorId) ?? {
        vendorId: r.vendorId,
        vendorName: r.vendorName,
        invoiceCount: 0,
        taxable: 0,
        gst: 0,
        totalPayable: 0,
      };
      cur.invoiceCount += 1;
      cur.taxable = round2(cur.taxable + r.taxableAmount);
      cur.gst = round2(cur.gst + r.totalGst);
      cur.totalPayable = round2(cur.totalPayable + r.grandTotal);
      byVendor.set(r.vendorId, cur);
    }
    res.json({ vendors: Array.from(byVendor.values()) });
  });

  return router;
}
