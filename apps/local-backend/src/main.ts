import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { openDatabase } from "./database.ts";
import { createDemoUsers } from "./demo-users.ts";
import { startServer } from "./server.ts";

const DATA_DIR = path.resolve(import.meta.dirname, "../../../.local-db");
const PORT = Number(process.env.LOCAL_BACKEND_PORT ?? 54321);
const resetOnly = process.argv.includes("--reset-only");
const inMemory = process.argv.includes("--memory");

if (resetOnly) {
  if (existsSync(DATA_DIR)) rmSync(DATA_DIR, { recursive: true });
  console.log("Local demo data deleted. The next start creates it again.");
} else {
  const { db, created } = await openDatabase(inMemory ? undefined : DATA_DIR);
  const backend = await startServer(db, PORT);
  if (created) await createDemoUsers(db, backend.auth);
  // The hosted project does this once a day through pg_cron.
  await db.query("select public.run_pass_maintenance()");
  console.log(`Local backend ready at ${backend.url} (sign-in details are in the README)`);
}
