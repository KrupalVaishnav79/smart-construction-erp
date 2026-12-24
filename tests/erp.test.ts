import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  calculateBoqMetrics,
  calculateContractorBill,
  calculateHaversineDistanceMeters,
  calculateMeasurementQty,
  calculatePurchaseTotals,
  evaluateAttendanceStatus,
  evaluateBgEmdExpiry,
} from "@erp/shared";
import { loadConfig } from "../apps/api/src/config.js";
import { createStore, type ErpStore } from "../apps/api/src/db/store.js";
import { seedInitialDataIfEmpty } from "../apps/api/src/services/seedService.js";
import { createApp } from "../apps/api/src/app.js";

describe("Deterministic ERP Calculation Engines (Zero AI)", () => {
  it("calculates CGST+SGST and IGST purchase totals accurately", () => {
    const cgst = calculatePurchaseTotals(
      [
        {
          materialCode: "MAT-1",
          materialName: "Cement",
          unit: "Bags",
          qty: 100,
          rate: 380,
          gstRatePct: 28,
        },
      ],
      "CGST_SGST",
    );
    expect(cgst.subtotal).toBe(38000);
    expect(cgst.cgstTotal).toBe(5320);
    expect(cgst.sgstTotal).toBe(5320);
    expect(cgst.igstTotal).toBe(0);
    expect(cgst.grandTotal).toBe(48640);

    const igst = calculatePurchaseTotals(
      [
        {
          materialCode: "MAT-2",
          materialName: "Steel",
          unit: "MT",
          qty: 2,
          rate: 60000,
          gstRatePct: 18,
        },
      ],
      "IGST",
    );
    expect(igst.igstTotal).toBe(21600);
    expect(igst.grandTotal).toBe(141600);
  });

  it("calculates contractor bill deductions and caps advance recovery", () => {
    const qty = calculateMeasurementQty({ length: 10, breadth: 5, height: 2 });
    expect(qty).toBe(100);

    const bill = calculateContractorBill({
      lines: [
        {
          measurementId: "m1",
          workOrderId: "w1",
          itemCode: "RCC-1",
          description: "Slab",
          unit: "Cum",
          quantity: qty,
          approvedRate: 1000,
        },
      ],
      advanceBalance: 5000,
      advanceRecoveryPct: 10, // 10,000 raw -> capped to 5,000
      retentionPct: 5, // 5,000
      tdsPct: 2, // 2,000
      otherDeductions: 1000,
    });

    expect(bill.grossAmount).toBe(100000);
    expect(bill.advanceDeduction).toBe(5000);
    expect(bill.securityDeposit).toBe(5000);
    expect(bill.tdsDeduction).toBe(2000);
    expect(bill.totalDeductions).toBe(13000);
    expect(bill.netPayable).toBe(87000);
  });

  it("evaluates BOQ excess, GPS distance, attendance status, and BG expiry", () => {
    expect(
      calculateBoqMetrics({
        approvedQty: 100,
        purchasedQty: 120,
        consumedQty: 110,
        alertThresholdPct: 90,
      }).status,
    ).toBe("EXCEEDED");

    expect(
      calculateHaversineDistanceMeters(23.1125, 72.5411, 23.1126, 72.5412),
    ).toBeLessThan(50);

    expect(evaluateAttendanceStatus(9.5)).toEqual({
      status: "PRESENT",
      workedHours: 9.5,
      overtimeHours: 1.5,
    });
    expect(evaluateAttendanceStatus(5)).toEqual({
      status: "HALF_DAY",
      workedHours: 5,
      overtimeHours: 0,
    });
    expect(evaluateAttendanceStatus(2.5)).toEqual({
      status: "ABSENT",
      workedHours: 2.5,
      overtimeHours: 0,
    });

    expect(
      evaluateBgEmdExpiry(
        { expiryDate: "2026-12-28", status: "ACTIVE" },
        "2026-12-22",
      ).expiryAlertLevel,
    ).toBe("CRITICAL_7D");
  });
});

describe("Full Construction ERP API Integration (All 6 Modules + RBAC)", () => {
  let tmpDir: string;
  let store: ErpStore;
  let app: ReturnType<typeof createApp>;
  let adminToken = "";
  let engineerToken = "";
  let accountsToken = "";

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "erp-test-"));
    const config = loadConfig({
      isLocalMode: true,
      sqlitePath: path.join(tmpDir, "test.sqlite"),
      uploadDir: path.join(tmpDir, "uploads"),
      jwtSecret: "test-secret-key-for-erp-integration-suite",
      aiEnabled: false,
    });
    store = await createStore({ sqlitePath: config.sqlitePath });
    await seedInitialDataIfEmpty(store);
    app = createApp(store, config);

    const login = async (email: string) => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({ email, password: "Construction@2026" });
      expect(res.status).toBe(200);
      return res.body.token as string;
    };

    adminToken = await login("admin@constructionerp.in");
    engineerToken = await login("engineer@constructionerp.in");
    accountsToken = await login("accounts@constructionerp.in");
  });

  afterAll(async () => {
    await store.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("enforces auth, RBAC permissions, and zero external APIs", async () => {
    const unauth = await request(app).get("/api/dashboard");
    expect(unauth.status).toBe(401);

    // Site Engineer cannot approve purchases or read accounts ledger
    const engLedger = await request(app)
      .get("/api/accounts/ledger")
      .set("Authorization", `Bearer ${engineerToken}`);
    expect(engLedger.status).toBe(403);

    const sys = await request(app)
      .get("/api/system/status")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(sys.status).toBe(200);
    expect(sys.body.databaseMode).toBe("sqlite");
    expect(sys.body.externalApisUsed).toEqual({
      gstApi: false,
      eWayBillApi: false,
      bankApi: false,
      smsOrWhatsappApi: false,
    });
    expect(sys.body.phase3Ai.aiEnabled).toBe(false);
  });

  it("Module 1: Single purchase entry uploads file & atomically updates 4 registers", async () => {
    const uploadRes = await request(app)
      .post("/api/files/upload")
      .set("Authorization", `Bearer ${engineerToken}`)
      .send({
        fileName: "cement_challan.txt",
        mimeType: "text/plain",
        base64Data: Buffer.from("Sample Invoice PDF/Text Content").toString("base64"),
      });
    expect(uploadRes.status).toBe(201);

    // Site Engineer submits purchase (autoPost ignored because engineer lacks purchase:approve)
    const createRes = await request(app)
      .post("/api/purchases")
      .set("Authorization", `Bearer ${engineerToken}`)
      .send({
        siteId: "site_ahm_skyline",
        vendorId: "vnd_ambuja",
        invoiceNumber: "INV-TEST-9001",
        invoiceDate: "2026-12-22",
        gstMode: "CGST_SGST",
        invoiceFileId: uploadRes.body.file.id,
        invoiceFileName: uploadRes.body.file.fileName,
        autoPost: true,
        items: [
          {
            boqItemId: "boq_cement_ahm",
            materialCode: "MAT-CEM-53",
            materialName: "OPC 53 Grade Cement",
            unit: "Bags",
            qty: 200,
            rate: 380,
            gstRatePct: 28,
          },
        ],
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.purchase.status).toBe("SUBMITTED");
    expect(createRes.body.purchase.syncedRegisters).toBe(false);

    // Accounts posts it -> 4 registers update atomically
    const postRes = await request(app)
      .post(`/api/purchases/${createRes.body.purchase.id}/post`)
      .set("Authorization", `Bearer ${accountsToken}`);
    expect(postRes.status).toBe(200);
    expect(postRes.body.purchase.status).toBe("POSTED");
    expect(postRes.body.purchase.syncedRegisters).toBe(true);

    // Idempotency: posting again must fail 409
    const doublePost = await request(app)
      .post(`/api/purchases/${createRes.body.purchase.id}/post`)
      .set("Authorization", `Bearer ${accountsToken}`);
    expect(doublePost.status).toBe(409);

    // Verify all 4 registers
    const [preg, gst, inv, led] = await Promise.all([
      request(app)
        .get("/api/registers/purchase?siteId=site_ahm_skyline")
        .set("Authorization", `Bearer ${accountsToken}`),
      request(app)
        .get("/api/registers/gst?siteId=site_ahm_skyline")
        .set("Authorization", `Bearer ${accountsToken}`),
      request(app)
        .get("/api/inventory?siteId=site_ahm_skyline")
        .set("Authorization", `Bearer ${accountsToken}`),
      request(app)
        .get("/api/accounts/ledger?siteId=site_ahm_skyline")
        .set("Authorization", `Bearer ${accountsToken}`),
    ]);

    expect(
      preg.body.records.some((r: { invoiceNumber: string }) => r.invoiceNumber === "INV-TEST-9001"),
    ).toBe(true);
    expect(
      gst.body.records.some((r: { invoiceNumber: string }) => r.invoiceNumber === "INV-TEST-9001"),
    ).toBe(true);
    const cementStock = inv.body.stock.find(
      (s: { materialCode: string }) => s.materialCode === "MAT-CEM-53",
    );
    expect(cementStock.totalPurchasedQty).toBe(1800); // 1600 seeded + 200 new
    expect(led.body.totals.isBalanced).toBe(true);
  });

  it("Module 2: Site measurement -> auto BOQ rate lookup -> contractor bill", async () => {
    const measRes = await request(app)
      .post("/api/measurements")
      .set("Authorization", `Bearer ${engineerToken}`)
      .send({
        siteId: "site_ahm_skyline",
        contractorId: "ctr_bharat_rcc",
        workOrderId: "wo_rcc_slab",
        locationDesc: "7th Floor Lift Lobby Slab",
        length: 20,
        breadth: 10,
        height: 1,
      });
    expect(measRes.status).toBe(201);
    expect(measRes.body.measurement.computedQty).toBe(200);

    const billRes = await request(app)
      .post("/api/bills/generate")
      .set("Authorization", `Bearer ${accountsToken}`)
      .send({
        siteId: "site_ahm_skyline",
        contractorId: "ctr_bharat_rcc",
        measurementIds: [measRes.body.measurement.id],
        periodStart: "2026-12-01",
        periodEnd: "2026-12-22",
        otherDeductions: 500,
      });
    expect(billRes.status).toBe(201);
    // 200 * 145 = 29,000 gross
    expect(billRes.body.bill.grossAmount).toBe(29000);
    expect(billRes.body.bill.advanceDeduction).toBe(2900); // 10%
    expect(billRes.body.bill.securityDeposit).toBe(1450); // 5%
    expect(billRes.body.bill.tdsDeduction).toBe(580); // 2%
    expect(billRes.body.bill.netPayable).toBe(23570);

    // Ledger remains balanced after contractor bill
    const led = await request(app)
      .get("/api/accounts/ledger")
      .set("Authorization", `Bearer ${accountsToken}`);
    expect(led.body.totals.isBalanced).toBe(true);
  });

  it("Module 3: BOQ consumption triggers excess alert when exceeding approved quantity", async () => {
    const res = await request(app)
      .post("/api/boq/consume")
      .set("Authorization", `Bearer ${engineerToken}`)
      .send({
        siteId: "site_ahm_skyline",
        boqItemId: "boq_steel_ahm", // approved: 60, already consumed: 56
        qtyConsumed: 8, // total = 64 -> EXCEEDED!
        workArea: "7th Floor Columns",
      });
    expect(res.status).toBe(201);
    expect(res.body.metrics.status).toBe("EXCEEDED");
    expect(res.body.metrics.remainingBoqBalance).toBe(-4);

    const notifs = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(
      notifs.body.notifications.some(
        (n: { module: string; severity: string }) =>
          n.module === "BOQ" && n.severity === "CRITICAL",
      ),
    ).toBe(true);
  });

  it("Module 4: Tender checklist detects missing documents and verifies upload", async () => {
    const listBefore = await request(app)
      .get("/api/tenders")
      .set("Authorization", `Bearer ${adminToken}`);
    const t0 = listBefore.body.tenders[0];
    expect(t0.checklistSummary.isReady).toBe(false);
    expect(t0.checklistSummary.missingItems.length).toBeGreaterThan(0);

    const missingId = t0.checklistSummary.missingItems[0].id;
    const verifyRes = await request(app)
      .post(`/api/tenders/${t0.id}/checklist/${missingId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        uploadedFileId: "file_mock_ca",
        uploadedFileName: "audited_bs.pdf",
        verified: true,
      });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.tender.checklistSummary.verifiedCount).toBe(
      t0.checklistSummary.verifiedCount + 1,
    );
  });

  it("Module 5: GPS Attendance punch-in, working-hour ping, and auto overtime on punch-out", async () => {
    const punchInAt = "2026-12-22T03:30:00.000Z";
    const punchOutAt = "2026-12-22T13:30:00.000Z"; // 10 hours -> PRESENT + 2h OT

    const inRes = await request(app)
      .post("/api/attendance/punch-in")
      .set("Authorization", `Bearer ${engineerToken}`)
      .send({
        siteId: "site_ahm_skyline",
        latitude: 23.1125,
        longitude: 72.5411,
        punchInAt,
      });
    expect(inRes.status).toBe(201);
    expect(inRes.body.attendance.withinGeofence).toBe(true);
    expect(inRes.body.attendance.status).toBe("CHECKED_IN");

    const pingRes = await request(app)
      .post("/api/attendance/location-ping")
      .set("Authorization", `Bearer ${engineerToken}`)
      .send({
        attendanceId: inRes.body.attendance.id,
        latitude: 23.1128,
        longitude: 72.5413,
      });
    expect(pingRes.status).toBe(201);

    const outRes = await request(app)
      .post("/api/attendance/punch-out")
      .set("Authorization", `Bearer ${engineerToken}`)
      .send({
        attendanceId: inRes.body.attendance.id,
        latitude: 23.1125,
        longitude: 72.5411,
        punchOutAt,
      });
    expect(outRes.status).toBe(200);
    expect(outRes.body.attendance.status).toBe("PRESENT");
    expect(outRes.body.attendance.workedHours).toBe(10);
    expect(outRes.body.attendance.overtimeHours).toBe(2);

    // Location tracking stops after punch-out
    const postOutPing = await request(app)
      .post("/api/attendance/location-ping")
      .set("Authorization", `Bearer ${engineerToken}`)
      .send({
        attendanceId: inRes.body.attendance.id,
        latitude: 23.1128,
        longitude: 72.5413,
      });
    expect(postOutPing.status).toBe(409);
  });

  it("Module 6: Labour attendance + DPR submission visible at HO and approvable", async () => {
    const labRes = await request(app)
      .post("/api/labour/mark")
      .set("Authorization", `Bearer ${engineerToken}`)
      .send({
        siteId: "site_ahm_skyline",
        entries: [
          {
            workerName: "Bhavesh Patni",
            category: "CARPENTER",
            shift: "FULL_DAY",
            overtimeHours: 2,
            dailyWage: 800,
          },
        ],
      });
    expect(labRes.status).toBe(201);
    expect(labRes.body.records[0].totalWage).toBe(1000);

    const dprRes = await request(app)
      .post("/api/dprs")
      .set("Authorization", `Bearer ${engineerToken}`)
      .send({
        siteId: "site_ahm_skyline",
        weather: "CLEAR",
        workSummary: "Completed 7th floor column shuttering and vertical checks.",
        activities: [
          {
            activityName: "Column Shuttering",
            locationArea: "7th Floor",
            quantityDone: 16,
            unit: "Nos",
            progressPct: 100,
          },
        ],
      });
    expect(dprRes.status).toBe(201);
    expect(dprRes.body.dpr.status).toBe("SUBMITTED");
    expect(dprRes.body.dpr.totalLabourCount).toBeGreaterThan(0);

    const approveRes = await request(app)
      .post(`/api/dprs/${dprRes.body.dpr.id}/review`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "APPROVED", remarks: "Good progress" });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.dpr.status).toBe("APPROVED");
  });

  it("Enterprise Governance: Dynamic Role Master, User Management, Site Master & CSV Exports", async () => {
    // 1. Create custom role STORE_KEEPER
    const roleRes = await request(app)
      .post("/api/roles")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        code: "STORE_KEEPER",
        name: "Site Storekeeper",
        description: "Manages site inventory and material issues",
        permissions: ["sites:read", "inventory:read", "inventory:consume"],
      });
    expect(roleRes.status).toBe(201);
    const customRoleId = roleRes.body.role.id as string;

    // 2. Create user assigned to STORE_KEEPER
    const userRes = await request(app)
      .post("/api/auth/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        employeeCode: "EMP-099",
        name: "Vikram Solanki",
        email: "store@constructionerp.in",
        phone: "+91 98250 99099",
        department: "Stores",
        designation: "Storekeeper",
        password: "StoreUser@2026",
        role: "STORE_KEEPER",
        assignedSiteIds: ["site_ahm_skyline"],
      });
    expect(userRes.status).toBe(201);
    const storeUserId = userRes.body.user.id as string;

    const storeLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "store@constructionerp.in", password: "StoreUser@2026" });
    expect(storeLogin.status).toBe(200);
    expect(storeLogin.body.user.permissions).toContain("inventory:consume");
    const storeToken = storeLogin.body.token as string;

    // Storekeeper cannot read accounts ledger before permission granted
    const denied = await request(app)
      .get("/api/accounts/ledger")
      .set("Authorization", `Bearer ${storeToken}`);
    expect(denied.status).toBe(403);

    // 3. Grant boq:read dynamically via Role Master PATCH -> storekeeper inherits immediately
    const patchRole = await request(app)
      .patch(`/api/roles/${customRoleId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        permissions: ["sites:read", "inventory:read", "inventory:consume", "boq:read"],
      });
    expect(patchRole.status).toBe(200);

    const boqAllowed = await request(app)
      .get("/api/boq?siteId=site_ahm_skyline")
      .set("Authorization", `Bearer ${storeToken}`);
    expect(boqAllowed.status).toBe(200);

    // 4. Suspend user -> active token rejected immediately
    await request(app)
      .patch(`/api/auth/users/${storeUserId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ active: false });

    const blocked = await request(app)
      .get("/api/boq?siteId=site_ahm_skyline")
      .set("Authorization", `Bearer ${storeToken}`);
    expect(blocked.status).toBe(401);

    // 5. CSV exports & audit logs
    const [prCsv, gstCsv, ledCsv, auditRes] = await Promise.all([
      request(app)
        .get("/api/registers/purchase?format=csv")
        .set("Authorization", `Bearer ${adminToken}`),
      request(app)
        .get("/api/registers/gst?format=csv")
        .set("Authorization", `Bearer ${adminToken}`),
      request(app)
        .get("/api/accounts/ledger?format=csv")
        .set("Authorization", `Bearer ${adminToken}`),
      request(app)
        .get("/api/audit-logs?module=ROLE_MASTER")
        .set("Authorization", `Bearer ${adminToken}`),
    ]);
    expect(prCsv.status).toBe(200);
    expect(gstCsv.status).toBe(200);
    expect(ledCsv.status).toBe(200);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.logs.length).toBeGreaterThan(0);
  });

  it("Full Edit & Delete CRUD across Purchases, Measurements, BOQ, Tenders, Labour & Manual Attendance", async () => {
    // 1. Create, Edit & Delete unposted Purchase
    const draftPur = await request(app)
      .post("/api/purchases")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        siteId: "site_ahm_skyline",
        vendorId: "vnd_ambuja",
        invoiceNumber: "INV-EDIT-01",
        invoiceDate: "2026-12-24",
        gstMode: "CGST_SGST",
        autoPost: false,
        items: [
          {
            materialCode: "MAT-CEM-53",
            materialName: "OPC 53 Grade Cement",
            unit: "Bags",
            qty: 10,
            rate: 380,
            gstRatePct: 28,
          },
        ],
      });
    expect(draftPur.status).toBe(201);
    const editPur = await request(app)
      .patch(`/api/purchases/${draftPur.body.purchase.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ invoiceNumber: "INV-EDIT-02" });
    expect(editPur.status).toBe(200);
    expect(editPur.body.purchase.invoiceNumber).toBe("INV-EDIT-02");
    const delPur = await request(app)
      .delete(`/api/purchases/${draftPur.body.purchase.id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(delPur.status).toBe(200);

    // 2. Edit & Delete unbilled Measurement
    const mRes = await request(app)
      .post("/api/measurements")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        siteId: "site_ahm_skyline",
        contractorId: "ctr_bharat_rcc",
        workOrderId: "wo_rcc_slab",
        locationDesc: "Temp Staircase",
        length: 5,
        breadth: 4,
        height: 1,
      });
    expect(mRes.status).toBe(201);
    const mEdit = await request(app)
      .patch(`/api/measurements/${mRes.body.measurement.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ length: 10, breadth: 4, height: 1 });
    expect(mEdit.status).toBe(200);
    expect(mEdit.body.measurement.computedQty).toBe(40);
    const mDel = await request(app)
      .delete(`/api/measurements/${mRes.body.measurement.id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(mDel.status).toBe(200);

    // 3. Manual HR Attendance + Delete
    const manAtt = await request(app)
      .post("/api/attendance/manual")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        userId: "usr_sup",
        siteId: "site_ahm_skyline",
        attendanceDate: "2026-12-24",
        workedHours: 9,
      });
    expect(manAtt.status).toBe(201);
    expect(manAtt.body.attendance.overtimeHours).toBe(1);
    const delAtt = await request(app)
      .delete(`/api/attendance/${manAtt.body.attendance.id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(delAtt.status).toBe(200);

    // 4. Edit & Delete Labour Entry
    const labAdd = await request(app)
      .post("/api/labour/mark")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        siteId: "site_ahm_skyline",
        entries: [
          {
            workerName: "Kishan Mali",
            category: "HELPER",
            shift: "FULL_DAY",
            overtimeHours: 0,
            dailyWage: 500,
          },
        ],
      });
    expect(labAdd.status).toBe(201);
    const labEdit = await request(app)
      .patch(`/api/labour/${labAdd.body.records[0].id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ shift: "HALF_DAY" });
    expect(labEdit.status).toBe(200);
    expect(labEdit.body.record.totalWage).toBe(250);
    const labDel = await request(app)
      .delete(`/api/labour/${labAdd.body.records[0].id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(labDel.status).toBe(200);
  });

  it("Master Tables Hub: CRUD APIs and /api/masters/all bundle", async () => {
    const bundleRes = await request(app)
      .get("/api/masters/all")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(bundleRes.status).toBe(200);
    expect(bundleRes.body.units.length).toBeGreaterThanOrEqual(5);
    expect(bundleRes.body.materials.length).toBeGreaterThanOrEqual(5);
    expect(bundleRes.body.trades.length).toBeGreaterThanOrEqual(5);
    expect(bundleRes.body.workers.length).toBeGreaterThanOrEqual(4);
    expect(bundleRes.body.machinery.length).toBeGreaterThanOrEqual(4);
    expect(bundleRes.body.activities.length).toBeGreaterThanOrEqual(4);

    // Create + Patch + Delete Material Master
    const matAdd = await request(app)
      .post("/api/masters/materials")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        materialCode: "MAT-RMC-30",
        name: "Ready Mix Concrete M30",
        category: "Concrete",
        unit: "Cum",
        defaultRate: 5200,
        gstRatePct: 18,
        hsnCode: "38245010",
      });
    expect(matAdd.status).toBe(201);
    const matId = matAdd.body.material.id;

    const matPatch = await request(app)
      .patch(`/api/masters/materials/${matId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ defaultRate: 5450 });
    expect(matPatch.status).toBe(200);
    expect(matPatch.body.material.defaultRate).toBe(5450);

    // Create Unit Master & Trade Master & Worker Master
    const uAdd = await request(app)
      .post("/api/masters/units")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ code: "Rmt", name: "Running Meter" });
    expect(uAdd.status).toBe(201);

    const tAdd = await request(app)
      .post("/api/masters/trades")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        code: "TILE_FITTER",
        name: "Ceramic Tile Fitter",
        defaultDailyWage: 900,
        overtimeMultiplier: 1.5,
      });
    expect(tAdd.status).toBe(201);

    const wAdd = await request(app)
      .post("/api/masters/workers")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        workerCode: "WRK-901",
        name: "Babu Parmar",
        tradeCode: "TILE_FITTER",
        contractorId: "ctr_bharat_rcc",
        siteId: "site_ahm_skyline",
        phone: "+91 99999 88888",
        dailyWage: 900,
      });
    expect(wAdd.status).toBe(201);

    const matDel = await request(app)
      .delete(`/api/masters/materials/${matId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(matDel.status).toBe(200);
  });

  it("Company Settings & Branding: public letterhead, RBAC, logo & GST update", async () => {
    const pubBefore = await request(app).get("/api/settings/public");
    expect(pubBefore.status).toBe(200);
    expect(pubBefore.body.branding.companyName).toBeTruthy();
    expect(pubBefore.body.branding.accountNumber).toBeUndefined();

    // Site Engineer cannot overwrite company-wide settings
    const engForbidden = await request(app)
      .put("/api/settings")
      .set("Authorization", `Bearer ${engineerToken}`)
      .send({
        companyName: "Unauthorized Corp",
        shortName: "Unauth",
      });
    expect(engForbidden.status).toBe(403);

    // Admin updates company details & logo
    const upd = await request(app)
      .put("/api/settings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        companyName: "Vaishnav Infra Projects Pvt. Ltd.",
        shortName: "Vaishnav Infra ERP",
        tagline: "Heavy Civil & Urban Infrastructure",
        certificationBadge: "ISO 9001 & 14001 Certified",
        logoDataUrl: "data:image/png;base64,iVBORw0KGgo=",
        gstin: "24AABCV1234K1Z1",
        pan: "AABCV1234K",
        cin: "U45200GJ2024PTC123456",
        pfNumber: "GJ/AHD/999111",
        registeredAddress: "SG Highway, Bodakdev",
        city: "Ahmedabad",
        state: "Gujarat",
        pincode: "380054",
        phone: "+91 79 2600 9900",
        email: "info@vaishnavinfra.in",
        website: "https://vaishnavinfra.in",
        bankName: "ICICI Bank",
        accountNumber: "002405009911",
        ifscCode: "ICIC0000024",
        branchName: "Bodakdev",
        defaultGstMode: "CGST_SGST",
        defaultRetentionPct: 5,
        defaultTdsPct: 2,
        defaultAlertThresholdPct: 90,
        documentFooterNote: "Generated by Vaishnav Infra ERP",
        authorizedSignatoryLabel: "Director Signature",
      });
    expect(upd.status).toBe(200);
    expect(upd.body.settings.companyName).toBe("Vaishnav Infra Projects Pvt. Ltd.");
    expect(upd.body.settings.logoDataUrl).toBe("data:image/png;base64,iVBORw0KGgo=");

    const pubAfter = await request(app).get("/api/settings/public");
    expect(pubAfter.status).toBe(200);
    expect(pubAfter.body.branding.companyName).toBe("Vaishnav Infra Projects Pvt. Ltd.");
    expect(pubAfter.body.branding.shortName).toBe("Vaishnav Infra ERP");
    expect(pubAfter.body.branding.logoDataUrl).toBe("data:image/png;base64,iVBORw0KGgo=");
  });
});
