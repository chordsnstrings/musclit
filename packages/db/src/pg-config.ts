import type { PoolConfig } from "pg";

/**
 * Pool settings from the environment. DigitalOcean managed Postgres uses its own CA: give it in PG_CA_CERT (App
 * Platform binds `${db.CA_CERT}`) and the certificate is verified properly instead of switching verification off.
 */
export function pgConfig(max = 10): PoolConfig {
  const raw = process.env.DATABASE_URL ?? "";
  const ca = process.env.PG_CA_CERT;
  if (!ca) return { connectionString: raw, max };
  const url = new URL(raw);
  url.searchParams.delete("sslmode"); // the ssl option below decides, with the CA
  return { connectionString: url.toString(), max, ssl: { ca, rejectUnauthorized: true } };
}
