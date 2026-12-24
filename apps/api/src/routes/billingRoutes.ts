import { Router } from "express";
import { z } from "zod";
import {
  calculateContractorBill,
  calculateMeasurementQty,
  round2,
  type AccountsLedgerEntry,
  type Contractor,
  type ContractorBill,
  type ContractorWorkOrder,
  type SiteMeasurement,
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

const contractorSchema = z.object({
  name: z.string().min(2).max(120),
  trade: z.string().min(2).max(80),
  phone: z.string().min(6).max(24),
  pan: z.string().min(5).max(20),
  gstin: z.string().optional(),
  defaultRetentionPct: z.number().min(0).max(20).default(5),
  defaultTdsPct: z.number().min(0).max(10).default(2),
  mobilizationAdvanceBalance: z.number().min(0).default(0),
});

const workOrderSchema = z.object({
  siteId: z.string().min(1),
  contractorId: z.string().min(1),
  boqItemId: z.string().optional(),
  itemCode: z.string().min(2).max(40),
  description: z.string().min(2).max(200),
  unit: z.string().min(1).max(24),
  approvedRate: z.number().positive(),
  retentionPct: z.number().min(0).max(20).default(5),
  tdsPct: z.number().min(0).max(10).default(2),
  advanceRecoveryPct: z.number().min(0).max(50).default(10),
});

const measurementSchema = z.object({
  siteId: z.string().min(1),
  contractorId: z.string().min(1),
  workOrderId: z.string().min(1),
  measurementDate: z.string().min(8).default(todayIso()),
  locationDesc: z.string().min(2).max(180),
  length: z.number().positive().optional(),
  breadth: z.number().positive().optional(),
  height: z.number().positive().optional(),
  directQty: z.number().positive().optional(),
  photoFileId: z.string().optional(),
  notes: z.string().max(400).optional(),
});

const generateBillSchema = z.object({
  siteId: z.string().min(1),
  contractorId: z.string().min(1),
  measurementIds: z.array(z.string()).min(1),
  periodStart: z.string().min(8),
  periodEnd: z.string().min(8),
  otherDeductions: z.number().min(0).default(0),
});

export function createBillingRouter(store: ErpStore, config: AppConfig): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(store, config.jwtSecret);

  router.get("/contractors", requireAuth, requirePermission("contractor:read"), async (_req, res) => {
    const contractors = await store.findAll<Contractor>("contractors");
    res.json({ contractors });
  });

  router.post("/contractors", requireAuth, requirePermission("contractor:write"), async (req, res) => {
    const parsed = contractorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid contractor" });
      return;
    }
    const contractor: Contractor = {
      id: newId("ctr"),
      ...parsed.data,
      createdAt: nowIso(),
    };
    await store.insert("contractors", contractor);
    res.status(201).json({ contractor });
  });

  router.patch("/contractors/:id", requireAuth, requirePermission("contractor:write"), async (req, res) => {
    const parsed = contractorSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid contractor update" });
      return;
    }
    const updated = await store.updateById<Contractor>(
      "contractors",
      String(req.params.id),
      (cur) => ({ ...cur, ...parsed.data }),
    );
    if (!updated) {
      res.status(404).json({ error: "Contractor not found" });
      return;
    }
    res.json({ contractor: updated });
  });

  router.delete("/contractors/:id", requireAuth, requirePermission("contractor:write"), async (req, res) => {
    const ok = await store.deleteById("contractors", String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "Contractor not found" });
      return;
    }
    res.json({ ok: true });
  });

  router.get("/work-orders", requireAuth, requirePermission("contractor:read"), async (req, res) => {
    const siteId = typeof req.query.siteId === "string" ? req.query.siteId : undefined;
    const contractorId =
      typeof req.query.contractorId === "string" ? req.query.contractorId : undefined;
    const workOrders = await store.findAll<ContractorWorkOrder>(
      "work_orders",
      (w) =>
        assertSiteAccess(req.auth!, w.siteId) &&
        (!siteId || siteId === "ALL" || w.siteId === siteId) &&
        (!contractorId || w.contractorId === contractorId),
    );
    res.json({ workOrders });
  });

  router.post("/work-orders", requireAuth, requirePermission("contractor:write"), async (req, res) => {
    const parsed = workOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid work order" });
      return;
    }
    const workOrder: ContractorWorkOrder = {
      id: newId("wo"),
      ...parsed.data,
      createdAt: nowIso(),
    };
    await store.insert("work_orders", workOrder);
    res.status(201).json({ workOrder });
  });

  router.patch("/work-orders/:id", requireAuth, requirePermission("contractor:write"), async (req, res) => {
    const parsed = workOrderSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid work order update" });
      return;
    }
    const updated = await store.updateById<ContractorWorkOrder>(
      "work_orders",
      String(req.params.id),
      (cur) => ({ ...cur, ...parsed.data }),
    );
    if (!updated) {
      res.status(404).json({ error: "Work order not found" });
      return;
    }
    res.json({ workOrder: updated });
  });

  router.delete("/work-orders/:id", requireAuth, requirePermission("contractor:write"), async (req, res) => {
    const ok = await store.deleteById("work_orders", String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "Work order not found" });
      return;
    }
    res.json({ ok: true });
  });

  router.get("/measurements", requireAuth, requirePermission("contractor:read"), async (req, res) => {
    const siteId = typeof req.query.siteId === "string" ? req.query.siteId : undefined;
    const measurements = await store.findAll<SiteMeasurement>(
      "measurements",
      (m) => assertSiteAccess(req.auth!, m.siteId) && (!siteId || siteId === "ALL" || m.siteId === siteId),
    );
    res.json({ measurements });
  });

  router.post("/measurements", requireAuth, requirePermission("measurement:create"), async (req, res) => {
    const parsed = measurementSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid measurement" });
      return;
    }
    if (!assertSiteAccess(req.auth!, parsed.data.siteId)) {
      res.status(403).json({ error: "No access to this site" });
      return;
    }
    const workOrder = await store.findById<ContractorWorkOrder>(
      "work_orders",
      parsed.data.workOrderId,
    );
    if (!workOrder || workOrder.siteId !== parsed.data.siteId) {
      res.status(404).json({ error: "Work order not found for site" });
      return;
    }

    const computedQty = calculateMeasurementQty(parsed.data);
    if (computedQty <= 0) {
      res.status(400).json({ error: "Measurement dimensions or direct quantity must be > 0" });
      return;
    }

    const measurement: SiteMeasurement = {
      id: newId("meas"),
      siteId: parsed.data.siteId,
      contractorId: workOrder.contractorId,
      workOrderId: workOrder.id,
      measurementDate: parsed.data.measurementDate,
      locationDesc: parsed.data.locationDesc,
      length: parsed.data.length,
      breadth: parsed.data.breadth,
      height: parsed.data.height,
      directQty: parsed.data.directQty,
      computedQty,
      unit: workOrder.unit,
      photoFileId: parsed.data.photoFileId,
      notes: parsed.data.notes,
      status: "SUBMITTED",
      submittedBy: req.auth!.userId,
      createdAt: nowIso(),
    };

    await store.runInTransaction(async (tx) => {
      await tx.insert("measurements", measurement);
      await pushNotification(tx, {
        targetRoles: ["ADMIN", "PROJECT_MANAGER", "ACCOUNTS"],
        siteId: measurement.siteId,
        module: "BILLING",
        severity: "INFO",
        title: `New Site Measurement Submitted (${workOrder.itemCode})`,
        message: `${req.auth!.name} measured ${computedQty} ${workOrder.unit} at ${measurement.locationDesc}. Ready for contractor billing.`,
        referenceId: measurement.id,
      });
    });

    res.status(201).json({ measurement });
  });

  router.patch("/measurements/:id", requireAuth, requirePermission("measurement:create"), async (req, res) => {
    const parsed = measurementSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid measurement update" });
      return;
    }
    const cur = await store.findById<SiteMeasurement>("measurements", String(req.params.id));
    if (!cur) {
      res.status(404).json({ error: "Measurement not found" });
      return;
    }
    if (cur.status === "BILLED") {
      res.status(409).json({ error: "Already billed measurement cannot be edited" });
      return;
    }
    const nextLength = parsed.data.length ?? cur.length;
    const nextBreadth = parsed.data.breadth ?? cur.breadth;
    const nextHeight = parsed.data.height ?? cur.height;
    const nextDirect = parsed.data.directQty ?? cur.directQty;
    const computedQty = calculateMeasurementQty({
      length: nextLength,
      breadth: nextBreadth,
      height: nextHeight,
      directQty: nextDirect,
    });
    const updated = await store.updateById<SiteMeasurement>("measurements", cur.id, (prev) => ({
      ...prev,
      locationDesc: parsed.data.locationDesc ?? prev.locationDesc,
      measurementDate: parsed.data.measurementDate ?? prev.measurementDate,
      length: nextLength,
      breadth: nextBreadth,
      height: nextHeight,
      directQty: nextDirect,
      computedQty: computedQty > 0 ? computedQty : prev.computedQty,
      notes: parsed.data.notes ?? prev.notes,
    }));
    res.json({ measurement: updated });
  });

  router.delete("/measurements/:id", requireAuth, requirePermission("measurement:create"), async (req, res) => {
    const cur = await store.findById<SiteMeasurement>("measurements", String(req.params.id));
    if (!cur) {
      res.status(404).json({ error: "Measurement not found" });
      return;
    }
    if (cur.status === "BILLED") {
      res.status(409).json({ error: "Already billed measurement cannot be deleted" });
      return;
    }
    await store.deleteById("measurements", cur.id);
    res.json({ ok: true });
  });

  router.get("/bills", requireAuth, requirePermission("contractor:read"), async (req, res) => {
    const siteId = typeof req.query.siteId === "string" ? req.query.siteId : undefined;
    const bills = await store.findAll<ContractorBill>(
      "contractor_bills",
      (b) => assertSiteAccess(req.auth!, b.siteId) && (!siteId || siteId === "ALL" || b.siteId === siteId),
    );
    res.json({ bills });
  });

  router.post("/bills/generate", requireAuth, requirePermission("billing:generate"), async (req, res) => {
    const parsed = generateBillSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid bill payload" });
      return;
    }

    try {
      const bill = await store.runInTransaction(async (tx) => {
        const contractor = await tx.findById<Contractor>(
          "contractors",
          parsed.data.contractorId,
        );
        if (!contractor) {
          throw Object.assign(new Error("Contractor not found"), { status: 404 });
        }

        const existingBills = await tx.findAll<ContractorBill>("contractor_bills");
        const nextSeq = String(existingBills.length + 1).padStart(3, "0");
        const billNumber = `RA-${new Date().getFullYear()}-${nextSeq}`;

        const lines: Array<{
          measurementId: string;
          workOrderId: string;
          itemCode: string;
          description: string;
          unit: string;
          quantity: number;
          approvedRate: number;
        }> = [];

        let weightedRetention = 0;
        let weightedTds = 0;
        let weightedAdvRecovery = 0;
        let totalGrossWeight = 0;

        for (const mId of parsed.data.measurementIds) {
          const meas = await tx.findById<SiteMeasurement>("measurements", mId);
          if (!meas || meas.siteId !== parsed.data.siteId || meas.contractorId !== contractor.id) {
            throw Object.assign(
              new Error(`Measurement ${mId} does not belong to selected site & contractor`),
              { status: 400 },
            );
          }
          if (meas.status === "BILLED") {
            throw Object.assign(new Error(`Measurement ${mId} is already billed`), {
              status: 409,
            });
          }
          const wo = await tx.findById<ContractorWorkOrder>(
            "work_orders",
            meas.workOrderId,
          );
          if (!wo) {
            throw Object.assign(new Error(`Work order missing for measurement ${mId}`), {
              status: 404,
            });
          }
          const lineGross = meas.computedQty * wo.approvedRate;
          totalGrossWeight += lineGross;
          weightedRetention += lineGross * wo.retentionPct;
          weightedTds += lineGross * wo.tdsPct;
          weightedAdvRecovery += lineGross * wo.advanceRecoveryPct;

          lines.push({
            measurementId: meas.id,
            workOrderId: wo.id,
            itemCode: wo.itemCode,
            description: `${wo.description} (${meas.locationDesc})`,
            unit: wo.unit,
            quantity: meas.computedQty,
            approvedRate: wo.approvedRate,
          });
        }

        const effectiveRetentionPct =
          totalGrossWeight > 0
            ? weightedRetention / totalGrossWeight
            : contractor.defaultRetentionPct;
        const effectiveTdsPct =
          totalGrossWeight > 0
            ? weightedTds / totalGrossWeight
            : contractor.defaultTdsPct;
        const effectiveAdvRecoveryPct =
          totalGrossWeight > 0 ? weightedAdvRecovery / totalGrossWeight : 0;

        const calc = calculateContractorBill({
          lines,
          advanceBalance: contractor.mobilizationAdvanceBalance,
          advanceRecoveryPct: effectiveAdvRecoveryPct,
          retentionPct: effectiveRetentionPct,
          tdsPct: effectiveTdsPct,
          otherDeductions: parsed.data.otherDeductions,
        });

        const createdAt = nowIso();
        const billRecord: ContractorBill = {
          id: newId("bill"),
          billNumber,
          siteId: parsed.data.siteId,
          contractorId: contractor.id,
          contractorName: contractor.name,
          periodStart: parsed.data.periodStart,
          periodEnd: parsed.data.periodEnd,
          lines: calc.lines,
          grossAmount: calc.grossAmount,
          advanceDeduction: calc.advanceDeduction,
          securityDeposit: calc.securityDeposit,
          tdsDeduction: calc.tdsDeduction,
          otherDeductions: calc.otherDeductions,
          totalDeductions: calc.totalDeductions,
          netPayable: calc.netPayable,
          status: "GENERATED",
          createdBy: req.auth!.userId,
          createdAt,
        };
        await tx.insert("contractor_bills", billRecord);

        for (const mId of parsed.data.measurementIds) {
          await tx.updateById<SiteMeasurement>("measurements", mId, (cur) => ({
            ...cur,
            status: "BILLED",
            billId: billRecord.id,
          }));
        }

        if (calc.advanceDeduction > 0) {
          await tx.updateById<Contractor>("contractors", contractor.id, (cur) => ({
            ...cur,
            mobilizationAdvanceBalance: round2(
              Math.max(0, cur.mobilizationAdvanceBalance - calc.advanceDeduction),
            ),
          }));
        }

        // Balanced double-entry accounting entry for Contractor RA Bill
        await tx.insert<AccountsLedgerEntry>("accounts_ledger", {
          id: newId("led"),
          voucherNo: billNumber,
          siteId: billRecord.siteId,
          referenceType: "CONTRACTOR_BILL",
          referenceId: billRecord.id,
          accountHead: "Subcontractor Work Expense",
          accountCategory: "EXPENSE",
          debit: billRecord.grossAmount,
          credit: 0,
          narration: `${billNumber} - ${contractor.name}`,
          postedAt: createdAt,
        });

        if (billRecord.advanceDeduction > 0) {
          await tx.insert<AccountsLedgerEntry>("accounts_ledger", {
            id: newId("led"),
            voucherNo: billNumber,
            siteId: billRecord.siteId,
            referenceType: "CONTRACTOR_BILL",
            referenceId: billRecord.id,
            accountHead: `Mobilization Advance Recovery - ${contractor.name}`,
            accountCategory: "ADVANCE_ASSET",
            debit: 0,
            credit: billRecord.advanceDeduction,
            narration: `Advance recovery on ${billNumber}`,
            postedAt: createdAt,
          });
        }
        if (billRecord.securityDeposit > 0) {
          await tx.insert<AccountsLedgerEntry>("accounts_ledger", {
            id: newId("led"),
            voucherNo: billNumber,
            siteId: billRecord.siteId,
            referenceType: "CONTRACTOR_BILL",
            referenceId: billRecord.id,
            accountHead: `Retention / Security Deposit - ${contractor.name}`,
            accountCategory: "LIABILITY",
            debit: 0,
            credit: billRecord.securityDeposit,
            narration: `Security deposit held on ${billNumber}`,
            postedAt: createdAt,
          });
        }
        if (billRecord.tdsDeduction + billRecord.otherDeductions > 0) {
          await tx.insert<AccountsLedgerEntry>("accounts_ledger", {
            id: newId("led"),
            voucherNo: billNumber,
            siteId: billRecord.siteId,
            referenceType: "CONTRACTOR_BILL",
            referenceId: billRecord.id,
            accountHead: "TDS & Statutory Deductions Payable",
            accountCategory: "LIABILITY",
            debit: 0,
            credit: round2(billRecord.tdsDeduction + billRecord.otherDeductions),
            narration: `TDS & deductions on ${billNumber}`,
            postedAt: createdAt,
          });
        }
        await tx.insert<AccountsLedgerEntry>("accounts_ledger", {
          id: newId("led"),
          voucherNo: billNumber,
          siteId: billRecord.siteId,
          referenceType: "CONTRACTOR_BILL",
          referenceId: billRecord.id,
          accountHead: `Contractor Net Payable - ${contractor.name}`,
          accountCategory: "LIABILITY",
          debit: 0,
          credit: billRecord.netPayable,
          narration: `Net payable for ${billNumber}`,
          postedAt: createdAt,
        });

        await pushNotification(tx, {
          targetRoles: ["ADMIN", "ACCOUNTS", "PROJECT_MANAGER"],
          siteId: billRecord.siteId,
          module: "BILLING",
          severity: "INFO",
          title: `Contractor Bill Generated (${billNumber})`,
          message: `${contractor.name}: Gross ₹${billRecord.grossAmount.toLocaleString("en-IN")} | Net Payable ₹${billRecord.netPayable.toLocaleString("en-IN")}.`,
          referenceId: billRecord.id,
        });

        await writeAuditLog(tx, {
          userId: req.auth!.userId,
          userName: req.auth!.name,
          action: "GENERATE_CONTRACTOR_BILL",
          module: "BILLING",
          referenceId: billRecord.id,
          detail: `Generated ${billNumber} for ${contractor.name}`,
        });

        return billRecord;
      });

      res.status(201).json({ bill });
    } catch (err: unknown) {
      const status =
        typeof (err as { status?: number })?.status === "number"
          ? (err as { status: number }).status
          : 500;
      res.status(status).json({
        error: err instanceof Error ? err.message : "Failed to generate contractor bill",
      });
    }
  });

  router.post("/bills/:id/approve", requireAuth, requirePermission("billing:approve"), async (req, res) => {
    const updated = await store.updateById<ContractorBill>(
      "contractor_bills",
      String(req.params.id),
      (cur) => ({
        ...cur,
        status: cur.status === "PAID" ? "PAID" : "APPROVED",
        approvedBy: req.auth!.userId,
        approvedAt: nowIso(),
      }),
    );
    if (!updated) {
      res.status(404).json({ error: "Bill not found" });
      return;
    }
    res.json({ bill: updated });
  });

  router.post("/bills/:id/pay", requireAuth, requirePermission("billing:approve"), async (req, res) => {
    const updated = await store.updateById<ContractorBill>(
      "contractor_bills",
      String(req.params.id),
      (cur) => ({
        ...cur,
        status: "PAID",
        approvedBy: cur.approvedBy ?? req.auth!.userId,
        approvedAt: cur.approvedAt ?? nowIso(),
      }),
    );
    if (!updated) {
      res.status(404).json({ error: "Bill not found" });
      return;
    }
    res.json({ bill: updated });
  });

  return router;
}
