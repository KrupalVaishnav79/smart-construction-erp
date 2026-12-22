import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { USER_ROLES } from "@erp/shared";
import type { ErpStore, UserRecord } from "../db/store.js";
import type { AppConfig } from "../config.js";
import {
  createAuthMiddleware,
  requirePermission,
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
  password: z.string().min(8).max(72),
  role: z.enum(USER_ROLES),
  assignedSiteIds: z.array(z.string()).default([]),
});

const updateUserSchema = z.object({
  role: z.enum(USER_ROLES).optional(),
  assignedSiteIds: z.array(z.string()).optional(),
  active: z.boolean().optional(),
  name: z.string().min(2).max(120).optional(),
  phone: z.string().min(6).max(24).optional(),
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

    const token = signToken(user, config.jwtSecret);
    res.cookie("erp_token", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: config.nodeEnv === "production",
      maxAge: 12 * 60 * 60 * 1000,
    });

    res.json({
      token,
      user: stripPassword(user),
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
      res.json({ user: user && user.active ? stripPassword(user) : null });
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
    res.json({ user: stripPassword(user) });
  });

  router.get("/users", requireAuth, requirePermission("users:read"), async (_req, res) => {
    const users = await store.findAll<UserRecord>("users");
    res.json({ users: users.map(stripPassword) });
  });

  router.post("/users", requireAuth, requirePermission("users:write"), async (req, res) => {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid user payload" });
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
        employeeCode: parsed.data.employeeCode.trim(),
        name: parsed.data.name.trim(),
        email: emailLower,
        phone: parsed.data.phone.trim(),
        role: parsed.data.role,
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
        module: "HR",
        referenceId: record.id,
        detail: `Created ${record.role} account for ${record.email}`,
      });
      return record;
    });

    res.status(201).json({ user: stripPassword(created) });
  });

  router.patch("/users/:id", requireAuth, requirePermission("users:write"), async (req, res) => {
    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid update payload" });
      return;
    }
    const updated = await store.updateById<UserRecord>(
      "users",
      String(req.params.id),
      (cur) => ({
        ...cur,
        ...(parsed.data.role ? { role: parsed.data.role } : {}),
        ...(parsed.data.assignedSiteIds ? { assignedSiteIds: parsed.data.assignedSiteIds } : {}),
        ...(parsed.data.active !== undefined ? { active: parsed.data.active } : {}),
        ...(parsed.data.name ? { name: parsed.data.name } : {}),
        ...(parsed.data.phone ? { phone: parsed.data.phone } : {}),
      }),
    );
    if (!updated) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    res.json({ user: stripPassword(updated) });
  });

  return router;
}
