import "server-only";
import { randomInt } from "node:crypto";
import { chooseBotAction, languagesOf, type GameAction, type GameState } from "@/engine";
import { serverLexicon, serverTrie } from "@/lib/lexicon";

/** The bot's action for the current turn, computed with the full word lists. */
export function computeBotAction(state: GameState, botId: string, brabbelboek?: ReadonlySet<string>): GameAction {
  const tries = Object.fromEntries(languagesOf(state.settings).map((l) => [l, serverTrie(l)]));
  return chooseBotAction(state, botId, {
    lexicon: serverLexicon,
    brabbelboek,
    tries,
    random: () => randomInt(1_000_000) / 1_000_000,
    deadline: Date.now() + 4000,
  });
}
