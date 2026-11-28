import "server-only";
import { and, eq, inArray, ne, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb, schema } from "@/db";
import { notify, userTopic } from "@/lib/realtime";
import type { FriendSuggestion } from "@/lib/types";

/** Sharing a server this small (or smaller) makes you friends automatically. */
export const AUTO_FRIEND_MAX_MEMBERS = 50;

interface DiscordGuild {
  id: string;
  name: string;
  approximate_member_count?: number;
}

/**
 * Called right after login with the Discord access token: store the user's
 * servers and auto-friend everyone sharing a small one. Failures are logged and
 * ignored, logging in must never break because of this.
 */
export async function syncDiscordGuilds(userId: string, providerToken: string | null | undefined) {
  if (!providerToken) return;
  try {
    const res = await fetch("https://discord.com/api/v10/users/@me/guilds?with_counts=true", {
      headers: { Authorization: `Bearer ${providerToken}` },
      cache: "no-store",
    });
    if (!res.ok) {
      console.warn(`[discord] guilds fetch failed: ${res.status}`);
      return;
    }
    const guilds = (await res.json()) as DiscordGuild[];
    const db = getDb();
    await db.transaction(async (tx) => {
      await tx.delete(schema.userGuilds).where(eq(schema.userGuilds.userId, userId));
      if (guilds.length) {
        await tx.insert(schema.userGuilds).values(
          guilds.map((g) => ({ userId, guildId: g.id, name: g.name.slice(0, 100), memberCount: g.approximate_member_count ?? null })),
        );
      }
    });
    await autoFriend(userId);
  } catch (e) {
    console.warn("[discord] guild sync failed", e);
  }
}

/** Others sharing a server with `userId`, with the smallest shared server first. */
async function sharedServers(userId: string) {
  const mine = schema.userGuilds;
  const other = alias(schema.userGuilds, "other");
  const rows = await getDb()
    .select({ otherId: other.userId, guildName: mine.name, memberCount: mine.memberCount })
    .from(mine)
    .innerJoin(other, and(eq(other.guildId, mine.guildId), ne(other.userId, userId)))
    .where(eq(mine.userId, userId));

  const byOther = new Map<string, { guilds: string[]; smallest: number }>();
  for (const r of rows) {
    const entry = byOther.get(r.otherId) ?? { guilds: [], smallest: Infinity };
    entry.guilds.push(r.guildName);
    entry.smallest = Math.min(entry.smallest, r.memberCount ?? Infinity);
    byOther.set(r.otherId, entry);
  }
  return byOther;
}

/** Existing friendships (any status) and dismissals involving `userId`, as a set of other ids. */
async function alreadyLinked(userId: string) {
  const db = getDb();
  const friends = await db
    .select()
    .from(schema.friendships)
    .where(or(eq(schema.friendships.requesterId, userId), eq(schema.friendships.addresseeId, userId)));
  const dismissed = await db
    .select()
    .from(schema.friendDismissals)
    .where(or(eq(schema.friendDismissals.userId, userId), eq(schema.friendDismissals.otherId, userId)));
  return {
    friendships: friends,
    dismissed: new Set(dismissed.map((d) => (d.userId === userId ? d.otherId : d.userId))),
  };
}

async function autoFriend(userId: string) {
  const shared = await sharedServers(userId);
  const { friendships, dismissed } = await alreadyLinked(userId);
  const db = getDb();
  const changed: string[] = [];

  for (const [otherId, info] of shared) {
    if (info.smallest > AUTO_FRIEND_MAX_MEMBERS || dismissed.has(otherId)) continue;
    const existing = friendships.find((f) => f.requesterId === otherId || f.addresseeId === otherId);
    if (existing?.status === "accepted") continue;
    if (existing) {
      await db
        .update(schema.friendships)
        .set({ status: "accepted" })
        .where(and(eq(schema.friendships.requesterId, existing.requesterId), eq(schema.friendships.addresseeId, existing.addresseeId)));
    } else {
      await db.insert(schema.friendships).values({ requesterId: userId, addresseeId: otherId, status: "accepted" }).onConflictDoNothing();
    }
    changed.push(otherId);
  }

  for (const id of changed) notify(userTopic(id), {}, "friends");
}

/** People from your (bigger) Discord servers you're not connected with yet. */
export async function friendSuggestions(userId: string, limit = 12): Promise<FriendSuggestion[]> {
  const shared = await sharedServers(userId);
  const { friendships, dismissed } = await alreadyLinked(userId);
  const linked = new Set(friendships.map((f) => (f.requesterId === userId ? f.addresseeId : f.requesterId)));
  const ids = [...shared.keys()].filter((id) => !linked.has(id) && !dismissed.has(id));
  if (ids.length === 0) return [];

  const people = await getDb()
    .select({
      id: schema.profiles.id,
      displayName: schema.profiles.displayName,
      username: schema.profiles.username,
      avatarUrl: schema.profiles.avatarUrl,
    })
    .from(schema.profiles)
    .where(and(inArray(schema.profiles.id, ids), ne(schema.profiles.id, userId)));

  return people
    .map((p) => ({ ...p, servers: shared.get(p.id)!.guilds }))
    .sort((a, b) => (shared.get(a.id)!.smallest ?? 0) - (shared.get(b.id)!.smallest ?? 0))
    .slice(0, limit);
}

export async function dismissSuggestion(userId: string, otherId: string) {
  await getDb().insert(schema.friendDismissals).values({ userId, otherId }).onConflictDoNothing();
}
