import bcrypt from "bcryptjs";
import {
  BUILTIN_ROLE_DESCRIPTIONS,
  BUILTIN_USER_ROLES,
  calculateContractorBill,
  calculatePurchaseTotals,
  evaluateAttendanceStatus,
  ROLE_PERMISSIONS,
  type BgEmdRecord,
  type BoqItem,
  type Contractor,
  type ContractorBill,
  type ContractorWorkOrder,
  type DprReport,
  type LabourAttendanceRecord,
  type MaterialConsumptionEntry,
  type PurchaseEntry,
  type RoleDefinition,
  type Site,
  type SiteMeasurement,
  type StaffAttendance,
  type Tender,
  type Vendor,
} from "@erp/shared";
import type { ErpStore, UserRecord } from "../db/store.js";
import { newId, nowIso, todayIso } from "../utils/id.js";
import { postPurchaseWithinTx } from "./purchaseService.js";
import { runAutomationChecks } from "./automationService.js";

function addDaysIso(baseIso: string, deltaDays: number): string {
  const dt = new Date(`${baseIso}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export async function ensureRolesSeeded(store: ErpStore): Promise<void> {
  const existing = await store.findAll<RoleDefinition>("roles");
  const existingCodes = new Set(existing.map((r) => r.code));
  const ts = nowIso();

  for (const code of BUILTIN_USER_ROLES) {
    if (!existingCodes.has(code)) {
      const meta = BUILTIN_ROLE_DESCRIPTIONS[code];
      await store.insert<RoleDefinition>("roles", {
        id: `role_${code.toLowerCase()}`,
        code,
        name: meta.name,
        description: meta.description,
        permissions: [...ROLE_PERMISSIONS[code]],
        isSystem: true,
        createdAt: ts,
        updatedAt: ts,
      });
    }
  }
}

export async function seedInitialDataIfEmpty(store: ErpStore): Promise<boolean> {
  await ensureRolesSeeded(store);
  const existingUsers = await store.findAll<UserRecord>("users");
  if (existingUsers.length > 0) {
    return false;
  }

  const passwordHash = await bcrypt.hash("Construction@2026", 10);
  const today = todayIso();
  const createdAt = nowIso();

  const site1Id = "site_ahm_skyline";
  const site2Id = "site_sanand_gidc";
  const site3Id = "site_surat_flyover";

  await store.runInTransaction(async (tx) => {
    // 1. Sites
    const sites: Site[] = [
      {
        id: site1Id,
        code: "SITE-AHM-01",
        name: "Skyline Residency Tower B",
        city: "Ahmedabad",
        address: "SG Highway, Near Vaishnodevi Circle, Ahmedabad",
        clientName: "Trishank Infra Developers",
        latitude: 23.1125,
        longitude: 72.5411,
        geofenceRadiusMeters: 250,
        status: "ACTIVE",
        budgetAmount: 185000000,
        startDate: addDaysIso(today, -120),
        createdAt,
      },
      {
        id: site2Id,
        code: "SITE-SAN-02",
        name: "Sanand GIDC Logistics Hub",
        city: "Sanand",
        address: "Plot 42, GIDC Industrial Estate Phase II, Sanand",
        clientName: "Western Freight Terminals Pvt Ltd",
        latitude: 22.9906,
        longitude: 72.3812,
        geofenceRadiusMeters: 300,
        status: "ACTIVE",
        budgetAmount: 94000000,
        startDate: addDaysIso(today, -65),
        createdAt,
      },
      {
        id: site3Id,
        code: "SITE-SRT-03",
        name: "Tapi Connector Flyover",
        city: "Surat",
        address: "Adajan - Pal Corridor, Surat",
        clientName: "Surat Urban Road Authority",
        latitude: 21.1959,
        longitude: 72.7933,
        geofenceRadiusMeters: 350,
        status: "ACTIVE",
        budgetAmount: 310000000,
        startDate: addDaysIso(today, -200),
        createdAt,
      },
    ];
    for (const s of sites) await tx.insert("sites", s);

    // 2. Role-based Users
    const users: UserRecord[] = [
      {
        id: "usr_admin",
        employeeCode: "EMP-001",
        name: "Krupal Patel (Director)",
        email: "admin@constructionerp.in",
        phone: "+91 98250 11001",
        department: "Executive Management",
        designation: "Managing Director",
        role: "ADMIN",
        assignedSiteIds: [],
        active: true,
        createdAt,
        passwordHash,
      },
      {
        id: "usr_pm",
        employeeCode: "EMP-002",
        name: "Rohan Desai (Project Manager)",
        email: "pm@constructionerp.in",
        phone: "+91 98250 11002",
        department: "Projects",
        designation: "Senior Project Manager",
        role: "PROJECT_MANAGER",
        assignedSiteIds: [site1Id, site2Id],
        active: true,
        createdAt,
        passwordHash,
      },
      {
        id: "usr_acc",
        employeeCode: "EMP-003",
        name: "Meera Shah (Accounts Head)",
        email: "accounts@constructionerp.in",
        phone: "+91 98250 11003",
        department: "Finance & Accounts",
        designation: "Chartered Accountant",
        role: "ACCOUNTS",
        assignedSiteIds: [],
        active: true,
        createdAt,
        passwordHash,
      },
      {
        id: "usr_pur",
        employeeCode: "EMP-004",
        name: "Harshil Mehta (Purchase Mgr)",
        email: "purchase@constructionerp.in",
        phone: "+91 98250 11004",
        department: "Procurement",
        designation: "Head of Procurement",
        role: "PURCHASE_MANAGER",
        assignedSiteIds: [],
        active: true,
        createdAt,
        passwordHash,
      },
      {
        id: "usr_eng",
        employeeCode: "EMP-005",
        name: "Jayesh Parmar (Site Engineer)",
        email: "engineer@constructionerp.in",
        phone: "+91 98250 11005",
        department: "Site Civil Engineering",
        designation: "Senior Site Engineer",
        role: "SITE_ENGINEER",
        assignedSiteIds: [site1Id],
        active: true,
        createdAt,
        passwordHash,
      },
      {
        id: "usr_sup",
        employeeCode: "EMP-006",
        name: "Mahesh Solanki (Site Supervisor)",
        email: "supervisor@constructionerp.in",
        phone: "+91 98250 11006",
        department: "Site Execution",
        designation: "Labour Supervisor",
        role: "SUPERVISOR",
        assignedSiteIds: [site1Id, site2Id],
        active: true,
        createdAt,
        passwordHash,
      },
      {
        id: "usr_hr",
        employeeCode: "EMP-007",
        name: "Nidhi Trivedi (HR Manager)",
        email: "hr@constructionerp.in",
        phone: "+91 98250 11007",
        department: "Human Resources",
        designation: "HR Lead",
        role: "HR_MANAGER",
        assignedSiteIds: [],
        active: true,
        createdAt,
        passwordHash,
      },
      {
        id: "usr_ten",
        employeeCode: "EMP-008",
        name: "Karan Joshi (Tender Executive)",
        email: "tender@constructionerp.in",
        phone: "+91 98250 11008",
        department: "Tendering & Contracts",
        designation: "Senior Tender Engineer",
        role: "TENDER_EXECUTIVE",
        assignedSiteIds: [],
        active: true,
        createdAt,
        passwordHash,
      },
    ];
    for (const u of users) await tx.insert("users", u);

    // 3. Vendors
    const vendors: Vendor[] = [
      {
        id: "vnd_ambuja",
        name: "Shree Ambica Cement Distributors",
        gstin: "24AABCS1429B1Z5",
        phone: "+91 98240 22331",
        email: "billing@ambicacement.in",
        address: "Narol Circle, Ahmedabad",
        category: "Cement & Aggregates",
        createdAt,
      },
      {
        id: "vnd_tata_steel",
        name: "Gujarat TMT Steel Co.",
        gstin: "24AAACW3775E1Z2",
        phone: "+91 98240 88991",
        email: "sales@gujarattmt.in",
        address: "Changodar Industrial Area, Ahmedabad",
        category: "Reinforcement Steel",
        createdAt,
      },
    ];
    for (const v of vendors) await tx.insert("vendors", v);

    // 4. BOQ Items
    const boqItems: BoqItem[] = [
      {
        id: "boq_cement_ahm",
        siteId: site1Id,
        itemCode: "MAT-CEM-53",
        category: "Civil Structure",
        materialName: "OPC 53 Grade Cement",
        unit: "Bags",
        approvedQty: 2500,
        approvedRate: 390,
        purchasedQty: 0,
        consumedQty: 1450,
        alertThresholdPct: 85,
        createdAt,
        updatedAt: createdAt,
      },
      {
        id: "boq_steel_ahm",
        siteId: site1Id,
        itemCode: "MAT-STL-FE550",
        category: "Reinforcement",
        materialName: "TMT Steel Bar Fe-550D",
        unit: "MT",
        approvedQty: 60,
        approvedRate: 62500,
        purchasedQty: 0,
        consumedQty: 56, // 93.3% -> triggers BOQ warning
        alertThresholdPct: 85,
        createdAt,
        updatedAt: createdAt,
      },
      {
        id: "boq_sand_ahm",
        siteId: site1Id,
        itemCode: "MAT-SND-RVR",
        category: "Masonry",
        materialName: "Washed River Sand",
        unit: "Cum",
        approvedQty: 300,
        approvedRate: 1450,
        purchasedQty: 320,
        consumedQty: 315, // > 300 -> triggers excess consumption alert
        alertThresholdPct: 90,
        createdAt,
        updatedAt: createdAt,
      },
      {
        id: "boq_cement_san",
        siteId: site2Id,
        itemCode: "MAT-CEM-PPC",
        category: "Industrial Flooring",
        materialName: "PPC Cement",
        unit: "Bags",
        approvedQty: 1800,
        approvedRate: 375,
        purchasedQty: 0,
        consumedQty: 620,
        alertThresholdPct: 85,
        createdAt,
        updatedAt: createdAt,
      },
    ];
    for (const b of boqItems) await tx.insert("boq_items", b);

    // 5. Initial Purchase Entry + 4-way Auto-Sync
    const calc1 = calculatePurchaseTotals(
      [
        {
          boqItemId: "boq_cement_ahm",
          materialCode: "MAT-CEM-53",
          materialName: "OPC 53 Grade Cement",
          unit: "Bags",
          qty: 1600,
          rate: 385,
          gstRatePct: 28,
        },
      ],
      "CGST_SGST",
    );
    const pur1: PurchaseEntry = {
      id: "pur_seed_01",
      siteId: site1Id,
      vendorId: "vnd_ambuja",
      vendorName: "Shree Ambica Cement Distributors",
      vendorGstin: "24AABCS1429B1Z5",
      invoiceNumber: "INV-2026-1041",
      invoiceDate: addDaysIso(today, -5),
      gstMode: "CGST_SGST",
      notes: "Batch 1 & 2 OPC 53 Cement delivered at Skyline Tower B",
      items: calc1.items,
      subtotal: calc1.subtotal,
      cgstTotal: calc1.cgstTotal,
      sgstTotal: calc1.sgstTotal,
      igstTotal: calc1.igstTotal,
      totalGst: calc1.totalGst,
      grandTotal: calc1.grandTotal,
      status: "SUBMITTED",
      syncedRegisters: false,
      createdBy: "usr_pur",
      createdAt,
    };
    await tx.insert("purchases", pur1);
    await postPurchaseWithinTx(tx, pur1.id, {
      userId: "usr_acc",
      userName: "Meera Shah (Accounts Head)",
    });

    const calc2 = calculatePurchaseTotals(
      [
        {
          boqItemId: "boq_steel_ahm",
          materialCode: "MAT-STL-FE550",
          materialName: "TMT Steel Bar Fe-550D",
          unit: "MT",
          qty: 58,
          rate: 61800,
          gstRatePct: 18,
        },
      ],
      "CGST_SGST",
    );
    const pur2: PurchaseEntry = {
      id: "pur_seed_02",
      siteId: site1Id,
      vendorId: "vnd_tata_steel",
      vendorName: "Gujarat TMT Steel Co.",
      vendorGstin: "24AAACW3775E1Z2",
      invoiceNumber: "GTMT-882",
      invoiceDate: addDaysIso(today, -2),
      gstMode: "CGST_SGST",
      notes: "12mm & 16mm Fe-550D bars for 6th Floor Slab",
      items: calc2.items,
      subtotal: calc2.subtotal,
      cgstTotal: calc2.cgstTotal,
      sgstTotal: calc2.sgstTotal,
      igstTotal: calc2.igstTotal,
      totalGst: calc2.totalGst,
      grandTotal: calc2.grandTotal,
      status: "SUBMITTED",
      syncedRegisters: false,
      createdBy: "usr_eng",
      createdAt,
    };
    await tx.insert("purchases", pur2);
    await postPurchaseWithinTx(tx, pur2.id, {
      userId: "usr_acc",
      userName: "Meera Shah (Accounts Head)",
    });

    // Pending Purchase awaiting approval in UI
    const calc3 = calculatePurchaseTotals(
      [
        {
          boqItemId: "boq_cement_san",
          materialCode: "MAT-CEM-PPC",
          materialName: "PPC Cement",
          unit: "Bags",
          qty: 700,
          rate: 370,
          gstRatePct: 28,
        },
      ],
      "CGST_SGST",
    );
    await tx.insert<PurchaseEntry>("purchases", {
      id: "pur_seed_pending",
      siteId: site2Id,
      vendorId: "vnd_ambuja",
      vendorName: "Shree Ambica Cement Distributors",
      vendorGstin: "24AABCS1429B1Z5",
      invoiceNumber: "INV-2026-1098",
      invoiceDate: today,
      gstMode: "CGST_SGST",
      notes: "Uploaded from Sanand site gate - pending Accounts verification",
      items: calc3.items,
      subtotal: calc3.subtotal,
      cgstTotal: calc3.cgstTotal,
      sgstTotal: calc3.sgstTotal,
      igstTotal: calc3.igstTotal,
      totalGst: calc3.totalGst,
      grandTotal: calc3.grandTotal,
      status: "SUBMITTED",
      syncedRegisters: false,
      createdBy: "usr_sup",
      createdAt,
    });

    // Initial consumption log for transparency
    await tx.insert<MaterialConsumptionEntry>("material_consumptions", {
      id: "cons_seed_01",
      siteId: site1Id,
      boqItemId: "boq_sand_ahm",
      materialCode: "MAT-SND-RVR",
      materialName: "Washed River Sand",
      unit: "Cum",
      qtyConsumed: 315,
      consumptionDate: addDaysIso(today, -1),
      workArea: "Plastering Wings A & B",
      recordedBy: "usr_eng",
      createdAt,
    });

    // 6. Contractors, Work Orders, Measurements & Sample Bill
    const contractor: Contractor = {
      id: "ctr_bharat_rcc",
      name: "Bharat RCC & Shuttering Works",
      trade: "RCC & Masonry",
      phone: "+91 98791 44500",
      pan: "AABFB7821K",
      gstin: "24AABFB7821K1ZV",
      defaultRetentionPct: 5,
      defaultTdsPct: 2,
      mobilizationAdvanceBalance: 150000,
      createdAt,
    };
    await tx.insert("contractors", contractor);

    const wo1: ContractorWorkOrder = {
      id: "wo_rcc_slab",
      siteId: site1Id,
      contractorId: contractor.id,
      itemCode: "BOQ-RCC-01",
      description: "M25 Grade RCC Slab Casting & Shuttering",
      unit: "Sq.ft",
      approvedRate: 145,
      retentionPct: 5,
      tdsPct: 2,
      advanceRecoveryPct: 10,
      createdAt,
    };
    const wo2: ContractorWorkOrder = {
      id: "wo_brickwork",
      siteId: site1Id,
      contractorId: contractor.id,
      itemCode: "BOQ-BRK-02",
      description: "AAC Block Masonry Work (200mm)",
      unit: "Sq.m",
      approvedRate: 980,
      retentionPct: 5,
      tdsPct: 2,
      advanceRecoveryPct: 10,
      createdAt,
    };
    await tx.insert("work_orders", wo1);
    await tx.insert("work_orders", wo2);

    const meas1: SiteMeasurement = {
      id: "meas_seed_01",
      siteId: site1Id,
      contractorId: contractor.id,
      workOrderId: wo1.id,
      measurementDate: addDaysIso(today, -3),
      locationDesc: "5th Floor Wing B Slab",
      length: 60,
      breadth: 45,
      height: 1,
      computedQty: 2700,
      unit: "Sq.ft",
      notes: "Checked by Jayesh Parmar post reinforcement inspection",
      status: "BILLED",
      billId: "bill_seed_01",
      submittedBy: "usr_eng",
      createdAt,
    };
    const meas2: SiteMeasurement = {
      id: "meas_seed_02",
      siteId: site1Id,
      contractorId: contractor.id,
      workOrderId: wo2.id,
      measurementDate: today,
      locationDesc: "4th Floor Wing A Partition Walls",
      length: 42,
      breadth: 3.1,
      height: 1,
      computedQty: 130.2,
      unit: "Sq.m",
      notes: "Ready for RA-02 Contractor Bill generation",
      status: "SUBMITTED",
      submittedBy: "usr_eng",
      createdAt,
    };
    await tx.insert("measurements", meas1);
    await tx.insert("measurements", meas2);

    const billCalc = calculateContractorBill({
      lines: [
        {
          measurementId: meas1.id,
          workOrderId: wo1.id,
          itemCode: wo1.itemCode,
          description: wo1.description,
          unit: wo1.unit,
          quantity: meas1.computedQty,
          approvedRate: wo1.approvedRate,
        },
      ],
      advanceBalance: 150000,
      advanceRecoveryPct: 10,
      retentionPct: 5,
      tdsPct: 2,
      otherDeductions: 0,
    });
    const bill1: ContractorBill = {
      id: "bill_seed_01",
      billNumber: "RA-2026-001",
      siteId: site1Id,
      contractorId: contractor.id,
      contractorName: contractor.name,
      periodStart: addDaysIso(today, -15),
      periodEnd: addDaysIso(today, -1),
      lines: billCalc.lines,
      grossAmount: billCalc.grossAmount,
      advanceDeduction: billCalc.advanceDeduction,
      securityDeposit: billCalc.securityDeposit,
      tdsDeduction: billCalc.tdsDeduction,
      otherDeductions: billCalc.otherDeductions,
      totalDeductions: billCalc.totalDeductions,
      netPayable: billCalc.netPayable,
      status: "APPROVED",
      createdBy: "usr_pm",
      approvedBy: "usr_acc",
      createdAt,
      approvedAt: createdAt,
    };
    await tx.insert("contractor_bills", bill1);

    // 7. Tenders & BG/EMD
    const tender1: Tender = {
      id: "ten_seed_01",
      tenderNo: "R&B-GUJ-2026-441",
      title: "Construction of District Hospital Annex Building",
      authority: "Gujarat Roads & Buildings Dept",
      location: "Vadodara, Gujarat",
      estimatedValue: 145000000,
      submissionDeadline: addDaysIso(today, 9),
      status: "PREPARATION",
      checklist: [
        {
          id: "chk_1",
          documentName: "Company Registration & PAN Card",
          required: true,
          uploadedFileId: "seed_doc_1",
          uploadedFileName: "company_pan_cert.pdf",
          verified: true,
          verifiedBy: "usr_ten",
          verifiedAt: createdAt,
        },
        {
          id: "chk_2",
          documentName: "GST Registration Certificate",
          required: true,
          uploadedFileId: "seed_doc_2",
          uploadedFileName: "gst_reg_2026.pdf",
          verified: true,
          verifiedBy: "usr_ten",
          verifiedAt: createdAt,
        },
        {
          id: "chk_3",
          documentName: "Last 3 Years Audited Balance Sheet",
          required: true,
          verified: false,
          remarks: "Awaiting CA UDIN stamp",
        },
        {
          id: "chk_4",
          documentName: "Bank Solvency Certificate (₹3 Cr)",
          required: true,
          verified: false,
        },
        {
          id: "chk_5",
          documentName: "EMD / Bid Security Receipt",
          required: true,
          uploadedFileId: "seed_doc_5",
          uploadedFileName: "emd_dd_receipt.pdf",
          verified: true,
          verifiedBy: "usr_ten",
          verifiedAt: createdAt,
        },
      ],
      createdBy: "usr_ten",
      createdAt,
      updatedAt: createdAt,
    };
    await tx.insert("tenders", tender1);

    const bgRecords: BgEmdRecord[] = [
      {
        id: "bg_seed_01",
        tenderId: tender1.id,
        tenderNo: tender1.tenderNo,
        instrumentType: "BG",
        instrumentNumber: "BG-HDFC-99412",
        bankName: "HDFC Bank - C.G. Road",
        amount: 2850000,
        issueDate: addDaysIso(today, -170),
        expiryDate: addDaysIso(today, 6), // Triggers CRITICAL_7D reminder
        claimExpiryDate: addDaysIso(today, 36),
        status: "ACTIVE",
        createdAt,
      },
      {
        id: "emd_seed_02",
        tenderId: tender1.id,
        tenderNo: tender1.tenderNo,
        instrumentType: "EMD",
        instrumentNumber: "EMD-SBI-44109",
        bankName: "State Bank of India",
        amount: 725000,
        issueDate: addDaysIso(today, -45),
        expiryDate: addDaysIso(today, 22), // Triggers UPCOMING_30D reminder
        status: "ACTIVE",
        createdAt,
      },
    ];
    for (const bg of bgRecords) await tx.insert("bg_emd", bg);

    // 8. Staff Attendance (Today + Yesterday)
    const evalYesterday = evaluateAttendanceStatus(9.5);
    await tx.insert<StaffAttendance>("staff_attendance", {
      id: "att_seed_01",
      userId: "usr_eng",
      userName: "Jayesh Parmar (Site Engineer)",
      employeeCode: "EMP-005",
      siteId: site1Id,
      siteName: "Skyline Residency Tower B",
      attendanceDate: addDaysIso(today, -1),
      punchInAt: `${addDaysIso(today, -1)}T08:45:00.000Z`,
      punchOutAt: `${addDaysIso(today, -1)}T18:15:00.000Z`,
      punchInLat: 23.1126,
      punchInLng: 72.5412,
      punchOutLat: 23.1125,
      punchOutLng: 72.541,
      distanceFromSiteMeters: 15,
      withinGeofence: true,
      workedHours: evalYesterday.workedHours,
      overtimeHours: evalYesterday.overtimeHours,
      status: evalYesterday.status,
      notes: "Completed slab reinforcement check",
    });

    // 9. Labour Attendance & DPR
    const labourSeed: LabourAttendanceRecord[] = [
      {
        id: newId("lab"),
        siteId: site1Id,
        contractorId: contractor.id,
        attendanceDate: today,
        workerName: "Rameshbhai Nayak",
        category: "MASON",
        shift: "FULL_DAY",
        overtimeHours: 1,
        dailyWage: 850,
        totalWage: 956.25,
        markedBy: "usr_sup",
        createdAt,
      },
      {
        id: newId("lab"),
        siteId: site1Id,
        contractorId: contractor.id,
        attendanceDate: today,
        workerName: "Suresh Thakor",
        category: "MASON",
        shift: "FULL_DAY",
        overtimeHours: 0,
        dailyWage: 850,
        totalWage: 850,
        markedBy: "usr_sup",
        createdAt,
      },
      {
        id: newId("lab"),
        siteId: site1Id,
        contractorId: contractor.id,
        attendanceDate: today,
        workerName: "Kalu Rathwa",
        category: "HELPER",
        shift: "FULL_DAY",
        overtimeHours: 0,
        dailyWage: 550,
        totalWage: 550,
        markedBy: "usr_sup",
        createdAt,
      },
      {
        id: newId("lab"),
        siteId: site1Id,
        contractorId: contractor.id,
        attendanceDate: today,
        workerName: "Dinesh Vaghela",
        category: "BAR_BENDER",
        shift: "HALF_DAY",
        overtimeHours: 0,
        dailyWage: 800,
        totalWage: 400,
        markedBy: "usr_sup",
        createdAt,
      },
    ];
    for (const l of labourSeed) await tx.insert("labour_attendance", l);

    const dpr1: DprReport = {
      id: "dpr_seed_01",
      siteId: site1Id,
      siteName: "Skyline Residency Tower B",
      reportDate: addDaysIso(today, -1),
      weather: "CLEAR",
      workSummary:
        "6th floor shuttering centering completed 85%. Wing A brick work up to sill level.",
      activities: [
        {
          activityName: "Slab Shuttering & Prop Alignment",
          locationArea: "6th Floor Wing B",
          quantityDone: 1850,
          unit: "Sq.ft",
          progressPct: 85,
        },
        {
          activityName: "AAC Block Masonry",
          locationArea: "4th Floor Wing A",
          quantityDone: 65,
          unit: "Sq.m",
          progressPct: 70,
        },
      ],
      labourSummary: { MASON: 12, HELPER: 18, BAR_BENDER: 6, CARPENTER: 8 },
      totalLabourCount: 44,
      materialsUsed: [
        {
          boqItemId: "boq_cement_ahm",
          materialName: "OPC 53 Grade Cement",
          qty: 120,
          unit: "Bags",
        },
      ],
      machineryUsed: ["Concrete Mixer #1", "Bar Bending Machine", "Tower Hoist"],
      hindrances: "None",
      photoFileIds: [],
      status: "APPROVED",
      reviewRemarks: "Verified by PM Rohan Desai",
      submittedBy: "usr_eng",
      submittedByName: "Jayesh Parmar (Site Engineer)",
      reviewedBy: "usr_pm",
      createdAt,
      reviewedAt: createdAt,
    };
    await tx.insert("dpr_reports", dpr1);
  });

  // Trigger Phase 2 rule-based checks on seeded data so initial alerts appear immediately!
  await runAutomationChecks(
    store,
    { userId: "usr_admin", userName: "System Initializer" },
    today,
  );

  return true;
}
