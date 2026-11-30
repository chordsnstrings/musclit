import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { musclitPool?: Pool };
const pool = globalForDb.musclitPool ?? new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
if (process.env.NODE_ENV !== "production") globalForDb.musclitPool = pool;

export const db = drizzle(pool, { schema });
export { schema };
export type DB = typeof db;
