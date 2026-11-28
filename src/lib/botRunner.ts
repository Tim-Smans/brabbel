import "server-only";
import { randomInt } from "node:crypto";
import { chooseBotAction, type GameAction, type GameState } from "@/engine";
import { serverLexicon, serverTrie } from "@/lib/lexicon";

/** The bot's action for the current turn, computed with the full word lists. */
export function computeBotAction(state: GameState, botId: string, brabbelboek?: ReadonlySet<string>): GameAction {
  const { language } = state.settings;
  return chooseBotAction(state, botId, {
    lexicon: serverLexicon,
    brabbelboek,
    tries: {
      nl: language !== "en" ? serverTrie("nl") : undefined,
      en: language !== "nl" ? serverTrie("en") : undefined,
    },
    random: () => randomInt(1_000_000) / 1_000_000,
    deadline: Date.now() + 4000,
  });
}
