import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { RoleDefinition } from "@erp/shared";
import type { ErpStore, UserRecord } from "../db/store.js";
import type { AppConfig } from "../config.js";
import {
  createAuthMiddleware,
  requirePermission,
  resolvePermissionsForRole,
  signToken,
  stripPassword,
} from "../middleware/auth.js";
import { newId, nowIso } from "../utils/id.js";
import { writeAuditLog } from "../services/notificationService.js";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

const createUserSchema = z.object({
  employeeCode: z.string().min(2).max(32),
  name: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(6).max(24),
  department: z.string().max(80).optional(),
  designation: z.string().max(80).optional(),
  password: z.string().min(8).max(72),
  role: z.string().min(2).max(40),
  assignedSiteIds: z.array(z.string()).default([]),
});

const updateUserSchema = z.object({
  role: z.string().min(2).max(40).optional(),
  assignedSiteIds: z.array(z.string()).optional(),
  active: z.boolean().optional(),
  name: z.string().min(2).max(120).optional(),
  phone: z.string().min(6).max(24).optional(),
  department: z.string().max(80).optional(),
  designation: z.string().max(80).optional(),
});

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8).max(72),
});

export function createAuthRouter(store: ErpStore, config: AppConfig): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(store, config.jwtSecret);

  router.post("/login", async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid email or password format" });
      return;
    }

    const emailLower = parsed.data.email.trim().toLowerCase();
    const users = await store.findAll<UserRecord>(
      "users",
      (u) => u.email.toLowerCase() === emailLower,
    );
    const user = users[0];
    if (!user || !user.active) {
      res.status(401).json({ error: "Invalid credentials or inactive account" });
      return;
    }

    const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!ok) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }

    const permissions = await resolvePermissionsForRole(store, user.role);
    const token = signToken(user, config.jwtSecret);
    res.cookie("erp_token", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: config.nodeEnv === "production",
      maxAge: 12 * 60 * 60 * 1000,
    });

    res.json({
      token,
      user: stripPassword(user, permissions),
    });
  });

  router.post("/logout", (_req, res) => {
    res.clearCookie("erp_token");
    res.json({ ok: true });
  });

  router.get("/session", async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const bearer =
        authHeader && authHeader.startsWith("Bearer ")
          ? authHeader.slice(7).trim()
          : undefined;
      const cookieToken =
        typeof req.cookies?.erp_token === "string"
          ? req.cookies.erp_token
          : undefined;
      const token = bearer || cookieToken;
      if (!token) {
        res.json({ user: null });
        return;
      }
      const { default: jwt } = await import("jsonwebtoken");
      const decoded = jwt.verify(token, config.jwtSecret) as { userId?: string };
      if (!decoded.userId) {
        res.json({ user: null });
        return;
      }
      const user = await store.findById<UserRecord>("users", decoded.userId);
      if (!user || !user.active) {
        res.json({ user: null });
        return;
      }
      const permissions = await resolvePermissionsForRole(store, user.role);
      res.json({ user: stripPassword(user, permissions) });
    } catch {
      res.json({ user: null });
    }
  });

  router.get("/me", requireAuth, async (req, res) => {
    const user = await store.findById<UserRecord>("users", req.auth!.userId);
    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    res.json({ user: stripPassword(user, req.auth!.permissions) });
  });

  router.get("/users", requireAuth, requirePermission("users:read"), async (req, res) => {
    const search =
      typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    const roleFilter =
      typeof req.query.role === "string" && req.query.role !== "ALL"
        ? req.query.role
        : undefined;
    const statusFilter =
      typeof req.query.status === "string" ? req.query.status : undefined;

    const users = await store.findAll<UserRecord>("users", (u) => {
      if (roleFilter && u.role !== roleFilter) return false;
      if (statusFilter === "ACTIVE" && !u.active) return false;
      if (statusFilter === "SUSPENDED" && u.active) return false;
      if (
        search &&
        !`${u.name} ${u.email} ${u.employeeCode} ${u.department ?? ""} ${u.designation ?? ""}`
          .toLowerCase()
          .includes(search)
      ) {
        return false;
      }
      return true;
    });

    res.json({ users: users.map((u) => stripPassword(u)) });
  });

  router.post("/users", requireAuth, requirePermission("users:write"), async (req, res) => {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid user payload" });
      return;
    }

    const roleCode = parsed.data.role.trim().toUpperCase();
    const roleDefs = await store.findAll<RoleDefinition>(
      "roles",
      (r) => r.code.toUpperCase() === roleCode,
    );
    if (roleDefs.length === 0) {
      res.status(400).json({ error: `Role '${roleCode}' does not exist in Role Master` });
      return;
    }

    const emailLower = parsed.data.email.trim().toLowerCase();
    const dup = await store.findAll<UserRecord>(
      "users",
      (u) => u.email.toLowerCase() === emailLower,
    );
    if (dup.length > 0) {
      res.status(409).json({ error: "Email already registered" });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const created = await store.runInTransaction(async (tx) => {
      const record: UserRecord = {
        id: newId("usr"),
        employeeCode: parsed.data.employeeCode.trim().toUpperCase(),
        name: parsed.data.name.trim(),
        email: emailLower,
        phone: parsed.data.phone.trim(),
        department: parsed.data.department?.trim() || "Engineering",
        designation: parsed.data.designation?.trim() || roleDefs[0].name,
        role: roleCode,
        assignedSiteIds: parsed.data.assignedSiteIds,
        active: true,
        createdAt: nowIso(),
        passwordHash,
      };
      await tx.insert("users", record);
      await writeAuditLog(tx, {
        userId: req.auth!.userId,
        userName: req.auth!.name,
        action: "CREATE_USER",
        module: "USER_MANAGEMENT",
        referenceId: record.id,
        detail: `Created ${record.role} account for ${record.name} (${record.email})`,
      });
      return record;
    });

    res.status(201).json({ user: stripPassword(created) });
  });

  router.patch("/users/:id", requireAuth, requirePermission("users:write"), async (req, res) => {
    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid update payload" });
      return;
    }

    let nextRole = parsed.data.role?.trim().toUpperCase();
    if (nextRole) {
      const roleDefs = await store.findAll<RoleDefinition>(
        "roles",
        (r) => r.code.toUpperCase() === nextRole,
      );
      if (roleDefs.length === 0) {
        res.status(400).json({ error: `Role '${nextRole}' does not exist in Role Master` });
        return;
      }
    }

    const updated = await store.runInTransaction(async (tx) => {
      const u = await tx.updateById<UserRecord>(
        "users",
        String(req.params.id),
        (cur) => ({
          ...cur,
          ...(nextRole ? { role: nextRole } : {}),
          ...(parsed.data.assignedSiteIds ? { assignedSiteIds: parsed.data.assignedSiteIds } : {}),
          ...(parsed.data.active !== undefined ? { active: parsed.data.active } : {}),
          ...(parsed.data.name ? { name: parsed.data.name.trim() } : {}),
          ...(parsed.data.phone ? { phone: parsed.data.phone.trim() } : {}),
          ...(parsed.data.department !== undefined ? { department: parsed.data.department.trim() } : {}),
          ...(parsed.data.designation !== undefined ? { designation: parsed.data.designation.trim() } : {}),
        }),
      );
      if (!u) return null;
      await writeAuditLog(tx, {
        userId: req.auth!.userId,
        userName: req.auth!.name,
        action: "UPDATE_USER",
        module: "USER_MANAGEMENT",
        referenceId: u.id,
        detail: `Updated ${u.name} (role=${u.role}, active=${u.active}, sites=${u.assignedSiteIds.length})`,
      });
      return u;
    });

    if (!updated) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    res.json({ user: stripPassword(updated) });
  });

  router.post(
    "/users/:id/reset-password",
    requireAuth,
    requirePermission("users:write"),
    async (req, res) => {
      const parsed = resetPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Password must be at least 8 characters" });
        return;
      }
      const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
      const updated = await store.runInTransaction(async (tx) => {
        const u = await tx.updateById<UserRecord>(
          "users",
          String(req.params.id),
          (cur) => ({ ...cur, passwordHash }),
        );
        if (!u) return null;
        await writeAuditLog(tx, {
          userId: req.auth!.userId,
          userName: req.auth!.name,
          action: "RESET_USER_PASSWORD",
          module: "USER_MANAGEMENT",
          referenceId: u.id,
          detail: `Admin reset password for ${u.email}`,
        });
        return u;
      });
      if (!updated) {
        res.status(404).json({ error: "User not found" });
        return;
      }
      res.json({ ok: true });
    },
  );

  router.delete("/users/:id", requireAuth, requirePermission("users:write"), async (req, res) => {
    const targetId = String(req.params.id);
    if (targetId === req.auth!.userId) {
      res.status(400).json({ error: "You cannot delete your own logged-in account" });
      return;
    }
    const ok = await store.deleteById("users", targetId);
    if (!ok) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
