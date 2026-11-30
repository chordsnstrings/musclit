// Give an existing, verified account the admin role. They set up an authenticator on their next visit to /admin.
//   node apps/web/scripts/make-admin.mjs someone@example.com
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const email = (process.argv[2] ?? "").toLowerCase();
if (!email.includes("@")) { console.error("Usage: node apps/web/scripts/make-admin.mjs EMAIL"); process.exit(1); }
if (!process.env.DATABASE_URL) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  for (const line of readFileSync(path.join(here, "../.env.local"), "utf8").split("\n")) {
    const m = line.match(/^DATABASE_URL=(.*)$/);
    if (m) process.env.DATABASE_URL = m[1];
  }
}
const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();
const r = await c.query(`update "user" set role = 'admin' where lower(email) = $1 and email_verified returning id`, [email]);
console.log(r.rowCount ? `${email} is now an admin.` : `No verified account for ${email}.`);
await c.end();
