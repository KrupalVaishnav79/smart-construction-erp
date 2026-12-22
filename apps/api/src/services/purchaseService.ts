import {
  round2,
  type AccountsLedgerEntry,
  type BoqItem,
  type GstRegisterRecord,
  type InventoryMovement,
  type InventoryStock,
  type PurchaseEntry,
  type PurchaseRegisterRecord,
} from "@erp/shared";
import type { ErpStore, TxContext } from "../db/store.js";
import { newId, nowIso } from "../utils/id.js";
import { pushNotification, writeAuditLog } from "./notificationService.js";

export async function postPurchaseWithinTx(
  tx: TxContext,
  purchaseId: string,
  actor: { userId: string; userName: string },
): Promise<PurchaseEntry> {
  const purchase = await tx.findById<PurchaseEntry>("purchases", purchaseId);
  if (!purchase) {
    throw Object.assign(new Error("Purchase entry not found"), { status: 404 });
  }
  if (purchase.status === "POSTED" || purchase.syncedRegisters) {
    throw Object.assign(
      new Error("Purchase entry is already posted and synced across registers"),
      { status: 409 },
    );
  }
  if (purchase.status === "REJECTED") {
    throw Object.assign(
      new Error("Rejected purchase entry cannot be posted"),
      { status: 400 },
    );
  }

  const postedAt = nowIso();
  const voucherNo = `PV-${purchase.invoiceNumber}-${purchase.id.slice(-4).toUpperCase()}`;

  // 1. Update Purchase Register (Module 1 -> Auto Sync #1)
  const purchaseReg: PurchaseRegisterRecord = {
    id: newId("preg"),
    purchaseId: purchase.id,
    siteId: purchase.siteId,
    vendorId: purchase.vendorId,
    vendorName: purchase.vendorName,
    invoiceNumber: purchase.invoiceNumber,
    invoiceDate: purchase.invoiceDate,
    taxableAmount: purchase.subtotal,
    totalGst: purchase.totalGst,
    grandTotal: purchase.grandTotal,
    postedAt,
  };
  await tx.insert("purchase_register", purchaseReg);

  // 2. Update Internal GST Register (Module 1 -> Auto Sync #2, internal record keeping only)
  const gstReg: GstRegisterRecord = {
    id: newId("gst"),
    purchaseId: purchase.id,
    siteId: purchase.siteId,
    vendorName: purchase.vendorName,
    vendorGstin: purchase.vendorGstin,
    invoiceNumber: purchase.invoiceNumber,
    invoiceDate: purchase.invoiceDate,
    gstMode: purchase.gstMode,
    taxableAmount: purchase.subtotal,
    cgstAmount: purchase.cgstTotal,
    sgstAmount: purchase.sgstTotal,
    igstAmount: purchase.igstTotal,
    totalItcGst: purchase.totalGst,
    postedAt,
  };
  await tx.insert("gst_register", gstReg);

  // 3. Update Site Inventory Stock & BOQ Purchased Qty (Module 1 -> Auto Sync #3 + Module 3 feed)
  const allStocks = await tx.findAll<InventoryStock>("inventory_stock");
  const allBoq = await tx.findAll<BoqItem>("boq_items");

  for (const line of purchase.items) {
    const existingStock = allStocks.find(
      (s) =>
        s.siteId === purchase.siteId &&
        s.materialCode.toLowerCase() === line.materialCode.toLowerCase(),
    );

    let stockId: string;
    if (existingStock) {
      stockId = existingStock.id;
      const updatedStock: InventoryStock = {
        ...existingStock,
        currentQty: round2(existingStock.currentQty + line.qty),
        totalPurchasedQty: round2(existingStock.totalPurchasedQty + line.qty),
        lastUpdatedAt: postedAt,
      };
      await tx.upsertById("inventory_stock", updatedStock);
      // Keep local reference current in case same material appears twice in invoice
      const idx = allStocks.findIndex((s) => s.id === existingStock.id);
      if (idx >= 0) allStocks[idx] = updatedStock;
    } else {
      stockId = newId("stk");
      const createdStock: InventoryStock = {
        id: stockId,
        siteId: purchase.siteId,
        boqItemId: line.boqItemId,
        materialCode: line.materialCode,
        materialName: line.materialName,
        unit: line.unit,
        currentQty: round2(line.qty),
        totalPurchasedQty: round2(line.qty),
        totalConsumedQty: 0,
        lastUpdatedAt: postedAt,
      };
      await tx.insert("inventory_stock", createdStock);
      allStocks.push(createdStock);
    }

    const movement: InventoryMovement = {
      id: newId("mov"),
      siteId: purchase.siteId,
      stockId,
      materialCode: line.materialCode,
      materialName: line.materialName,
      movementType: "PURCHASE_IN",
      qty: line.qty,
      referenceType: "PURCHASE",
      referenceId: purchase.id,
      remarks: `Invoice ${purchase.invoiceNumber} (${purchase.vendorName})`,
      createdBy: actor.userId,
      createdAt: postedAt,
    };
    await tx.insert("inventory_movements", movement);

    // Sync BOQ purchased quantity if linked or matched by site + materialCode
    const matchedBoq = allBoq.find(
      (b) =>
        (line.boqItemId && b.id === line.boqItemId) ||
        (b.siteId === purchase.siteId &&
          b.itemCode.toLowerCase() === line.materialCode.toLowerCase()),
    );
    if (matchedBoq) {
      const nextBoq: BoqItem = {
        ...matchedBoq,
        purchasedQty: round2(matchedBoq.purchasedQty + line.qty),
        updatedAt: postedAt,
      };
      await tx.upsertById("boq_items", nextBoq);
      const bIdx = allBoq.findIndex((b) => b.id === matchedBoq.id);
      if (bIdx >= 0) allBoq[bIdx] = nextBoq;
    }
  }

  // 4. Update Accounts Ledger (Module 1 -> Auto Sync #4: Balanced Double-Entry)
  // Dr Material Purchase Expense (subtotal)
  const expEntry: AccountsLedgerEntry = {
    id: newId("led"),
    voucherNo,
    siteId: purchase.siteId,
    referenceType: "PURCHASE",
    referenceId: purchase.id,
    accountHead: "Material Purchase Expense",
    accountCategory: "EXPENSE",
    debit: purchase.subtotal,
    credit: 0,
    narration: `Purchase Inv ${purchase.invoiceNumber} from ${purchase.vendorName}`,
    postedAt,
  };
  await tx.insert("accounts_ledger", expEntry);

  // Dr Input GST ITC (totalGst) if > 0
  if (purchase.totalGst > 0) {
    const gstEntry: AccountsLedgerEntry = {
      id: newId("led"),
      voucherNo,
      siteId: purchase.siteId,
      referenceType: "PURCHASE",
      referenceId: purchase.id,
      accountHead:
        purchase.gstMode === "IGST"
          ? "Input IGST Receivable"
          : "Input CGST/SGST Receivable",
      accountCategory: "TAX_INPUT",
      debit: purchase.totalGst,
      credit: 0,
      narration: `ITC on Inv ${purchase.invoiceNumber} (${purchase.vendorGstin})`,
      postedAt,
    };
    await tx.insert("accounts_ledger", gstEntry);
  }

  // Cr Vendor Payable (grandTotal)
  const vendorEntry: AccountsLedgerEntry = {
    id: newId("led"),
    voucherNo,
    siteId: purchase.siteId,
    referenceType: "PURCHASE",
    referenceId: purchase.id,
    accountHead: `Vendor Payable - ${purchase.vendorName}`,
    accountCategory: "LIABILITY",
    debit: 0,
    credit: purchase.grandTotal,
    narration: `Payable for Inv ${purchase.invoiceNumber} (${purchase.invoiceDate})`,
    postedAt,
  };
  await tx.insert("accounts_ledger", vendorEntry);

  const postedPurchase = (await tx.updateById<PurchaseEntry>(
    "purchases",
    purchase.id,
    (cur) => ({
      ...cur,
      status: "POSTED",
      syncedRegisters: true,
      approvedBy: actor.userId,
      postedAt,
    }),
  ))!;

  await pushNotification(tx, {
    targetRoles: ["ADMIN", "ACCOUNTS", "PURCHASE_MANAGER", "PROJECT_MANAGER"],
    siteId: purchase.siteId,
    module: "PURCHASE",
    severity: "INFO",
    title: `Purchase Posted & 4-Way Synced (${purchase.invoiceNumber})`,
    message: `₹${purchase.grandTotal.toLocaleString("en-IN")} (${purchase.vendorName}) auto-posted to Purchase Register, GST Register, Site Inventory & Accounts Ledger.`,
    referenceId: purchase.id,
  });

  await writeAuditLog(tx, {
    userId: actor.userId,
    userName: actor.userName,
    action: "POST_PURCHASE_4WAY_SYNC",
    module: "PURCHASE",
    referenceId: purchase.id,
    detail: `Invoice ${purchase.invoiceNumber} synced to Purchase Register, GST Register, Inventory & Accounts Ledger`,
  });

  return postedPurchase;
}

export async function postPurchaseEntry(
  store: ErpStore,
  purchaseId: string,
  actor: { userId: string; userName: string },
): Promise<PurchaseEntry> {
  return store.runInTransaction((tx) =>
    postPurchaseWithinTx(tx, purchaseId, actor),
  );
}
