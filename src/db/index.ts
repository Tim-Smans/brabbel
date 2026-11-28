import "server-only";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { USE_LOCAL_DB } from "@/lib/dev";
import * as schema from "./schema";

// Only loaded in `next dev`; production never touches PGlite.
const local = USE_LOCAL_DB ? await import("./local") : null;

/**
 * One connection pool per server instance, created on first use (not at
 * import, so builds work without DATABASE_URL). Supabase's transaction pooler
 * (port 6543) does not support prepared statements, hence `prepare: false`.
 *
 * In development this is a local in-memory database instead (see local.ts).
 */
const globalForDb = globalThis as unknown as { brabbelDb?: PostgresJsDatabase<typeof schema> };

export function getDb(): PostgresJsDatabase<typeof schema> {
  if (!globalForDb.brabbelDb) {
    if (local) {
      // Same query builder API; only the driver differs.
      globalForDb.brabbelDb = local.createLocalDb() as unknown as PostgresJsDatabase<typeof schema>;
    } else {
      const url = process.env.DATABASE_URL;
      if (!url) throw new Error("Missing environment variable DATABASE_URL. See .env.example.");
      globalForDb.brabbelDb = drizzle(postgres(url, { prepare: false, max: 5 }), { schema });
    }
  }
  return globalForDb.brabbelDb;
}

export { schema };
