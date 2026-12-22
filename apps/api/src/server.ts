import { loadConfig } from "./config.js";
import { createStore } from "./db/store.js";
import { seedInitialDataIfEmpty } from "./services/seedService.js";
import { createApp } from "./app.js";

async function main() {
  const config = loadConfig();
  const store = await createStore({
    mongoUri: config.isLocalMode ? undefined : config.mongoUri,
    mongoDbName: config.mongoDbName,
    sqlitePath: config.sqlitePath,
  });

  const seeded = await seedInitialDataIfEmpty(store);
  const app = createApp(store, config);

  const server = app.listen(config.port, "0.0.0.0", () => {
    console.log(
      `[smart-construction-erp] Listening on http://0.0.0.0:${config.port} (db=${store.mode}, seeded=${seeded}, ai=${config.aiEnabled})`,
    );
  });

  const shutdown = async () => {
    server.close();
    await store.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
