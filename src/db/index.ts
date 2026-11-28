import "server-only";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * One connection pool per server instance, created on first use (not at
 * import, so builds work without DATABASE_URL). Supabase's transaction pooler
 * (port 6543) does not support prepared statements, hence `prepare: false`.
 */
const globalForDb = globalThis as unknown as { brabbelDb?: PostgresJsDatabase<typeof schema> };

export function getDb(): PostgresJsDatabase<typeof schema> {
  if (!globalForDb.brabbelDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("Missing environment variable DATABASE_URL. See .env.example.");
    globalForDb.brabbelDb = drizzle(postgres(url, { prepare: false, max: 5 }), { schema });
  }
  return globalForDb.brabbelDb;
}

export { schema };
