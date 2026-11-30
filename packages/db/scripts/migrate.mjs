// Apply pending migrations at deploy time (production has no drizzle-kit). Same bookkeeping as `drizzle-kit migrate`
// (drizzle.__drizzle_migrations), so local and deployed databases agree. Safe to run on every start: it takes an
// advisory lock, so two instances starting together don't race.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const here = path.dirname(fileURLToPath(import.meta.url));
const raw = process.env.DATABASE_URL;
if (!raw) { console.error("[migrate] DATABASE_URL is not set"); process.exit(1); }
let config = { connectionString: raw };
if (process.env.PG_CA_CERT) {
  const url = new URL(raw);
  url.searchParams.delete("sslmode");
  config = { connectionString: url.toString(), ssl: { ca: process.env.PG_CA_CERT, rejectUnauthorized: true } };
}
const client = new pg.Client(config);
await client.connect();
await client.query("select pg_advisory_lock(727214)");
try {
  await migrate(drizzle(client), { migrationsFolder: path.join(here, "../drizzle") });
  console.log("[migrate] database is up to date");
} finally {
  await client.query("select pg_advisory_unlock(727214)");
  await client.end();
}
