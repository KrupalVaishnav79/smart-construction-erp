import { loadConfig } from "./config.js";
import { createStore } from "./db/store.js";
import { seedInitialDataIfEmpty } from "./services/seedService.js";

async function run() {
  const config = loadConfig();
  const store = await createStore({
    mongoUri: config.isLocalMode ? undefined : config.mongoUri,
    mongoDbName: config.mongoDbName,
    sqlitePath: config.sqlitePath,
  });
  const seeded = await seedInitialDataIfEmpty(store);
  console.log(`Seed complete (db=${store.mode}, inserted=${seeded})`);
  await store.close();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
