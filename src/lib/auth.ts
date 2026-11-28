import "server-only";
import type { User } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { getDb, schema } from "@/db";
import { DEV_USER_COOKIE, IS_DEV, TEST_USER, USE_LOCAL_DB } from "@/lib/dev";
import { createSupabaseServer } from "@/lib/supabase/server";

/**
 * The logged-in user's id, or null. Verifies the JWT (locally, with the
 * project's signing key), never trusts the cookie alone. Cached per request.
 */
export const getCurrentUserId = cache(async (): Promise<string | null> => {
  // Dev only: the test account, logged in with a cookie instead of Discord.
  if (IS_DEV && (await cookies()).get(DEV_USER_COOKIE)?.value === TEST_USER.id) return TEST_USER.id;

  const supabase = await createSupabaseServer();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub ?? null;
  if (id && USE_LOCAL_DB) await ensureLocalProfile(id, supabase);
  return id;
});

/**
 * The local dev database is wiped on every restart, but the Discord session
 * cookie survives it. Recreate the profile from Supabase Auth when missing.
 */
async function ensureLocalProfile(id: string, supabase: Awaited<ReturnType<typeof createSupabaseServer>>) {
  const [existing] = await getDb().select({ id: schema.profiles.id }).from(schema.profiles).where(eq(schema.profiles.id, id)).limit(1);
  if (existing) return;
  const { data } = await supabase.auth.getUser();
  if (data.user?.id === id) await syncProfile(data.user);
}

/** The logged-in player's profile, or null. Cached per request (layout + page share it). */
export const getCurrentUser = cache(async (): Promise<schema.Profile | null> => {
  const id = await getCurrentUserId();
  if (!id) return null;
  const [profile] = await getDb().select().from(schema.profiles).where(eq(schema.profiles.id, id)).limit(1);
  return profile ?? null;
});

/** Create the profile on first login; refresh name and avatar from Discord afterwards. */
export async function syncProfile(user: User): Promise<schema.Profile> {
  const meta = user.user_metadata ?? {};
  const discordName = String(meta.full_name ?? meta.name ?? meta.user_name ?? "speler").replace(/#0$/, "");
  const displayName = String(meta.custom_claims?.global_name ?? discordName);
  const avatarUrl = typeof meta.avatar_url === "string" ? meta.avatar_url : null;
  const discordId = typeof meta.provider_id === "string" ? meta.provider_id : null;

  const db = getDb();
  const [existing] = await db.select().from(schema.profiles).where(eq(schema.profiles.id, user.id)).limit(1);
  if (existing) {
    const [updated] = await db
      .update(schema.profiles)
      .set({ displayName, avatarUrl, discordId, updatedAt: new Date() })
      .where(eq(schema.profiles.id, user.id))
      .returning();
    return updated;
  }

  const base = slug(discordName) || "speler";
  for (let attempt = 0; attempt < 20; attempt++) {
    const username = attempt === 0 ? base : `${base}${Math.floor(Math.random() * 9000) + 1000}`;
    const [created] = await db
      .insert(schema.profiles)
      .values({ id: user.id, username, displayName, avatarUrl, discordId })
      .onConflictDoNothing()
      .returning();
    if (created) return created;
  }
  throw new Error("Could not pick a unique username");
}

function slug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "")
    .slice(0, 24);
}

/** Only allow redirects to our own paths. */
export function safeNext(next: string | null | undefined): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}
