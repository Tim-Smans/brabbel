import "server-only";
import { and, asc, desc, eq, gt, inArray, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { lobbyTopic, notify, userTopic } from "@/lib/realtime";
import type { ChatMessage, FriendsOverview, InviteView, PlayerInfo } from "@/lib/types";

export class SocialError extends Error {}

const profileColumns = {
  id: schema.profiles.id,
  displayName: schema.profiles.displayName,
  username: schema.profiles.username,
  avatarUrl: schema.profiles.avatarUrl,
};

// --- chat --------------------------------------------------------------------

async function requireLobbyMember(lobbyId: string, userId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(lobbyId)) throw new SocialError("Onbekende lobby.");
  const [row] = await getDb()
    .select({ userId: schema.lobbyPlayers.userId })
    .from(schema.lobbyPlayers)
    .where(and(eq(schema.lobbyPlayers.lobbyId, lobbyId), eq(schema.lobbyPlayers.userId, userId)))
    .limit(1);
  if (!row) throw new SocialError("Je zit niet in deze lobby.");
}

export const MAX_CHAT_LENGTH = 300;

export async function sendChat(lobbyId: string, userId: string, raw: string) {
  const text = raw.trim().slice(0, MAX_CHAT_LENGTH);
  if (!text) return;
  await requireLobbyMember(lobbyId, userId);
  await getDb().insert(schema.chatMessages).values({ lobbyId, userId, text });
  notify(lobbyTopic(lobbyId), {}, "chat");
}

/** Messages after `afterId`, oldest first (last 100 when starting fresh). */
export async function listChat(lobbyId: string, userId: string, afterId = 0): Promise<ChatMessage[]> {
  await requireLobbyMember(lobbyId, userId);
  const rows = await getDb()
    .select({
      id: schema.chatMessages.id,
      userId: schema.chatMessages.userId,
      text: schema.chatMessages.text,
      createdAt: schema.chatMessages.createdAt,
    })
    .from(schema.chatMessages)
    .where(and(eq(schema.chatMessages.lobbyId, lobbyId), gt(schema.chatMessages.id, afterId)))
    .orderBy(desc(schema.chatMessages.id))
    .limit(100);
  return rows.reverse().map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
}

// --- friends -----------------------------------------------------------------

export async function friendsOverview(userId: string): Promise<FriendsOverview> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.friendships)
    .where(or(eq(schema.friendships.requesterId, userId), eq(schema.friendships.addresseeId, userId)));
  const otherIds = rows.map((r) => (r.requesterId === userId ? r.addresseeId : r.requesterId));
  const people = otherIds.length ? await db.select(profileColumns).from(schema.profiles).where(inArray(schema.profiles.id, otherIds)) : [];
  const byId = new Map(people.map((p) => [p.id, p]));
  const overview: FriendsOverview = { friends: [], incoming: [], outgoing: [] };
  for (const r of rows) {
    const other = byId.get(r.requesterId === userId ? r.addresseeId : r.requesterId);
    if (!other) continue;
    if (r.status === "accepted") overview.friends.push(other);
    else if (r.addresseeId === userId) overview.incoming.push(other);
    else overview.outgoing.push(other);
  }
  overview.friends.sort((a, b) => a.displayName.localeCompare(b.displayName));
  return overview;
}

export async function sendFriendRequest(userId: string, rawUsername: string) {
  const username = rawUsername.trim().replace(/^@/, "").toLowerCase();
  const db = getDb();
  const [other] = await db.select(profileColumns).from(schema.profiles).where(eq(schema.profiles.username, username)).limit(1);
  if (!other) throw new SocialError(`Niemand gevonden met gebruikersnaam @${username}.`);
  if (other.id === userId) throw new SocialError("Jezelf toevoegen is een beetje eenzaam.");

  const [existing] = await db
    .select()
    .from(schema.friendships)
    .where(
      or(
        and(eq(schema.friendships.requesterId, userId), eq(schema.friendships.addresseeId, other.id)),
        and(eq(schema.friendships.requesterId, other.id), eq(schema.friendships.addresseeId, userId)),
      ),
    )
    .limit(1);

  if (existing?.status === "accepted") throw new SocialError(`Jullie zijn al vrienden.`);
  if (existing && existing.requesterId === other.id) {
    // They already asked us: asking back means yes.
    await acceptFriend(userId, other.id);
    return;
  }
  if (existing) throw new SocialError("Je verzoek staat al open.");

  // Asking explicitly overrides an earlier "not this person".
  await clearDismissals(userId, other.id);
  await db.insert(schema.friendships).values({ requesterId: userId, addresseeId: other.id });
  notify(userTopic(other.id), {}, "friends");
}

export async function acceptFriend(userId: string, requesterId: string) {
  const updated = await getDb()
    .update(schema.friendships)
    .set({ status: "accepted" })
    .where(and(eq(schema.friendships.requesterId, requesterId), eq(schema.friendships.addresseeId, userId)))
    .returning();
  if (updated.length === 0) throw new SocialError("Dit verzoek bestaat niet meer.");
  notify(userTopic(requesterId), {}, "friends");
}

async function clearDismissals(a: string, b: string) {
  await getDb()
    .delete(schema.friendDismissals)
    .where(
      or(
        and(eq(schema.friendDismissals.userId, a), eq(schema.friendDismissals.otherId, b)),
        and(eq(schema.friendDismissals.userId, b), eq(schema.friendDismissals.otherId, a)),
      ),
    );
}

/**
 * Decline, cancel or unfriend: removes the pair in either direction, and
 * remembers it so Discord matching does not re-add them at the next login.
 */
export async function removeFriend(userId: string, otherId: string) {
  await getDb().insert(schema.friendDismissals).values({ userId, otherId }).onConflictDoNothing();
  await getDb()
    .delete(schema.friendships)
    .where(
      or(
        and(eq(schema.friendships.requesterId, userId), eq(schema.friendships.addresseeId, otherId)),
        and(eq(schema.friendships.requesterId, otherId), eq(schema.friendships.addresseeId, userId)),
      ),
    );
  notify(userTopic(otherId), {}, "friends");
}

async function areFriends(a: string, b: string) {
  const [row] = await getDb()
    .select({ status: schema.friendships.status })
    .from(schema.friendships)
    .where(
      and(
        eq(schema.friendships.status, "accepted"),
        or(
          and(eq(schema.friendships.requesterId, a), eq(schema.friendships.addresseeId, b)),
          and(eq(schema.friendships.requesterId, b), eq(schema.friendships.addresseeId, a)),
        ),
      ),
    )
    .limit(1);
  return Boolean(row);
}

// --- invites -----------------------------------------------------------------

const INVITE_TTL_MS = 60 * 60 * 1000;

export async function inviteToLobby(lobbyId: string, fromId: string, toId: string) {
  await requireLobbyMember(lobbyId, fromId);
  if (!(await areFriends(fromId, toId))) throw new SocialError("Je kunt alleen vrienden uitnodigen.");
  await getDb().insert(schema.invites).values({ lobbyId, fromId, toId });
  notify(userTopic(toId), {}, "invite");
}

/** Recent invites to open lobbies the user is not in yet. */
export async function pendingInvites(userId: string): Promise<InviteView[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: schema.invites.id,
      code: schema.lobbies.code,
      lobbyId: schema.lobbies.id,
      status: schema.lobbies.status,
      createdAt: schema.invites.createdAt,
      from: profileColumns,
    })
    .from(schema.invites)
    .innerJoin(schema.lobbies, eq(schema.lobbies.id, schema.invites.lobbyId))
    .innerJoin(schema.profiles, eq(schema.profiles.id, schema.invites.fromId))
    .where(and(eq(schema.invites.toId, userId), gt(schema.invites.createdAt, new Date(Date.now() - INVITE_TTL_MS))))
    .orderBy(asc(schema.invites.createdAt));

  const open = rows.filter((r) => r.status === "open");
  if (open.length === 0) return [];
  const mine = await db
    .select({ lobbyId: schema.lobbyPlayers.lobbyId })
    .from(schema.lobbyPlayers)
    .where(and(eq(schema.lobbyPlayers.userId, userId), inArray(schema.lobbyPlayers.lobbyId, open.map((r) => r.lobbyId))));
  const joined = new Set(mine.map((m) => m.lobbyId));

  // One invite per lobby (the newest).
  const byLobby = new Map<string, InviteView>();
  for (const r of open) {
    if (joined.has(r.lobbyId)) continue;
    byLobby.set(r.lobbyId, { id: r.id, code: r.code, from: r.from as PlayerInfo, createdAt: r.createdAt.toISOString() });
  }
  return [...byLobby.values()];
}

export async function dismissInvite(userId: string, inviteId: number) {
  await getDb().delete(schema.invites).where(and(eq(schema.invites.id, inviteId), eq(schema.invites.toId, userId)));
}
