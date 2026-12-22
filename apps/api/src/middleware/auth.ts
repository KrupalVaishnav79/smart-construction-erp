import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import {
  canAccessSite,
  hasPermission,
  type Permission,
  type User,
  type UserRole,
} from "@erp/shared";
import type { ErpStore, UserRecord } from "../db/store.js";

export interface AuthContext {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  assignedSiteIds: string[];
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function stripPassword(user: UserRecord): User {
  const { passwordHash: _ignored, ...rest } = user;
  return rest;
}

export function signToken(user: UserRecord, jwtSecret: string): string {
  const payload: AuthContext = {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    assignedSiteIds: user.assignedSiteIds,
  };
  return jwt.sign(payload, jwtSecret, { expiresIn: "12h" });
}

export function createAuthMiddleware(store: ErpStore, jwtSecret: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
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
        res.status(401).json({ error: "Authentication required" });
        return;
      }

      const decoded = jwt.verify(token, jwtSecret) as AuthContext;
      const user = await store.findById<UserRecord>("users", decoded.userId);
      if (!user || !user.active) {
        res.status(401).json({ error: "Account inactive or not found" });
        return;
      }

      req.auth = {
        userId: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        assignedSiteIds: user.assignedSiteIds,
      };
      next();
    } catch {
      res.status(401).json({ error: "Invalid or expired session token" });
    }
  };
}

export function requirePermission(permission: Permission) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    if (!hasPermission(req.auth.role, permission)) {
      res.status(403).json({
        error: `Forbidden: missing permission '${permission}' for role '${req.auth.role}'`,
      });
      return;
    }
    next();
  };
}

export function assertSiteAccess(auth: AuthContext, siteId: string): boolean {
  return canAccessSite(auth, siteId);
}
