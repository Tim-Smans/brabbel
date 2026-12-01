"use server";
import { getCurrentUserId } from "@/lib/auth";
import { isBotId, normalizeLanguages, type DictLanguage, type GameAction, type GameState } from "@/engine";
import { computeBotAction } from "@/lib/botRunner";
import { serverLexicon } from "@/lib/lexicon";

/** key -> language -> in that word list. */
export type WordLookup = Record<string, Partial<Record<DictLanguage, boolean>>>;

/** Practice games run in the browser; the bot needs the server's word lists. */
export async function localBotAction(state: GameState): Promise<GameAction | null> {
  if (!(await getCurrentUserId())) throw new Error("Niet ingelogd");
  if (!state || state.version !== 1 || !Array.isArray(state.players) || state.status !== "playing") return null;
  const current = state.players[state.currentPlayerIndex]?.id;
  if (typeof current !== "string" || !isBotId(current)) return null;
  return computeBotAction(state, current);
}

/** Which of these keys exist in the word lists of these languages. */
export async function lookupWords(keys: string[], languages: DictLanguage[]): Promise<WordLookup> {
  if (!(await getCurrentUserId())) throw new Error("Niet ingelogd");
  if (!Array.isArray(keys) || keys.length > 40) throw new Error("Te veel woorden");
  const langs = normalizeLanguages(Array.isArray(languages) ? languages : []);

  const result: WordLookup = {};
  for (const key of keys) {
    if (typeof key !== "string" || key.length > 20) continue;
    result[key] = Object.fromEntries(langs.map((l) => [l, serverLexicon.has(l, key)]));
  }
  return result;
}
