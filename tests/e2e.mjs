import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "erp-e2e-"));
const port = 4399;
const baseUrl = `http://127.0.0.1:${port}`;

const serverProc = spawn("node", ["apps/api/dist/server.js", "--local"], {
  env: {
    ...process.env,
    PORT: String(port),
    SQLITE_PATH: path.join(tmpDir, "e2e.sqlite"),
    UPLOAD_DIR: path.join(tmpDir, "uploads"),
  },
  stdio: ["ignore", "pipe", "pipe"],
});

async function waitForHealth() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`${baseUrl}/api/healthz`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Server failed to start within timeout");
}

async function run() {
  try {
    await waitForHealth();

    const candidatePaths = [
      process.env.CHROMIUM_PATH,
      "/usr/bin/google-chrome",
      "/opt/ms-playwright/chromium-1255/chrome-linux64/chrome",
      "/usr/bin/chromium",
    ].filter(Boolean);
    const executablePath = candidatePaths.find((p) => fs.existsSync(p));
    const browser = await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
    });
    const page = await browser.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Sign In to ERP Portal" }).click();

    await page.getByText("Head Office Executive Command Center").waitFor({ timeout: 10000 });
    await page.getByText("Site-wise Material Spend & Contractor Billing").waitFor({ timeout: 5000 });

    // Verify Top Quick Add bar & Dashboard Quick Add shortcuts exist
    await page.getByRole("button", { name: /Quick Add/i }).waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: /\+ Purchase Invoice/i }).click();
    await page.getByPlaceholder("INV-2026-2055").fill("INV-E2E-888");
    await page.getByRole("button", { name: /Submit Purchase Entry/i }).click();
    await page.getByText(/INV-E2E-888/).first().waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: /Accounts Ledger & Payables/i }).click();
    await page.getByText("Double-Entry Balanced ✓").waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: /Purchase Register/i }).click();
    await page.getByText(/INV-E2E-888/).first().waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: /GST ITC Register/i }).click();
    await page.getByText("Total Internal ITC:").waitFor({ timeout: 5000 });

    // Role Master & Matrix + Independent Sidebar Scroll Lock check
    await page.getByRole("button", { name: /Role Master & Matrix/i }).click();
    await page.getByText("Role Master & Dynamic Permission Matrix").waitFor({ timeout: 5000 });
    const scrollCheck = await page.evaluate(() => {
      const main = document.querySelector("main");
      const aside = document.querySelector("aside");
      const beforeTop = aside ? aside.getBoundingClientRect().top : -1;
      if (main) main.scrollTop = 400;
      const afterTop = aside ? aside.getBoundingClientRect().top : -1;
      return { beforeTop, afterTop, windowScrollY: window.scrollY };
    });
    if (scrollCheck.beforeTop !== 0 || scrollCheck.afterTop !== 0 || scrollCheck.windowScrollY !== 0) {
      throw new Error(`Sidebar scrolled unexpectedly: ${JSON.stringify(scrollCheck)}`);
    }

    await page.getByRole("button", { name: /Create Custom Role/i }).click();
    await page.getByPlaceholder("e.g. STORE_KEEPER").fill("QA_INSPECTOR");
    await page.getByPlaceholder("e.g. Site Storekeeper").fill("Quality Inspector");
    await page
      .getByPlaceholder("Manages inward challans, site inventory, and material issue logs")
      .fill("Checks site concrete cubes and DPR quality");
    await page.getByRole("button", { name: /^Create Role$/i }).click();
    await page.getByText("QA_INSPECTOR").first().waitFor({ timeout: 5000 });

    // User Management
    await page.getByRole("button", { name: /User Management/i }).click();
    await page.getByText("User Management & Site Access Control").waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: /Onboard Staff User/i }).click();
    await page.getByPlaceholder("EMP-012").fill("EMP-090");
    await page.getByPlaceholder("Rajesh Chauhan").fill("Nilesh Patel");
    await page.getByPlaceholder("rajesh@constructionerp.in").fill("nilesh@constructionerp.in");
    await page.getByRole("button", { name: /Create Staff Account/i }).click();
    await page.getByText("Nilesh Patel", { exact: true }).waitFor({ timeout: 5000 });

    // Project & Site Master
    await page.getByRole("button", { name: /Project & Site Master/i }).click();
    await page.getByText("Project & Site Master (Geofence & Budget Configuration)").waitFor({
      timeout: 5000,
    });

    // Direct Sidebar Master Tables (Material Master + Labour Trade Master — zero internal sub-tabs)
    await page.getByRole("button", { name: /^Material Master$/i }).click();
    await page.getByText("OPC 53 Grade Cement").first().waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: /Add Material Master/i }).click();
    await page.getByPlaceholder("e.g. Ultratech Ready Mix Concrete M30").fill("E2E Ready Mix Concrete M30");
    await page.getByRole("button", { name: /Save Master Record/i }).click();
    await page.getByText("E2E Ready Mix Concrete M30").first().waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: /^Labour Trade Master$/i }).click();
    await page.getByText("Mason (Kadiya)").first().waitFor({ timeout: 5000 });

    // Contractor Billing (Direct Sidebar: Site Measurements -> RA Bills & Certificates)
    await page.getByRole("button", { name: /Site Measurements \(MB\)/i }).click();
    await page.locator("table").first().waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: /Record Measurement/i }).click();
    await page.getByPlaceholder("e.g. 6th Floor Wing B Slab").fill("E2E Terrace Slab");
    await page.locator('form input[type="number"]').nth(0).fill("12");
    await page.locator('form input[type="number"]').nth(1).fill("10");
    await page.getByRole("button", { name: /Submit Measurement/i }).click();
    await page.getByText("E2E Terrace Slab").waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: /RA Bills & Certificates/i }).click();
    await page.getByText(/Contractor RA Bills & Payment Certificates/i).waitFor({ timeout: 5000 });

    // BOQ vs Material Control
    await page.getByRole("button", { name: /BOQ vs Material Control/i }).click();
    await page.locator("table").getByText("OPC 53 Grade Cement").first().waitFor({ timeout: 5000 });

    // Tenders & BG / EMD
    await page.getByRole("button", { name: /Tenders & BG \/ EMD/i }).click();
    await page.getByText("BG / EMD Register & Automated Expiry Tracking").waitFor({ timeout: 5000 });

    // Staff GPS & HR Reports
    await page.getByRole("button", { name: /Staff GPS & HR Reports/i }).click();
    await page.getByRole("button", { name: /Add Manual Attendance/i }).waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: /GPS Punch In/i }).click();
    await page.getByText(/Punched IN at/i).waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: /Punch Out/i }).click();
    await page.getByText(/Punched OUT/i).waitFor({ timeout: 5000 });

    // Company Settings & Logo Configuration (before printing DPR to verify live letterhead!)
    await page.getByRole("button", { name: /Company Settings & Logo/i }).click();
    await page.getByText(/Company Settings, Logo & PDF Letterhead Configuration/i).waitFor({ timeout: 5000 });
    await page.getByPlaceholder("e.g. Patel Infra Projects Pvt. Ltd.").fill("Vaishnav Infra Developers Pvt. Ltd.");
    await page.getByPlaceholder("e.g. Patel Infra ERP").fill("Vaishnav Infra ERP");
    const pngBase64 =
      "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC";
    await page.locator('input[type="file"][accept="image/*"]').setInputFiles({
      name: "company-logo.png",
      mimeType: "image/png",
      buffer: Buffer.from(pngBase64, "base64"),
    });
    await page.getByRole("button", { name: /Save Company Settings/i }).click();
    await page.getByText(/Company settings, logo & A4 PDF letterhead saved/i).waitFor({ timeout: 5000 });
    await page.locator("aside").getByText("Vaishnav Infra ERP").waitFor({ timeout: 5000 });

    // Labour Muster & DPR + Full-Page A4 Corporate Print Sheet Check (verifies uploaded company logo & name)
    await page.getByRole("button", { name: /Labour Muster & DPR/i }).click();
    await page.getByText("Today's Labour Deployment").waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: /Print DPR/i }).first().click();
    await page.locator("#erp-print-portal-root #erp-print-sheet").waitFor({ timeout: 5000 });
    await page.locator("#erp-print-sheet").getByText("FORM DPR-01").waitFor({ timeout: 5000 });
    await page
      .locator("#erp-print-sheet")
      .getByText("Vaishnav Infra Developers Pvt. Ltd.")
      .waitFor({ timeout: 5000 });
    await page
      .locator('#erp-print-sheet img[alt="Vaishnav Infra Developers Pvt. Ltd."]')
      .waitFor({ timeout: 5000 });
    await page.locator("#erp-print-sheet").getByText("Prepared By (Site Engineer)").waitFor({
      timeout: 5000,
    });
    await page.locator("#erp-print-portal-root").getByRole("button", { name: /Close/i }).click();

    // Audit Logs & System
    await page.getByRole("button", { name: /Audit Logs & System/i }).click();
    await page.getByText("DETERMINISTIC_ZERO_AI").waitFor({ timeout: 5000 });
    await page.getByText("Enterprise Audit Trail").waitFor({ timeout: 5000 });

    await browser.close();

    if (consoleErrors.length > 0 || pageErrors.length > 0) {
      throw new Error(
        `Browser errors detected: console=${JSON.stringify(consoleErrors)} page=${JSON.stringify(pageErrors)}`,
      );
    }

    console.log(
      "Enterprise E2E Browser Verification PASSED (Company Settings & Logo Upload, Live Print Letterhead, Fixed Sidebar, Direct Routes)",
    );
  } finally {
    serverProc.kill("SIGTERM");
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
