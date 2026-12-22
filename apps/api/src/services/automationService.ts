import {
  calculateBoqMetrics,
  evaluateBgEmdExpiry,
  evaluateTenderChecklist,
  type BgEmdRecord,
  type BoqItem,
  type DprReport,
  type InternalNotification,
  type Site,
  type Tender,
} from "@erp/shared";
import type { ErpStore } from "../db/store.js";
import { todayIso } from "../utils/id.js";
import { pushNotification, writeAuditLog } from "./notificationService.js";

export interface AutomationRunSummary {
  runAt: string;
  boqAlertsCreated: number;
  bgEmdAlertsCreated: number;
  tenderAlertsCreated: number;
  dprRemindersCreated: number;
  totalAlertsCreated: number;
}

export async function runAutomationChecks(
  store: ErpStore,
  actor: { userId: string; userName: string },
  referenceDate = todayIso(),
): Promise<AutomationRunSummary> {
  return store.runInTransaction(async (tx) => {
    const existingNotifs = await tx.findAll<InternalNotification>("notifications");
    const todayPrefix = referenceDate.slice(0, 10);

    const hasNotifToday = (refId: string, module: InternalNotification["module"]) =>
      existingNotifs.some(
        (n) =>
          n.referenceId === refId &&
          n.module === module &&
          n.createdAt.slice(0, 10) === todayPrefix,
      );

    let boqAlertsCreated = 0;
    let bgEmdAlertsCreated = 0;
    let tenderAlertsCreated = 0;
    let dprRemindersCreated = 0;

    // 1. Phase 2 Rule: BOQ vs Actual Consumption Monitoring
    const boqItems = await tx.findAll<BoqItem>("boq_items");
    const sites = await tx.findAll<Site>("sites");
    const siteMap = new Map(sites.map((s) => [s.id, s]));

    for (const item of boqItems) {
      const metrics = calculateBoqMetrics(item);
      if (metrics.status === "EXCEEDED" || metrics.status === "WARNING") {
        const refKey = `${item.id}:${metrics.status}`;
        if (!hasNotifToday(refKey, "BOQ")) {
          const siteName = siteMap.get(item.siteId)?.name ?? item.siteId;
          await pushNotification(tx, {
            targetRoles: ["ADMIN", "PROJECT_MANAGER", "PURCHASE_MANAGER"],
            siteId: item.siteId,
            module: "BOQ",
            severity: metrics.status === "EXCEEDED" ? "CRITICAL" : "WARNING",
            title:
              metrics.status === "EXCEEDED"
                ? `Excess Material Consumption: ${item.materialName}`
                : `BOQ Threshold Reached (${metrics.utilizationPct}%): ${item.materialName}`,
            message: `${siteName}: Consumed ${item.consumedQty} ${item.unit} vs Approved BOQ ${item.approvedQty} ${item.unit} (Balance: ${metrics.remainingBoqBalance} ${item.unit}).`,
            referenceId: refKey,
          });
          boqAlertsCreated += 1;
        }
      }
    }

    // 2. Phase 2 Rule: BG / EMD Expiry Reminders (30 / 15 / 7 days / Expired)
    const bgEmds = await tx.findAll<BgEmdRecord>("bg_emd");
    for (const record of bgEmds) {
      const evalRes = evaluateBgEmdExpiry(record, referenceDate);
      if (
        evalRes.expiryAlertLevel !== "OK" &&
        evalRes.expiryAlertLevel !== "RELEASED"
      ) {
        const refKey = `${record.id}:${evalRes.expiryAlertLevel}`;
        if (!hasNotifToday(refKey, "TENDER")) {
          await pushNotification(tx, {
            targetRoles: ["ADMIN", "TENDER_EXECUTIVE", "ACCOUNTS"],
            module: "TENDER",
            severity:
              evalRes.expiryAlertLevel === "EXPIRED" ||
              evalRes.expiryAlertLevel === "CRITICAL_7D"
                ? "CRITICAL"
                : "WARNING",
            title: `${record.instrumentType} Expiry Alert (${record.instrumentNumber})`,
            message:
              evalRes.daysRemaining < 0
                ? `${record.instrumentType} of ₹${record.amount.toLocaleString("en-IN")} (${record.bankName}) expired ${Math.abs(evalRes.daysRemaining)} day(s) ago.`
                : `${record.instrumentType} of ₹${record.amount.toLocaleString("en-IN")} (${record.bankName}) expires in ${evalRes.daysRemaining} day(s) on ${record.expiryDate}.`,
            referenceId: refKey,
          });
          bgEmdAlertsCreated += 1;
        }
      }
    }

    // 3. Phase 2 Rule: Tender Missing Documents Check
    const tenders = await tx.findAll<Tender>("tenders");
    for (const tender of tenders) {
      if (tender.status === "PREPARATION") {
        const summary = evaluateTenderChecklist(tender.checklist);
        if (!summary.isReady) {
          const refKey = `${tender.id}:MISSING_DOCS`;
          if (!hasNotifToday(refKey, "TENDER")) {
            const missingNames = summary.missingItems
              .map((m) => m.documentName)
              .slice(0, 3)
              .join(", ");
            await pushNotification(tx, {
              targetRoles: ["ADMIN", "TENDER_EXECUTIVE"],
              module: "TENDER",
              severity: "WARNING",
              title: `Tender ${tender.tenderNo} Missing ${summary.missingItems.length} Doc(s)`,
              message: `${tender.title} (${summary.completionPct}% ready). Pending: ${missingNames}${summary.missingItems.length > 3 ? "..." : ""}.`,
              referenceId: refKey,
            });
            tenderAlertsCreated += 1;
          }
        }
      }
    }

    // 4. Phase 2 Rule: Daily DPR Submission Check for Active Sites
    const dprs = await tx.findAll<DprReport>("dpr_reports");
    for (const site of sites) {
      if (site.status !== "ACTIVE") continue;
      const hasDprToday = dprs.some(
        (d) => d.siteId === site.id && d.reportDate.slice(0, 10) === todayPrefix,
      );
      if (!hasDprToday) {
        const refKey = `${site.id}:MISSING_DPR`;
        if (!hasNotifToday(refKey, "DPR")) {
          await pushNotification(tx, {
            targetRoles: ["ADMIN", "PROJECT_MANAGER", "SITE_ENGINEER", "SUPERVISOR"],
            siteId: site.id,
            module: "DPR",
            severity: "INFO",
            title: `Pending Daily Progress Report: ${site.name}`,
            message: `No DPR submitted yet for ${todayPrefix} at ${site.name}. Site Engineer / Supervisor please submit before shift close.`,
            referenceId: refKey,
          });
          dprRemindersCreated += 1;
        }
      }
    }

    const totalAlertsCreated =
      boqAlertsCreated +
      bgEmdAlertsCreated +
      tenderAlertsCreated +
      dprRemindersCreated;

    await writeAuditLog(tx, {
      userId: actor.userId,
      userName: actor.userName,
      action: "RUN_AUTOMATION_CHECKS",
      module: "AUTOMATION",
      referenceId: todayPrefix,
      detail: `Triggered ${totalAlertsCreated} rule-based alerts (BOQ:${boqAlertsCreated}, BG/EMD:${bgEmdAlertsCreated}, Tender:${tenderAlertsCreated}, DPR:${dprRemindersCreated})`,
    });

    return {
      runAt: new Date().toISOString(),
      boqAlertsCreated,
      bgEmdAlertsCreated,
      tenderAlertsCreated,
      dprRemindersCreated,
      totalAlertsCreated,
    };
  });
}

export function getPhase3AiReadiness(aiEnabled: boolean) {
  return {
    phase1Complete: true,
    phase2Complete: true,
    aiEnabled,
    mode: aiEnabled ? "AI_AUGMENTED" : "DETERMINISTIC_ZERO_AI",
    note: "All Phase 1 & 2 ERP workflows operate 100% deterministically without AI or external GST/Bank/SMS APIs.",
    modules: [
      {
        key: "ai_invoice_reader",
        name: "AI Invoice Reader (OCR)",
        phase: "Phase 3 (Optional)",
        status: aiEnabled ? "READY" : "NOT_ENABLED",
        description:
          "Optional future OCR parser to pre-fill supplier GSTIN & line items from uploaded PDFs/photos.",
      },
      {
        key: "ai_tender_analyzer",
        name: "AI Tender Analyzer",
        phase: "Phase 3 (Optional)",
        status: aiEnabled ? "READY" : "NOT_ENABLED",
        description:
          "Optional future clause & eligibility summary extractor for multi-page NIT tender PDFs.",
      },
      {
        key: "ai_boq_matching",
        name: "AI BOQ Matching",
        phase: "Phase 3 (Optional)",
        status: aiEnabled ? "READY" : "NOT_ENABLED",
        description:
          "Optional fuzzy item-code matching between vendor invoice descriptions and site BOQ masters.",
      },
      {
        key: "ai_business_assistant",
        name: "AI Business Assistant",
        phase: "Phase 3 (Optional)",
        status: aiEnabled ? "READY" : "NOT_ENABLED",
        description:
          "Optional natural-language Q&A over site costs, pending bills, and material burn rates.",
      },
      {
        key: "predictive_project_analysis",
        name: "Predictive Project Analysis",
        phase: "Phase 3 (Optional)",
        status: aiEnabled ? "READY" : "NOT_ENABLED",
        description:
          "Optional schedule & cost-overrun forecasting from historical DPR and BOQ trends.",
      },
    ],
  };
}
