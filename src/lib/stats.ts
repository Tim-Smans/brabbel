import "server-only";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { ordinal, rate, rating } from "openskill";
import { getDb, schema } from "@/db";
import { isBotId, summarizeGame, type GameState } from "@/engine";
import type { PlayerInfo } from "@/lib/types";

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Human-friendly rating: new players start at 1000. */
export function displayRating(mu: number, sigma: number): number {
  return Math.round(1000 + 40 * ordinal({ mu, sigma }));
}

/**
 * Called inside the game transaction when a game ends: stores each player's
 * summary and updates OpenSkill ratings (resigned players rank last).
 */
export async function finalizeGame(tx: Tx, gameId: string, state: GameState) {
  // Bots have no profile and no rating; their places still shape the ranks.
  const summaries = summarizeGame(state).filter((s) => !isBotId(s.playerId));
  const ids = summaries.map((s) => s.playerId);
  const rated = summaries.length >= 2;

  const existing = ids.length ? await tx.select().from(schema.ratings).where(inArray(schema.ratings.userId, ids)).for("update") : [];
  const before = new Map(existing.map((r) => [r.userId, rating({ mu: r.mu, sigma: r.sigma })]));
  const teams = ids.map((id) => [before.get(id) ?? rating()]);
  const after = rated ? rate(teams, { rank: summaries.map((s) => s.rank) }) : teams;

  for (const [i, s] of summaries.entries()) {
    const old = teams[i][0];
    const next = after[i][0];
    if (rated) {
      await tx
        .insert(schema.ratings)
        .values({ userId: s.playerId, mu: next.mu, sigma: next.sigma, games: 1 })
        .onConflictDoUpdate({
          target: schema.ratings.userId,
          set: { mu: next.mu, sigma: next.sigma, games: (existing.find((r) => r.userId === s.playerId)?.games ?? 0) + 1, updatedAt: new Date() },
        });
    }
    await tx
      .update(schema.gamePlayers)
      .set({
        finalScore: s.score,
        rank: s.rank,
        resigned: s.resigned,
        bingos: s.bingos,
        bestMove: s.bestMove,
        bestMoveWords: s.bestMoveWords,
        longestWord: s.longestWord,
        wordsPlayed: s.wordsPlayed,
        ratingBefore: rated ? displayRating(old.mu, old.sigma) : null,
        ratingAfter: rated ? displayRating(next.mu, next.sigma) : null,
      })
      .where(and(eq(schema.gamePlayers.gameId, gameId), eq(schema.gamePlayers.userId, s.playerId)));
  }
}

// --- profile -------------------------------------------------------------------

const profileColumns = {
  id: schema.profiles.id,
  displayName: schema.profiles.displayName,
  username: schema.profiles.username,
  avatarUrl: schema.profiles.avatarUrl,
};

export interface Achievement {
  id: string;
  icon: string;
  title: string;
  description: string;
  unlocked: boolean;
}

export interface ProfileStats {
  profile: PlayerInfo;
  rating: number | null;
  games: number;
  wins: number;
  avgScore: number;
  highScore: number;
  bingos: number;
  bestMove: { score: number; words: string } | null;
  longestWord: string | null;
  brabbelWords: string[];
  recent: {
    gameId: string;
    endedAt: string | null;
    rank: number;
    score: number;
    ratingDelta: number | null;
    opponents: { name: string; score: number }[];
  }[];
  headToHead: { opponent: PlayerInfo; games: number; wins: number; losses: number }[];
  achievements: Achievement[];
}

export async function profileStats(username: string): Promise<ProfileStats | null> {
  const db = getDb();
  const [profile] = await db.select(profileColumns).from(schema.profiles).where(eq(schema.profiles.username, username.toLowerCase())).limit(1);
  if (!profile) return null;

  const mine = await db
    .select({
      gameId: schema.gamePlayers.gameId,
      rank: schema.gamePlayers.rank,
      score: schema.gamePlayers.finalScore,
      resigned: schema.gamePlayers.resigned,
      bingos: schema.gamePlayers.bingos,
      bestMove: schema.gamePlayers.bestMove,
      bestMoveWords: schema.gamePlayers.bestMoveWords,
      longestWord: schema.gamePlayers.longestWord,
      ratingBefore: schema.gamePlayers.ratingBefore,
      ratingAfter: schema.gamePlayers.ratingAfter,
      endedAt: schema.games.endedAt,
    })
    .from(schema.gamePlayers)
    .innerJoin(schema.games, eq(schema.games.id, schema.gamePlayers.gameId))
    .where(and(eq(schema.gamePlayers.userId, profile.id), eq(schema.games.status, "ended"), isNotNull(schema.gamePlayers.rank)))
    .orderBy(desc(schema.games.endedAt));

  const gameIds = mine.map((g) => g.gameId);
  const others = gameIds.length
    ? await db
        .select({ gameId: schema.gamePlayers.gameId, rank: schema.gamePlayers.rank, score: schema.gamePlayers.finalScore, ...profileColumns })
        .from(schema.gamePlayers)
        .innerJoin(schema.profiles, eq(schema.profiles.id, schema.gamePlayers.userId))
        .where(inArray(schema.gamePlayers.gameId, gameIds))
    : [];

  const [ratingRow] = await db.select().from(schema.ratings).where(eq(schema.ratings.userId, profile.id)).limit(1);
  const brabbel = await db
    .select({ display: schema.brabbelWords.display })
    .from(schema.brabbelWords)
    .where(eq(schema.brabbelWords.addedBy, profile.id))
    .orderBy(desc(schema.brabbelWords.createdAt));

  const games = mine.length;
  const won = (g: (typeof mine)[number]) => g.rank === 1 && !g.resigned;
  const wins = mine.filter(won).length;
  const scores = mine.map((g) => g.score ?? 0);
  const best = mine.reduce<(typeof mine)[number] | null>((a, g) => ((g.bestMove ?? 0) > (a?.bestMove ?? 0) ? g : a), null);
  const longestWord = mine
    .map((g) => g.longestWord)
    .filter((w): w is string => Boolean(w))
    .reduce<string | null>((a, w) => (!a || w.replaceAll("IJ", "Ĳ").length > a.replaceAll("IJ", "Ĳ").length ? w : a), null);
  const bingos = mine.reduce((sum, g) => sum + (g.bingos ?? 0), 0);

  // Head-to-head: in every shared game, who finished higher?
  const h2h = new Map<string, { opponent: PlayerInfo; games: number; wins: number; losses: number }>();
  for (const g of mine) {
    for (const o of others) {
      if (o.gameId !== g.gameId || o.id === profile.id) continue;
      const entry = h2h.get(o.id) ?? {
        opponent: { id: o.id, displayName: o.displayName, username: o.username, avatarUrl: o.avatarUrl },
        games: 0,
        wins: 0,
        losses: 0,
      };
      entry.games++;
      if ((g.rank ?? 99) < (o.rank ?? 99)) entry.wins++;
      else if ((g.rank ?? 99) > (o.rank ?? 99)) entry.losses++;
      h2h.set(o.id, entry);
    }
  }

  let streak = 0;
  let bestStreak = 0;
  for (const g of [...mine].reverse()) {
    streak = won(g) ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
  }

  const bestMove = best && best.bestMove ? { score: best.bestMove, words: best.bestMoveWords ?? "" } : null;
  const longestLength = longestWord ? longestWord.replaceAll("IJ", "Ĳ").length : 0;

  const achievements: Achievement[] = [
    { id: "first", icon: "🎲", title: "Eerste potje", description: "Speel je eerste spel uit.", unlocked: games >= 1 },
    { id: "win", icon: "🏆", title: "Winnaar", description: "Win een spel.", unlocked: wins >= 1 },
    { id: "bingo", icon: "🎯", title: "Bingo!", description: "Leg al je 7 stenen in één zet.", unlocked: bingos >= 1 },
    { id: "fifty", icon: "💥", title: "Knaller", description: "Scoor 50+ punten in één zet.", unlocked: (bestMove?.score ?? 0) >= 50 },
    { id: "hundred", icon: "🌋", title: "Monsterzet", description: "Scoor 100+ punten in één zet.", unlocked: (bestMove?.score ?? 0) >= 100 },
    { id: "long", icon: "🐍", title: "Woordslang", description: "Leg een woord van 8+ letters.", unlocked: longestLength >= 8 },
    { id: "brabbel", icon: "📖", title: "Brabbelaar", description: "Krijg een woord in het Brabbelboek.", unlocked: brabbel.length >= 1 },
    { id: "hattrick", icon: "🔥", title: "Hattrick", description: "Win 3 spellen op rij.", unlocked: bestStreak >= 3 },
    { id: "veteran", icon: "🧓", title: "Veteraan", description: "Speel 25 spellen.", unlocked: games >= 25 },
  ];

  return {
    profile,
    rating: ratingRow ? displayRating(ratingRow.mu, ratingRow.sigma) : null,
    games,
    wins,
    avgScore: games ? Math.round(scores.reduce((a, b) => a + b, 0) / games) : 0,
    highScore: games ? Math.max(...scores) : 0,
    bingos,
    bestMove,
    longestWord,
    brabbelWords: brabbel.map((b) => b.display),
    recent: mine.slice(0, 10).map((g) => ({
      gameId: g.gameId,
      endedAt: g.endedAt?.toISOString() ?? null,
      rank: g.rank ?? 0,
      score: g.score ?? 0,
      ratingDelta: g.ratingAfter !== null && g.ratingBefore !== null ? Math.round(g.ratingAfter - g.ratingBefore) : null,
      opponents: others
        .filter((o) => o.gameId === g.gameId && o.id !== profile.id)
        .map((o) => ({ name: o.displayName, score: o.score ?? 0 })),
    })),
    headToHead: [...h2h.values()].sort((a, b) => b.games - a.games),
    achievements,
  };
}

// --- brabbelboek -----------------------------------------------------------------

export async function brabbelboekList() {
  const rows = await getDb()
    .select({
      key: schema.brabbelWords.key,
      display: schema.brabbelWords.display,
      gameId: schema.brabbelWords.gameId,
      createdAt: schema.brabbelWords.createdAt,
      by: profileColumns,
    })
    .from(schema.brabbelWords)
    .leftJoin(schema.profiles, eq(schema.profiles.id, schema.brabbelWords.addedBy))
    .orderBy(desc(schema.brabbelWords.createdAt));
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), by: r.by?.id ? (r.by as PlayerInfo) : null }));
}

// --- leaderboard -----------------------------------------------------------------

export async function leaderboard() {
  const db = getDb();
  const rows = await db
    .select({ ...profileColumns, mu: schema.ratings.mu, sigma: schema.ratings.sigma, games: schema.ratings.games })
    .from(schema.ratings)
    .innerJoin(schema.profiles, eq(schema.profiles.id, schema.ratings.userId));
  const wins = await db
    .select({ userId: schema.gamePlayers.userId, rank: schema.gamePlayers.rank, resigned: schema.gamePlayers.resigned })
    .from(schema.gamePlayers)
    .where(isNotNull(schema.gamePlayers.rank));
  return rows
    .map((r) => ({
      player: { id: r.id, displayName: r.displayName, username: r.username, avatarUrl: r.avatarUrl } as PlayerInfo,
      rating: displayRating(r.mu, r.sigma),
      games: r.games,
      wins: wins.filter((w) => w.userId === r.id && w.rank === 1 && !w.resigned).length,
    }))
    .sort((a, b) => b.rating - a.rating);
}
