import "server-only";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { applyAction, isBotId, pendingBotVotes, viewForPlayer, type GameAction, type GameEvent, type GameState, type Placement } from "@/engine";
import { botName } from "@/lib/bots";
import { computeBotAction } from "@/lib/botRunner";
import { serverLexicon } from "@/lib/lexicon";
import { gameTopic, notify } from "@/lib/realtime";
import { finalizeGame } from "@/lib/stats";
import type { ActionOutcome, GamePlayerInfo, OnlineGameView } from "@/lib/types";

async function playerInfo(gameId: string): Promise<GamePlayerInfo[]> {
  return getDb()
    .select({
      id: schema.profiles.id,
      displayName: schema.profiles.displayName,
      username: schema.profiles.username,
      avatarUrl: schema.profiles.avatarUrl,
      ratingBefore: schema.gamePlayers.ratingBefore,
      ratingAfter: schema.gamePlayers.ratingAfter,
    })
    .from(schema.gamePlayers)
    .innerJoin(schema.profiles, eq(schema.profiles.id, schema.gamePlayers.userId))
    .where(eq(schema.gamePlayers.gameId, gameId))
    .orderBy(asc(schema.gamePlayers.seat));
}

function toView(
  game: { id: string; lobbyId: string | null },
  version: number,
  state: GameState,
  viewerId: string,
  players: GamePlayerInfo[],
): OnlineGameView {
  const isPlayer = state.players.some((p) => p.id === viewerId);
  return {
    id: game.id,
    lobbyId: game.lobbyId,
    version,
    view: viewForPlayer(state, isPlayer ? viewerId : null),
    players,
    serverNow: Date.now(),
  };
}

/** Anyone logged in may watch; only players see their own rack. */
export async function loadGame(gameId: string, viewerId: string): Promise<OnlineGameView | null> {
  if (!/^[0-9a-f-]{36}$/i.test(gameId)) return null;
  // Both queries at once: halves the wait for every refresh after a ping.
  const [[game], players] = await Promise.all([
    getDb().select().from(schema.games).where(eq(schema.games.id, gameId)).limit(1),
    playerInfo(gameId),
  ]);
  if (!game) return null;
  return toView(game, game.version, game.state, viewerId, players);
}

export async function brabbelboekKeys(): Promise<Set<string>> {
  const rows = await getDb().select({ key: schema.brabbelWords.key }).from(schema.brabbelWords);
  return new Set(rows.map((r) => r.key));
}

export async function performAction(gameId: string, userId: string, raw: unknown): Promise<ActionOutcome> {
  const action = sanitizeAction(raw, userId);
  if (!action) return { ok: false, error: { code: "bad-action", message: "Ongeldige actie." } };
  return mutateGame(gameId, userId, () => action);
}

/** Any player's client may ask the server to play the bot whose turn it is. */
export async function playBotTurn(gameId: string, userId: string): Promise<ActionOutcome> {
  return mutateGame(gameId, userId, (state, brabbelboek) => {
    const current = state.players[state.currentPlayerIndex]?.id;
    if (state.status !== "playing" || !current || !isBotId(current)) return null;
    return computeBotAction(state, current, brabbelboek);
  });
}

/**
 * Lock the game row, decide an action from the fresh state, apply it, let bots
 * vote on any dispute it opened, save, then ping the other players.
 */
async function mutateGame(
  gameId: string,
  userId: string,
  decide: (state: GameState, brabbelboek: Set<string>) => GameAction | null,
): Promise<ActionOutcome> {
  if (!/^[0-9a-f-]{36}$/i.test(gameId)) return { ok: false, error: { code: "not-found", message: "Dit spel bestaat niet." } };
  const brabbelboek = await brabbelboekKeys();
  const db = getDb();

  const result = await db.transaction(async (tx) => {
    const [game] = await tx.select().from(schema.games).where(eq(schema.games.id, gameId)).for("update").limit(1);
    if (!game) return { ok: false as const, error: { code: "not-found", message: "Dit spel bestaat niet." } };
    if (!game.state.players.some((p) => p.id === userId)) {
      return { ok: false as const, error: { code: "not-a-player", message: "Je speelt niet mee in dit spel." } };
    }

    const action = decide(game.state, brabbelboek);
    if (!action) return { ok: false as const, error: { code: "nothing-to-do", message: "Er valt nu niets te doen." } };

    const ctx = { now: Date.now(), lexicon: serverLexicon, brabbelboek };
    const applied = applyAction(game.state, action, ctx);
    if (!applied.ok) return applied;
    let state = applied.state;
    const events = [...applied.events];
    for (const vote of pendingBotVotes(state, ctx)) {
      const r = applyAction(state, vote, ctx);
      if (r.ok) {
        state = r.state;
        events.push(...r.events);
      }
    }

    // A rejected play only changes lastRejection; still a new version for the player.
    const version = game.version + 1;
    const ended = state.status === "ended";
    await tx
      .update(schema.games)
      .set({
        state,
        version,
        status: ended ? "ended" : "playing",
        updatedAt: new Date(),
        // Votes after the game must not move the end time.
        ...(ended && game.status !== "ended" ? { endedAt: new Date() } : {}),
      })
      .where(eq(schema.games.id, gameId));

    await sideEffects(tx, gameId, state, events);
    return { ok: true as const, state, version, lobbyId: game.lobbyId, events };
  });

  if (!result.ok) return result;

  // Others only need to know when the public state changed.
  const onlyRejected = result.events.every((e) => e.type === "move-rejected");
  if (!onlyRejected) notify(gameTopic(gameId), { version: result.version });

  return {
    ok: true,
    events: result.events,
    game: toView({ id: gameId, lobbyId: result.lobbyId }, result.version, result.state, userId, await playerInfo(gameId)),
  };
}

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

async function sideEffects(tx: Tx, gameId: string, state: GameState, events: GameEvent[]) {
  for (const e of events) {
    // Only the word the players chose after the game goes into the Brabbelboek for good.
    if (e.type === "brabbel-chosen") {
      const addedBy = isBotId(e.word.playerId) ? null : e.word.playerId;
      await tx
        .insert(schema.brabbelWords)
        .values({ key: e.word.key, display: e.word.display, addedBy, gameId })
        .onConflictDoNothing();
    }
    if (e.type === "game-ended") await finalizeGame(tx, gameId, state);
  }
}

/** Validate the shape of a client action and force the acting player to be the logged-in user. */
function sanitizeAction(raw: unknown, userId: string): GameAction | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  switch (a.type) {
    case "play": {
      if (!Array.isArray(a.placements) || a.placements.length === 0 || a.placements.length > 10) return null;
      const placements: Placement[] = [];
      for (const p of a.placements as Record<string, unknown>[]) {
        if (typeof p?.tileId !== "string" || !Number.isInteger(p.row) || !Number.isInteger(p.col)) return null;
        if (p.blankLetter !== undefined && (typeof p.blankLetter !== "string" || p.blankLetter.length > 2)) return null;
        placements.push({
          tileId: p.tileId,
          row: p.row as number,
          col: p.col as number,
          ...(p.blankLetter !== undefined ? { blankLetter: p.blankLetter as string } : {}),
        });
      }
      return { type: "play", playerId: userId, placements };
    }
    case "exchange":
      if (!Array.isArray(a.tileIds) || a.tileIds.length > 10 || !a.tileIds.every((t) => typeof t === "string")) return null;
      return { type: "exchange", playerId: userId, tileIds: a.tileIds as string[] };
    case "pass":
    case "resign":
    case "dispute":
      return { type: a.type, playerId: userId };
    case "vote":
      return { type: "vote", playerId: userId, approve: a.approve === true };
    case "brabbelVote":
      if (typeof a.key !== "string" || a.key.length > 20) return null;
      return { type: "brabbelVote", playerId: userId, key: a.key };
    case "timeout":
    case "resolveDispute":
    case "resolveBrabbelVote":
      return { type: a.type };
    default:
      return null;
  }
}

/** Running and recent games of a user, newest first. */
export async function listGamesFor(userId: string) {
  const db = getDb();
  const mine = await db
    .select({ gameId: schema.gamePlayers.gameId })
    .from(schema.gamePlayers)
    .where(eq(schema.gamePlayers.userId, userId));
  if (mine.length === 0) return [];
  const games = await db
    .select({ id: schema.games.id, status: schema.games.status, state: schema.games.state, updatedAt: schema.games.updatedAt })
    .from(schema.games)
    .where(inArray(schema.games.id, mine.map((m) => m.gameId)))
    .orderBy(desc(schema.games.updatedAt))
    .limit(10);
  const people = await db
    .select({ gameId: schema.gamePlayers.gameId, id: schema.profiles.id, displayName: schema.profiles.displayName })
    .from(schema.gamePlayers)
    .innerJoin(schema.profiles, eq(schema.profiles.id, schema.gamePlayers.userId))
    .where(inArray(schema.gamePlayers.gameId, games.map((g) => g.id)));
  return games.map((g) => ({
    id: g.id,
    status: g.status,
    updatedAt: g.updatedAt,
    myTurn: g.status === "playing" && g.state.players[g.state.currentPlayerIndex]?.id === userId,
    players: g.state.players.map((p) => ({
      name: isBotId(p.id) ? botName(p.id) : (people.find((x) => x.gameId === g.id && x.id === p.id)?.displayName ?? "?"),
      score: p.score,
      isWinner: g.state.winnerIds.includes(p.id),
    })),
  }));
}
