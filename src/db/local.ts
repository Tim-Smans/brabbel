import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { TEST_USER } from "@/lib/dev";
import * as schema from "./schema";

/**
 * PGlite runs in-process, so its queries finish during prerendering and Next
 * (Cache Components) would bake their results into static pages. A network
 * database doesn't have that problem. As the Next docs advise for synchronous
 * drivers, call connection() before every query so pages stay request-time,
 * like in production.
 */
async function requestTime() {
  try {
    await connection();
  } catch (error) {
    // Let Next's own control flow through; outside a request (after(),
    // scripts) connection() throws, and then there's nothing to wait for.
    unstable_rethrow(error);
  }
}

class DevPGlite extends PGlite {
  override async query<T>(...args: Parameters<PGlite["query"]>) {
    await requestTime();
    return super.query<T>(...args);
  }
  override async exec(...args: Parameters<PGlite["exec"]>) {
    await requestTime();
    return super.exec(...args);
  }
  override async transaction<T>(...args: Parameters<PGlite["transaction"]>) {
    await requestTime();
    return super.transaction(...args) as Promise<T>;
  }
}

/**
 * Dev-only database: Postgres compiled to WASM, running inside the Next
 * process, in memory. Every `next dev` restart starts empty; hot reloads keep
 * it (it lives on globalThis, see getDb).
 *
 * Built from the same migrations as production. PGlite runs one query at a
 * time in order, so queries sent before setup finishes simply wait for it.
 */
export function createLocalDb() {
  const client = new DevPGlite();
  const dir = path.join(process.cwd(), "drizzle");
  const journal = JSON.parse(readFileSync(path.join(dir, "meta", "_journal.json"), "utf8")) as { entries: { tag: string }[] };
  const migrations = journal.entries.map((e) => readFileSync(path.join(dir, `${e.tag}.sql`), "utf8").replaceAll("--> statement-breakpoint", ""));

  // Straight to PGlite (not through requestTime): setup must be first in line,
  // even when the first query comes from a prerender that never continues.
  const setup = PGlite.prototype.exec
    .call(
      client,
      [
        // Supabase owns auth.users; a stub lets the migrations apply. Logins
        // still go through Supabase Auth, so drop the foreign key to it after.
        `CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);`,
        ...migrations,
        `ALTER TABLE profiles DROP CONSTRAINT profiles_id_users_id_fk;`,
        `INSERT INTO profiles (id, username, display_name) VALUES ('${TEST_USER.id}', '${TEST_USER.username}', '${TEST_USER.displayName}');`,
      ].join("\n"),
    )
    .then(() => console.log("[db] Lokale dev-database klaar (in-memory, leeg bij elke herstart)."))
    .catch((error) => console.error("[db] Lokale dev-database opzetten mislukt", error));
  void setup;

  return drizzle({ client, schema });
}
