import "server-only";
import { randomInt } from "node:crypto";
import { and, asc, eq, lt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  BOT_LEVELS,
  createGame,
  DEFAULT_FEATURES,
  isBotId,
  languagesOf,
  normalizeLanguages,
  resolveSettings,
  type BotLevel,
  type FeatureFlags,
  type LegacyLanguage,
} from "@/engine";
import { newBotId } from "@/lib/bots";
import type { SettingsInput } from "@/engine/settings";
import { gameTopic, lobbyTopic, notify } from "@/lib/realtime";
import { MAX_LOBBY_PLAYERS, TURN_TIMER_OPTIONS, type LobbyView } from "@/lib/types";

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export class LobbyError extends Error {}

function newCode(): string {
  return Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

export const DEFAULT_LOBBY_SETTINGS: SettingsInput = {
  languages: ["nl"],
  turnSeconds: 120,
  disputeSeconds: 30,
  features: DEFAULT_FEATURES,
};

const STALE_LOBBY_MS = 24 * 60 * 60 * 1000;

export async function createLobby(userId: string): Promise<string> {
  const db = getDb();
  // Opportunistic cleanup: lobbies that never started within a day are dead.
  await db
    .delete(schema.lobbies)
    .where(and(eq(schema.lobbies.status, "open"), lt(schema.lobbies.createdAt, new Date(Date.now() - STALE_LOBBY_MS))));
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newCode();
    const [lobby] = await db
      .insert(schema.lobbies)
      .values({ code, hostId: userId, settings: DEFAULT_LOBBY_SETTINGS })
      .onConflictDoNothing()
      .returning();
    if (lobby) {
      await db.insert(schema.lobbyPlayers).values({ lobbyId: lobby.id, userId, ready: true });
      return code;
    }
  }
  throw new LobbyError("Kon geen lobbycode maken.");
}

export async function getLobbyView(code: string): Promise<LobbyView | null> {
  const db = getDb();
  const [lobby] = await db.select().from(schema.lobbies).where(eq(schema.lobbies.code, code.toUpperCase())).limit(1);
  if (!lobby) return null;
  const players = await db
    .select({
      id: schema.profiles.id,
      displayName: schema.profiles.displayName,
      username: schema.profiles.username,
      avatarUrl: schema.profiles.avatarUrl,
      ready: schema.lobbyPlayers.ready,
    })
    .from(schema.lobbyPlayers)
    .innerJoin(schema.profiles, eq(schema.profiles.id, schema.lobbyPlayers.userId))
    .where(eq(schema.lobbyPlayers.lobbyId, lobby.id))
    .orderBy(asc(schema.lobbyPlayers.joinedAt));
  return {
    id: lobby.id,
    code: lobby.code,
    hostId: lobby.hostId,
    status: lobby.status,
    settings: lobby.settings,
    gameId: lobby.gameId,
    players,
    bots: lobby.bots,
  };
}

const seatsTaken = (lobby: LobbyView) => lobby.players.length + lobby.bots.length;

export async function addBot(code: string, userId: string, level: unknown) {
  const lobby = await requireOpenLobby(code);
  if (lobby.hostId !== userId) throw new LobbyError("Alleen de host kan bots toevoegen.");
  if (seatsTaken(lobby) >= MAX_LOBBY_PLAYERS) throw new LobbyError("De lobby is vol.");
  const botLevelValue: BotLevel = BOT_LEVELS.includes(level as BotLevel) ? (level as BotLevel) : "normal";
  const bots = [...lobby.bots, newBotId(botLevelValue, lobby.bots)];
  await getDb().update(schema.lobbies).set({ bots }).where(eq(schema.lobbies.id, lobby.id));
  notify(lobbyTopic(lobby.id), {});
}

export async function removeBot(code: string, userId: string, botId: unknown) {
  const lobby = await requireOpenLobby(code);
  if (lobby.hostId !== userId) throw new LobbyError("Alleen de host kan bots verwijderen.");
  await getDb()
    .update(schema.lobbies)
    .set({ bots: lobby.bots.filter((b) => b !== botId) })
    .where(eq(schema.lobbies.id, lobby.id));
  notify(lobbyTopic(lobby.id), {});
}

async function requireOpenLobby(code: string) {
  const lobby = await getLobbyView(code);
  if (!lobby) throw new LobbyError("Deze lobby bestaat niet.");
  if (lobby.status !== "open") throw new LobbyError("Dit spel is al begonnen.");
  return lobby;
}

export async function joinLobby(code: string, userId: string) {
  const lobby = await requireOpenLobby(code);
  if (lobby.players.some((p) => p.id === userId)) return;
  if (seatsTaken(lobby) >= MAX_LOBBY_PLAYERS) throw new LobbyError("Deze lobby is vol.");
  await getDb().insert(schema.lobbyPlayers).values({ lobbyId: lobby.id, userId }).onConflictDoNothing();
  notify(lobbyTopic(lobby.id), {});
}

export async function leaveLobby(code: string, userId: string) {
  const lobby = await requireOpenLobby(code);
  const db = getDb();
  await db
    .delete(schema.lobbyPlayers)
    .where(and(eq(schema.lobbyPlayers.lobbyId, lobby.id), eq(schema.lobbyPlayers.userId, userId)));
  const rest = lobby.players.filter((p) => p.id !== userId);
  if (rest.length === 0) {
    await db.delete(schema.lobbies).where(eq(schema.lobbies.id, lobby.id));
  } else if (lobby.hostId === userId) {
    await db.update(schema.lobbies).set({ hostId: rest[0].id }).where(eq(schema.lobbies.id, lobby.id));
  }
  notify(lobbyTopic(lobby.id), {});
}

export async function setReady(code: string, userId: string, ready: boolean) {
  const lobby = await requireOpenLobby(code);
  await getDb()
    .update(schema.lobbyPlayers)
    .set({ ready })
    .where(and(eq(schema.lobbyPlayers.lobbyId, lobby.id), eq(schema.lobbyPlayers.userId, userId)));
  notify(lobbyTopic(lobby.id), {});
}

/** Only known fields with sane values get through; everything else falls back to defaults. */
export function sanitizeSettings(input: unknown): SettingsInput {
  const raw = (input ?? {}) as Record<string, unknown>;
  const features = (raw.features ?? {}) as Partial<Record<keyof FeatureFlags, unknown>>;
  // Old lobbies store a single `language`; Japanese can only be played on its own.
  const legacy = ["nl", "en", "mix"].includes(raw.language as string) ? (raw.language as LegacyLanguage) : undefined;
  let languages = languagesOf({ languages: Array.isArray(raw.languages) ? normalizeLanguages(raw.languages) : [], language: legacy });
  if (languages.includes("ja") && languages.length > 1) languages = languages.filter((l) => l !== "ja");
  const turnSeconds = TURN_TIMER_OPTIONS.includes(raw.turnSeconds as never) ? (raw.turnSeconds as number) : 120;
  const settings: SettingsInput = {
    languages,
    turnSeconds,
    disputeSeconds: 30,
    features: {
      disputes: features.disputes !== false,
      brabbelboek: features.brabbelboek !== false,
      failedDisputePenalty: features.failedDisputePenalty === "none" ? "none" : "lose-turn",
      bilingualBonus: languages.length > 1 && features.bilingualBonus === 10 ? 10 : 0,
    },
  };
  resolveSettings(settings); // final check
  return settings;
}

export async function updateSettings(code: string, userId: string, input: unknown) {
  const lobby = await requireOpenLobby(code);
  if (lobby.hostId !== userId) throw new LobbyError("Alleen de host kan de regels aanpassen.");
  const db = getDb();
  await db.update(schema.lobbies).set({ settings: sanitizeSettings(input) }).where(eq(schema.lobbies.id, lobby.id));
  // New rules: everybody confirms again.
  await db
    .update(schema.lobbyPlayers)
    .set({ ready: false })
    .where(eq(schema.lobbyPlayers.lobbyId, lobby.id));
  await db
    .update(schema.lobbyPlayers)
    .set({ ready: true })
    .where(and(eq(schema.lobbyPlayers.lobbyId, lobby.id), eq(schema.lobbyPlayers.userId, userId)));
  notify(lobbyTopic(lobby.id), {});
}

export async function startGame(code: string, userId: string): Promise<string> {
  const lobby = await requireOpenLobby(code);
  if (lobby.hostId !== userId) throw new LobbyError("Alleen de host kan het spel starten.");
  if (seatsTaken(lobby) < 2) throw new LobbyError("Je hebt minstens 2 spelers nodig (of een bot).");
  if (lobby.players.some((p) => !p.ready && p.id !== userId)) throw new LobbyError("Nog niet iedereen is klaar.");

  // Random seating; bots play along but only humans get a game_players row.
  const order = [...lobby.players.map((p) => p.id), ...lobby.bots];
  for (let i = order.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const state = createGame({ playerIds: order, settings: lobby.settings, seed: randomInt(2 ** 31), now: Date.now() });

  const gameId = await getDb().transaction(async (tx) => {
    // Guard against a double click: only one start can flip the lobby.
    const flipped = await tx
      .update(schema.lobbies)
      .set({ status: "started" })
      .where(and(eq(schema.lobbies.id, lobby.id), eq(schema.lobbies.status, "open")))
      .returning({ id: schema.lobbies.id });
    if (flipped.length === 0) throw new LobbyError("Dit spel is al begonnen.");

    const [game] = await tx.insert(schema.games).values({ lobbyId: lobby.id, state }).returning({ id: schema.games.id });
    await tx
      .insert(schema.gamePlayers)
      .values(order.map((id, seat) => ({ gameId: game.id, userId: id, seat })).filter((row) => !isBotId(row.userId)));
    await tx.update(schema.lobbies).set({ gameId: game.id }).where(eq(schema.lobbies.id, lobby.id));
    return game.id;
  });

  notify(lobbyTopic(lobby.id), { gameId });
  notify(gameTopic(gameId), { version: 1 });
  return gameId;
}
