import { standings } from "./game";
import type { GameState } from "./types";

export interface PlayerSummary {
  playerId: string;
  score: number;
  /** 1 = winner. Resigned players share the last places. */
  rank: number;
  resigned: boolean;
  bingos: number;
  /** Highest single-move score (0 when the player never scored). */
  bestMove: number;
  bestMoveWords: string | null;
  /** Longest word formed by this player, counted in tiles (IJ = 1). */
  longestWord: string | null;
  wordsPlayed: number;
}

/** Per-player statistics of a finished game. */
export function summarizeGame(state: GameState): PlayerSummary[] {
  const ranking = new Map(standings(state).map((s) => [s.playerId, s]));
  return state.players.map((p) => {
    let bingos = 0;
    let bestMove = 0;
    let bestMoveWords: string | null = null;
    let longest: { display: string; length: number } | null = null;
    let wordsPlayed = 0;

    for (const m of state.moves) {
      if (m.type !== "play" || m.playerId !== p.id) continue;
      if (m.bonuses.bingo > 0) bingos++;
      if (m.score > bestMove) {
        bestMove = m.score;
        bestMoveWords = m.words.map((w) => w.display).join(", ");
      }
      for (const w of m.words) {
        wordsPlayed++;
        const length = [...w.key].length;
        if (!longest || length > longest.length) longest = { display: w.display, length };
      }
    }

    const s = ranking.get(p.id)!;
    return {
      playerId: p.id,
      score: s.score,
      rank: s.rank,
      resigned: s.resigned,
      bingos,
      bestMove,
      bestMoveWords,
      longestWord: longest?.display ?? null,
      wordsPlayed,
    };
  });
}
