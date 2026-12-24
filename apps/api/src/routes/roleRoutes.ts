import { Router } from "express";
import { z } from "zod";
import {
  PERMISSIONS,
  PERMISSION_GROUPS,
  type Permission,
  type RoleDefinition,
} from "@erp/shared";
import type { AppConfig } from "../config.js";
import type { ErpStore, UserRecord } from "../db/store.js";
import { createAuthMiddleware, requirePermission } from "../middleware/auth.js";
import { newId, nowIso } from "../utils/id.js";
import { writeAuditLog } from "../services/notificationService.js";

const createRoleSchema = z.object({
  code: z
    .string()
    .min(2)
    .max(40)
    .regex(/^[A-Z0-9_]+$/, "Role code must be uppercase letters, numbers, or _"),
  name: z.string().min(2).max(100),
  description: z.string().min(3).max(300),
  permissions: z.array(z.enum(PERMISSIONS)).min(1),
});

const updateRoleSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().min(3).max(300).optional(),
  permissions: z.array(z.enum(PERMISSIONS)).min(1).optional(),
});

export function createRoleRouter(store: ErpStore, config: AppConfig): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(store, config.jwtSecret);

  router.get("/", requireAuth, requirePermission("roles:read"), async (_req, res) => {
    const [roles, users] = await Promise.all([
      store.findAll<RoleDefinition>("roles"),
      store.findAll<UserRecord>("users"),
    ]);
    const counts = new Map<string, number>();
    for (const u of users) {
      counts.set(u.role, (counts.get(u.role) ?? 0) + 1);
    }
    res.json({
      roles: roles.map((r) => ({
        ...r,
        userCount: counts.get(r.code) ?? 0,
      })),
      permissionGroups: PERMISSION_GROUPS,
      allPermissions: PERMISSIONS,
    });
  });

  router.post("/", requireAuth, requirePermission("roles:write"), async (req, res) => {
    const parsed = createRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid role payload" });
      return;
    }

    const existing = await store.findAll<RoleDefinition>(
      "roles",
      (r) => r.code.toUpperCase() === parsed.data.code.toUpperCase(),
    );
    if (existing.length > 0) {
      res.status(409).json({ error: `Role code '${parsed.data.code}' already exists` });
      return;
    }

    const timestamp = nowIso();
    const role = await store.runInTransaction(async (tx) => {
      const rec: RoleDefinition = {
        id: newId("role"),
        code: parsed.data.code.trim().toUpperCase(),
        name: parsed.data.name.trim(),
        description: parsed.data.description.trim(),
        permissions: Array.from(new Set(parsed.data.permissions)),
        isSystem: false,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      await tx.insert("roles", rec);
      await writeAuditLog(tx, {
        userId: req.auth!.userId,
        userName: req.auth!.name,
        action: "CREATE_ROLE",
        module: "ROLE_MASTER",
        referenceId: rec.id,
        detail: `Created role ${rec.code} (${rec.name}) with ${rec.permissions.length} permissions`,
      });
      return rec;
    });

    res.status(201).json({ role });
  });

  router.patch("/:id", requireAuth, requirePermission("roles:write"), async (req, res) => {
    const parsed = updateRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid role update" });
      return;
    }

    const updated = await store.runInTransaction(async (tx) => {
      const role = await tx.updateById<RoleDefinition>(
        "roles",
        String(req.params.id),
        (cur) => {
          const adminMandatory: Permission[] = [
            "roles:read",
            "roles:write",
            "users:read",
            "users:write",
          ];
          const nextPermissions: Permission[] = parsed.data.permissions
            ? Array.from(
                new Set(
                  cur.code === "ADMIN"
                    ? [...parsed.data.permissions, ...adminMandatory]
                    : parsed.data.permissions,
                ),
              )
            : cur.permissions;
          return {
            ...cur,
            ...(parsed.data.name ? { name: parsed.data.name.trim() } : {}),
            ...(parsed.data.description ? { description: parsed.data.description.trim() } : {}),
            permissions: nextPermissions,
            updatedAt: nowIso(),
          };
        },
      );
      if (!role) return null;
      await writeAuditLog(tx, {
        userId: req.auth!.userId,
        userName: req.auth!.name,
        action: "UPDATE_ROLE_PERMISSIONS",
        module: "ROLE_MASTER",
        referenceId: role.id,
        detail: `Updated ${role.code} permissions (${role.permissions.length} active)`,
      });
      return role;
    });

    if (!updated) {
      res.status(404).json({ error: "Role not found" });
      return;
    }
    res.json({ role: updated });
  });

  router.delete("/:id", requireAuth, requirePermission("roles:write"), async (req, res) => {
    const target = await store.findById<RoleDefinition>("roles", String(req.params.id));
    if (!target) {
      res.status(404).json({ error: "Role not found" });
      return;
    }
    if (target.isSystem) {
      res.status(400).json({ error: "Built-in system roles cannot be deleted (you can customize their permissions)" });
      return;
    }
    const assigned = await store.findAll<UserRecord>(
      "users",
      (u) => u.role === target.code,
    );
    if (assigned.length > 0) {
      res.status(409).json({
        error: `Cannot delete role '${target.code}' while ${assigned.length} user(s) are assigned to it`,
      });
      return;
    }

    await store.deleteById("roles", target.id);
    res.json({ ok: true });
  });

  return router;
}
