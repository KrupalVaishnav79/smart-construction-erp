import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import type { UploadedFileMeta, User } from "@erp/shared";

export interface UserRecord extends User {
  passwordHash: string;
}

export interface StoredFileRecord extends UploadedFileMeta {
  storagePath: string;
}

export type CollectionName =
  | "users"
  | "roles"
  | "sites"
  | "files"
  | "vendors"
  | "units"
  | "materials"
  | "labour_trades"
  | "workers"
  | "machinery"
  | "work_activities"
  | "boq_items"
  | "purchases"
  | "purchase_register"
  | "gst_register"
  | "inventory_stock"
  | "inventory_movements"
  | "accounts_ledger"
  | "material_consumptions"
  | "contractors"
  | "work_orders"
  | "measurements"
  | "contractor_bills"
  | "tenders"
  | "bg_emd"
  | "staff_attendance"
  | "location_logs"
  | "labour_attendance"
  | "dpr_reports"
  | "notifications"
  | "audit_logs"
  | "company_settings";

export const ALL_COLLECTIONS: readonly CollectionName[] = [
  "users",
  "roles",
  "sites",
  "files",
  "vendors",
  "units",
  "materials",
  "labour_trades",
  "workers",
  "machinery",
  "work_activities",
  "boq_items",
  "purchases",
  "purchase_register",
  "gst_register",
  "inventory_stock",
  "inventory_movements",
  "accounts_ledger",
  "material_consumptions",
  "contractors",
  "work_orders",
  "measurements",
  "contractor_bills",
  "tenders",
  "bg_emd",
  "staff_attendance",
  "location_logs",
  "labour_attendance",
  "dpr_reports",
  "notifications",
  "audit_logs",
  "company_settings",
];

export interface TxContext {
  insert<T extends { id: string }>(col: CollectionName, doc: T): Promise<T>;
  findById<T extends { id: string }>(
    col: CollectionName,
    id: string,
  ): Promise<T | null>;
  findAll<T extends { id: string }>(
    col: CollectionName,
    filter?: (doc: T) => boolean,
  ): Promise<T[]>;
  updateById<T extends { id: string }>(
    col: CollectionName,
    id: string,
    updater: (cur: T) => T,
  ): Promise<T | null>;
  upsertById<T extends { id: string }>(col: CollectionName, doc: T): Promise<T>;
  deleteById(col: CollectionName, id: string): Promise<boolean>;
}

export interface ErpStore extends TxContext {
  mode: "sqlite" | "mongodb";
  runInTransaction<R>(fn: (tx: TxContext) => Promise<R>): Promise<R>;
  ready(): Promise<boolean>;
  close(): Promise<void>;
}

class AsyncMutex {
  private queue: Array<() => void> = [];
  private locked = false;

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.locked) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.locked = true;
    try {
      return await fn();
    } finally {
      const next = this.queue.shift();
      if (next) {
        next();
      } else {
        this.locked = false;
      }
    }
  }
}

export async function createStore(options: {
  mongoUri?: string;
  mongoDbName?: string;
  sqlitePath?: string;
}): Promise<ErpStore> {
  if (options.mongoUri) {
    return createMongoStore(
      options.mongoUri,
      options.mongoDbName ?? "smart_construction_erp",
    );
  }
  return createSqliteStore(options.sqlitePath ?? ":memory:");
}

async function createSqliteStore(sqlitePath: string): Promise<ErpStore> {
  if (sqlitePath !== ":memory:") {
    fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });
  }
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(sqlitePath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS erp_records (
      collection TEXT NOT NULL,
      id TEXT NOT NULL,
      data TEXT NOT NULL,
      seq INTEGER NOT NULL,
      PRIMARY KEY (collection, id)
    );
    CREATE INDEX IF NOT EXISTS idx_erp_collection_seq ON erp_records(collection, seq);
  `);

  let seqCounter = Number(
    (
      db
        .prepare("SELECT COALESCE(MAX(seq), 0) AS max_seq FROM erp_records")
        .get() as { max_seq: number }
    ).max_seq ?? 0,
  );
  const mutex = new AsyncMutex();

  const ctx: TxContext = {
    async insert<T extends { id: string }>(col: CollectionName, doc: T) {
      seqCounter += 1;
      db.prepare(
        "INSERT INTO erp_records (collection, id, data, seq) VALUES (?, ?, ?, ?)",
      ).run(col, doc.id, JSON.stringify(doc), seqCounter);
      return structuredClone(doc);
    },

    async findById<T extends { id: string }>(col: CollectionName, id: string) {
      const row = db
        .prepare("SELECT data FROM erp_records WHERE collection = ? AND id = ?")
        .get(col, id) as { data: string } | undefined;
      return row ? (JSON.parse(row.data) as T) : null;
    },

    async findAll<T extends { id: string }>(
      col: CollectionName,
      filter?: (doc: T) => boolean,
    ) {
      const rows = db
        .prepare(
          "SELECT data FROM erp_records WHERE collection = ? ORDER BY seq DESC",
        )
        .all(col) as Array<{ data: string }>;
      const parsed = rows.map((r) => JSON.parse(r.data) as T);
      return filter ? parsed.filter(filter) : parsed;
    },

    async updateById<T extends { id: string }>(
      col: CollectionName,
      id: string,
      updater: (cur: T) => T,
    ) {
      const existing = await ctx.findById<T>(col, id);
      if (!existing) return null;
      const next = updater(structuredClone(existing));
      db.prepare(
        "UPDATE erp_records SET data = ? WHERE collection = ? AND id = ?",
      ).run(JSON.stringify(next), col, id);
      return structuredClone(next);
    },

    async upsertById<T extends { id: string }>(col: CollectionName, doc: T) {
      const existing = await ctx.findById<T>(col, doc.id);
      if (existing) {
        db.prepare(
          "UPDATE erp_records SET data = ? WHERE collection = ? AND id = ?",
        ).run(JSON.stringify(doc), col, doc.id);
        return structuredClone(doc);
      }
      return ctx.insert(col, doc);
    },

    async deleteById(col: CollectionName, id: string) {
      const res = db
        .prepare("DELETE FROM erp_records WHERE collection = ? AND id = ?")
        .run(col, id);
      return res.changes > 0;
    },
  };

  return {
    mode: "sqlite",
    ...ctx,
    async runInTransaction<R>(fn: (tx: TxContext) => Promise<R>): Promise<R> {
      return mutex.run(async () => {
        db.exec("BEGIN IMMEDIATE");
        try {
          const result = await fn(ctx);
          db.exec("COMMIT");
          return result;
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
      });
    },
    async ready() {
      db.prepare("SELECT 1").get();
      return true;
    },
    async close() {
      db.close();
    },
  };
}

async function createMongoStore(
  mongoUri: string,
  dbName: string,
): Promise<ErpStore> {
  const conn = await mongoose
    .createConnection(mongoUri, {
      dbName,
      serverSelectionTimeoutMS: 10000,
    })
    .asPromise();

  const db = conn.db!;
  const existingCols = new Set(
    (await db.listCollections().toArray()).map((c) => c.name),
  );
  for (const col of ALL_COLLECTIONS) {
    if (!existingCols.has(col)) {
      await db.createCollection(col);
    }
    await db.collection(col).createIndex({ id: 1 }, { unique: true });
  }

  let seqCounter = Date.now() * 1000;

  const makeCtx = (session?: mongoose.ClientSession): TxContext => ({
    async insert<T extends { id: string }>(col: CollectionName, doc: T) {
      seqCounter += 1;
      const payload = { ...doc, _seq: seqCounter };
      await db.collection(col).insertOne(payload, session ? { session } : undefined);
      return structuredClone(doc);
    },

    async findById<T extends { id: string }>(col: CollectionName, id: string) {
      const row = await db
        .collection(col)
        .findOne({ id }, session ? { session, projection: { _id: 0, _seq: 0 } } : { projection: { _id: 0, _seq: 0 } });
      return (row as T | null) ?? null;
    },

    async findAll<T extends { id: string }>(
      col: CollectionName,
      filter?: (doc: T) => boolean,
    ) {
      const rows = (await db
        .collection(col)
        .find({}, session ? { session, projection: { _id: 0, _seq: 0 } } : { projection: { _id: 0, _seq: 0 } })
        .sort({ _seq: -1 })
        .toArray()) as unknown as T[];
      return filter ? rows.filter(filter) : rows;
    },

    async updateById<T extends { id: string }>(
      col: CollectionName,
      id: string,
      updater: (cur: T) => T,
    ) {
      const existing = await makeCtx(session).findById<T>(col, id);
      if (!existing) return null;
      const next = updater(structuredClone(existing));
      await db
        .collection(col)
        .updateOne({ id }, { $set: next }, session ? { session } : undefined);
      return structuredClone(next);
    },

    async upsertById<T extends { id: string }>(col: CollectionName, doc: T) {
      const existing = await makeCtx(session).findById<T>(col, doc.id);
      if (existing) {
        await db
          .collection(col)
          .updateOne({ id: doc.id }, { $set: doc }, session ? { session } : undefined);
        return structuredClone(doc);
      }
      return makeCtx(session).insert(col, doc);
    },

    async deleteById(col: CollectionName, id: string) {
      const res = await db
        .collection(col)
        .deleteOne({ id }, session ? { session } : undefined);
      return res.deletedCount > 0;
    },
  });

  const rootCtx = makeCtx();

  return {
    mode: "mongodb",
    ...rootCtx,
    async runInTransaction<R>(fn: (tx: TxContext) => Promise<R>): Promise<R> {
      const session = await conn.startSession();
      try {
        let out!: R;
        try {
          await session.withTransaction(async () => {
            out = await fn(makeCtx(session));
          });
          return out;
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes("Transaction numbers are only allowed on a replica set")) {
            return await fn(rootCtx);
          }
          throw err;
        }
      } finally {
        await session.endSession();
      }
    },
    async ready() {
      await db.admin().ping();
      return true;
    },
    async close() {
      await conn.close();
    },
  };
}
