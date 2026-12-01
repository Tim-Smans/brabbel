import { candidateKeys, checkWords } from "../game";
import { evaluatePlacement } from "../placement";
import { isBotId } from "../players";
import type { DictLanguage, EngineContext, GameAction, GameState, Placement } from "../types";
import { languagesOf, voteLanguages } from "../settings";
import { generateMoves } from "./movegen";
import type { Trie } from "./trie";

export type BotLevel = "easy" | "normal" | "hard";
export const BOT_LEVELS: BotLevel[] = ["easy", "normal", "hard"];

/** Bot player ids look like "bot:normal:2". */
export { isBotId };

export function botLevel(id: string): BotLevel {
  const level = id.split(":")[1];
  return BOT_LEVELS.includes(level as BotLevel) ? (level as BotLevel) : "normal";
}

export interface BotContext extends Pick<EngineContext, "lexicon" | "brabbelboek"> {
  tries: Partial<Record<DictLanguage, Trie>>;
  random: () => number;
  /** Stop searching after this time (ms since epoch). */
  deadline?: number;
}

export interface ScoredMove {
  placements: Placement[];
  score: number;
  tiles: number;
}

/** Every valid move for the bot, best first. */
export function rankMoves(state: GameState, botId: string, ctx: BotContext): ScoredMove[] {
  const player = state.players.find((p) => p.id === botId);
  if (!player) return [];
  const { features } = state.settings;
  const langs = languagesOf(state.settings);
  const tries = langs.map((l) => ctx.tries[l]).filter((t): t is Trie => Boolean(t));
  const approved = candidateKeys(state);
  const isWord = (key: string) =>
    langs.some((l) => ctx.lexicon.has(l, key)) || Boolean(features.brabbelboek && ctx.brabbelboek?.has(key)) || approved.has(key);

  const candidates = generateMoves(state, player.rack, tries, isWord, { deadline: ctx.deadline });
  const scored: ScoredMove[] = [];
  for (const placements of candidates) {
    const evaluated = evaluatePlacement(state, player, placements);
    if (!evaluated.ok) continue;
    const checked = checkWords(evaluated.value.words, state.settings, ctx, approved);
    if (checked.some((c) => !c.valid)) continue;
    const bingo = placements.length === state.settings.rackSize ? state.settings.bingoBonus : 0;
    scored.push({ placements, score: evaluated.value.wordScore + bingo, tiles: placements.length });
  }
  return scored.sort((a, b) => b.score - a.score);
}

/** What the bot does on its turn. */
export function chooseBotAction(state: GameState, botId: string, ctx: BotContext): GameAction {
  const level = botLevel(botId);
  const moves = rankMoves(state, botId, ctx);
  const pick = <T>(list: T[]) => list[Math.floor(ctx.random() * list.length)];

  if (moves.length > 0) {
    let choice: ScoredMove;
    if (level === "hard") {
      const best = moves[0].score;
      choice = pick(moves.filter((m) => m.score === best));
    } else if (level === "normal") {
      choice = pick(moves.slice(0, Math.max(3, Math.ceil(moves.length * 0.2))));
    } else {
      // Easy: decent but unambitious, preferring short words from the middle of the pack.
      const middle = moves.slice(Math.floor(moves.length * 0.3), Math.max(Math.floor(moves.length * 0.6), 1));
      const pool = middle.length ? middle : moves;
      const short = pool.filter((m) => m.tiles <= 4);
      choice = pick(short.length ? short : pool);
    }
    return { type: "play", playerId: botId, placements: choice.placements };
  }

  const player = state.players.find((p) => p.id === botId)!;
  if (state.bag.length >= state.settings.rackSize) {
    // Keep blanks, swap the rest.
    const tileIds = player.rack.filter((t) => t.letter !== null).map((t) => t.id);
    if (tileIds.length > 0) return { type: "exchange", playerId: botId, tileIds };
  }
  return { type: "pass", playerId: botId };
}

/**
 * A bot's vote on a disputed word: yes when the word exists in a dictionary
 * that this game does not use (e.g. an English word in a Dutch game).
 */
export function botVote(state: GameState, ctx: Pick<EngineContext, "lexicon">): boolean {
  const words = state.dispute?.words ?? [];
  const langs = voteLanguages(state.settings);
  return words.length > 0 && words.every((w) => langs.some((l) => ctx.lexicon.has(l, w.key)));
}

/** Apply bot votes for an open dispute. Returns the actions to dispatch. */
export function pendingBotVotes(state: GameState, ctx: Pick<EngineContext, "lexicon">): GameAction[] {
  if (state.status !== "disputing" || !state.dispute) return [];
  const approve = botVote(state, ctx);
  return state.players
    .filter((p) => isBotId(p.id) && !p.resigned && p.id !== state.dispute!.playerId && !(p.id in state.dispute!.votes))
    .map((p) => ({ type: "vote" as const, playerId: p.id, approve }));
}
