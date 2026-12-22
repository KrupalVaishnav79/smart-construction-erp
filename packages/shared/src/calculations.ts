import type {
  BgEmdRecord,
  BoqItem,
  ContractorBillLine,
  GstMode,
  PurchaseLineItem,
  TenderChecklistItem,
} from "./types.js";

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface PurchaseItemInput {
  boqItemId?: string;
  materialCode: string;
  materialName: string;
  unit: string;
  qty: number;
  rate: number;
  gstRatePct: number;
}

export function calculatePurchaseTotals(
  items: PurchaseItemInput[],
  gstMode: GstMode,
): {
  items: PurchaseLineItem[];
  subtotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  totalGst: number;
  grandTotal: number;
} {
  let subtotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  const computedItems: PurchaseLineItem[] = items.map((item) => {
    const taxableAmount = round2(item.qty * item.rate);
    const totalLineGst = round2((taxableAmount * item.gstRatePct) / 100);
    const cgstAmount = gstMode === "CGST_SGST" ? round2(totalLineGst / 2) : 0;
    const sgstAmount = gstMode === "CGST_SGST" ? round2(totalLineGst - cgstAmount) : 0;
    const igstAmount = gstMode === "IGST" ? totalLineGst : 0;
    const lineTotal = round2(taxableAmount + cgstAmount + sgstAmount + igstAmount);

    subtotal = round2(subtotal + taxableAmount);
    cgstTotal = round2(cgstTotal + cgstAmount);
    sgstTotal = round2(sgstTotal + sgstAmount);
    igstTotal = round2(igstTotal + igstAmount);

    return {
      boqItemId: item.boqItemId,
      materialCode: item.materialCode,
      materialName: item.materialName,
      unit: item.unit,
      qty: round2(item.qty),
      rate: round2(item.rate),
      gstRatePct: round2(item.gstRatePct),
      taxableAmount,
      cgstAmount,
      sgstAmount,
      igstAmount,
      lineTotal,
    };
  });

  const totalGst = round2(cgstTotal + sgstTotal + igstTotal);
  const grandTotal = round2(subtotal + totalGst);

  return {
    items: computedItems,
    subtotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    totalGst,
    grandTotal,
  };
}

export function calculateMeasurementQty(input: {
  length?: number;
  breadth?: number;
  height?: number;
  directQty?: number;
}): number {
  if (typeof input.directQty === "number" && input.directQty > 0) {
    return round2(input.directQty);
  }
  const l = input.length && input.length > 0 ? input.length : 1;
  const b = input.breadth && input.breadth > 0 ? input.breadth : 1;
  const h = input.height && input.height > 0 ? input.height : 1;
  if (!input.length && !input.breadth && !input.height) {
    return 0;
  }
  return round2(l * b * h);
}

export function calculateContractorBill(params: {
  lines: Array<Omit<ContractorBillLine, "amount">>;
  advanceBalance: number;
  advanceRecoveryPct: number;
  retentionPct: number;
  tdsPct: number;
  otherDeductions?: number;
}) {
  const lines: ContractorBillLine[] = params.lines.map((line) => ({
    ...line,
    quantity: round2(line.quantity),
    approvedRate: round2(line.approvedRate),
    amount: round2(line.quantity * line.approvedRate),
  }));

  const grossAmount = round2(
    lines.reduce((acc, line) => acc + line.amount, 0),
  );
  const rawAdvance = round2((grossAmount * params.advanceRecoveryPct) / 100);
  const advanceDeduction = round2(Math.min(Math.max(0, params.advanceBalance), rawAdvance));
  const securityDeposit = round2((grossAmount * params.retentionPct) / 100);
  const tdsDeduction = round2((grossAmount * params.tdsPct) / 100);
  const otherDeductions = round2(Math.max(0, params.otherDeductions ?? 0));
  const totalDeductions = round2(
    advanceDeduction + securityDeposit + tdsDeduction + otherDeductions,
  );
  const netPayable = round2(Math.max(0, grossAmount - totalDeductions));

  return {
    lines,
    grossAmount,
    advanceDeduction,
    securityDeposit,
    tdsDeduction,
    otherDeductions,
    totalDeductions,
    netPayable,
  };
}

export function calculateBoqMetrics(item: Pick<
  BoqItem,
  "approvedQty" | "purchasedQty" | "consumedQty" | "alertThresholdPct"
>) {
  const remainingBoqBalance = round2(item.approvedQty - item.consumedQty);
  const stockInHand = round2(item.purchasedQty - item.consumedQty);
  const utilizationPct =
    item.approvedQty > 0
      ? round2((item.consumedQty / item.approvedQty) * 100)
      : 0;

  let status: "OK" | "WARNING" | "EXCEEDED" = "OK";
  if (item.consumedQty > item.approvedQty) {
    status = "EXCEEDED";
  } else if (utilizationPct >= item.alertThresholdPct) {
    status = "WARNING";
  }

  return {
    remainingBoqBalance,
    stockInHand,
    utilizationPct,
    status,
  };
}

export function calculateHaversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function evaluateAttendanceStatus(
  workedHours: number,
  fullDayHours = 8,
  halfDayHours = 4,
): {
  status: "PRESENT" | "HALF_DAY" | "ABSENT";
  workedHours: number;
  overtimeHours: number;
} {
  const cleanHours = round2(Math.max(0, workedHours));
  const overtimeHours = round2(Math.max(0, cleanHours - fullDayHours));
  let status: "PRESENT" | "HALF_DAY" | "ABSENT" = "ABSENT";
  if (cleanHours >= fullDayHours) {
    status = "PRESENT";
  } else if (cleanHours >= halfDayHours) {
    status = "HALF_DAY";
  }
  return {
    status,
    workedHours: cleanHours,
    overtimeHours,
  };
}

export function evaluateTenderChecklist(checklist: TenderChecklistItem[]) {
  const requiredItems = checklist.filter((c) => c.required);
  const missingItems = requiredItems
    .filter((c) => !c.uploadedFileId || !c.verified)
    .map((c) => ({
      id: c.id,
      documentName: c.documentName,
      uploaded: Boolean(c.uploadedFileId),
      verified: c.verified,
    }));
  const verifiedCount = requiredItems.filter(
    (c) => Boolean(c.uploadedFileId) && c.verified,
  ).length;
  const completionPct =
    requiredItems.length > 0
      ? Math.round((verifiedCount / requiredItems.length) * 100)
      : 100;

  return {
    totalRequired: requiredItems.length,
    verifiedCount,
    missingItems,
    completionPct,
    isReady: missingItems.length === 0,
  };
}

export function evaluateBgEmdExpiry(
  record: Pick<BgEmdRecord, "expiryDate" | "status">,
  referenceDateIso = new Date().toISOString().slice(0, 10),
): {
  daysRemaining: number;
  expiryAlertLevel:
    | "RELEASED"
    | "EXPIRED"
    | "CRITICAL_7D"
    | "WARNING_15D"
    | "UPCOMING_30D"
    | "OK";
} {
  if (record.status === "RELEASED") {
    return { daysRemaining: 0, expiryAlertLevel: "RELEASED" };
  }
  const ref = new Date(`${referenceDateIso.slice(0, 10)}T00:00:00Z`).getTime();
  const exp = new Date(`${record.expiryDate.slice(0, 10)}T00:00:00Z`).getTime();
  const daysRemaining = Math.ceil((exp - ref) / (1000 * 60 * 60 * 24));

  if (daysRemaining < 0) {
    return { daysRemaining, expiryAlertLevel: "EXPIRED" };
  }
  if (daysRemaining <= 7) {
    return { daysRemaining, expiryAlertLevel: "CRITICAL_7D" };
  }
  if (daysRemaining <= 15) {
    return { daysRemaining, expiryAlertLevel: "WARNING_15D" };
  }
  if (daysRemaining <= 30) {
    return { daysRemaining, expiryAlertLevel: "UPCOMING_30D" };
  }
  return { daysRemaining, expiryAlertLevel: "OK" };
}
