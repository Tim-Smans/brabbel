"use server";
import { getCurrentUser } from "@/lib/auth";
import { serverLexicon } from "@/lib/lexicon";

export type WordLookup = Record<string, { nl: boolean; en: boolean }>;

/** Which of these keys exist in the Dutch and English word lists. */
export async function lookupWords(keys: string[]): Promise<WordLookup> {
  if (!(await getCurrentUser())) throw new Error("Niet ingelogd");
  if (!Array.isArray(keys) || keys.length > 40) throw new Error("Te veel woorden");

  const result: WordLookup = {};
  for (const key of keys) {
    if (typeof key !== "string" || key.length > 20) continue;
    result[key] = { nl: serverLexicon.has("nl", key), en: serverLexicon.has("en", key) };
  }
  return result;
}
