import path from "node:path";

export interface AppConfig {
  port: number;
  nodeEnv: string;
  isLocalMode: boolean;
  mongoUri?: string;
  mongoDbName: string;
  sqlitePath: string;
  uploadDir: string;
  jwtSecret: string;
  aiEnabled: boolean;
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const isLocalCli = process.argv.includes("--local");
  const nodeEnv = overrides.nodeEnv ?? process.env.NODE_ENV ?? "development";
  const mongoUri =
    overrides.mongoUri !== undefined
      ? overrides.mongoUri
      : process.env.MONGODB_URI?.trim() || undefined;
  const isLocalMode = overrides.isLocalMode ?? (isLocalCli || !mongoUri);

  return {
    port: overrides.port ?? Number(process.env.PORT ?? 4000),
    nodeEnv,
    isLocalMode,
    mongoUri,
    mongoDbName:
      overrides.mongoDbName ??
      process.env.MONGODB_DB_NAME ??
      "smart_construction_erp",
    sqlitePath:
      overrides.sqlitePath ??
      process.env.SQLITE_PATH ??
      path.resolve(process.cwd(), ".data", "erp.sqlite"),
    uploadDir:
      overrides.uploadDir ??
      process.env.UPLOAD_DIR ??
      path.resolve(process.cwd(), ".data", "uploads"),
    jwtSecret:
      overrides.jwtSecret ??
      process.env.JWT_SECRET ??
      "dev-local-construction-erp-secret-key-change-in-prod",
    aiEnabled:
      overrides.aiEnabled ??
      (process.env.AI_ENABLED === "true"),
  };
}
