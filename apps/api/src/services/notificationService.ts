import type { AuditLog, InternalNotification, UserRole } from "@erp/shared";
import type { TxContext } from "../db/store.js";
import { newId, nowIso } from "../utils/id.js";

export async function pushNotification(
  tx: TxContext,
  input: {
    targetRoles: UserRole[];
    targetUserId?: string;
    siteId?: string;
    module: InternalNotification["module"];
    severity: InternalNotification["severity"];
    title: string;
    message: string;
    referenceId?: string;
  },
): Promise<InternalNotification> {
  const notification: InternalNotification = {
    id: newId("notif"),
    targetRoles: input.targetRoles,
    targetUserId: input.targetUserId,
    siteId: input.siteId,
    module: input.module,
    severity: input.severity,
    title: input.title,
    message: input.message,
    referenceId: input.referenceId,
    readByUserIds: [],
    createdAt: nowIso(),
  };
  return tx.insert("notifications", notification);
}

export async function writeAuditLog(
  tx: TxContext,
  input: {
    userId: string;
    userName: string;
    action: string;
    module: string;
    referenceId: string;
    detail: string;
  },
): Promise<AuditLog> {
  const log: AuditLog = {
    id: newId("audit"),
    userId: input.userId,
    userName: input.userName,
    action: input.action,
    module: input.module,
    referenceId: input.referenceId,
    detail: input.detail,
    createdAt: nowIso(),
  };
  return tx.insert("audit_logs", log);
}
