import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Trie, type DictLanguage, type Lexicon } from "@/engine";

/**
 * Server-side lexicon backed by data/words/*.txt (prebuilt by
 * scripts/build-wordlists.mts, sorted). Each list is loaded lazily, once per
 * server instance, so a warm serverless function answers from memory.
 */
const keys: Partial<Record<DictLanguage, string[]>> = {};
const sets: Partial<Record<DictLanguage, Set<string>>> = {};
const tries: Partial<Record<DictLanguage, Trie>> = {};

function loadKeys(lang: DictLanguage): string[] {
  return (keys[lang] ??= readFileSync(join(process.cwd(), "data", "words", `${lang}.txt`), "utf8").split("\n").filter(Boolean));
}

export const serverLexicon: Lexicon = {
  has: (lang, key) => (sets[lang] ??= new Set(loadKeys(lang))).has(key),
};

/** Prefix tree for the bot's move generator (built on first use). */
export function serverTrie(lang: DictLanguage): Trie {
  return (tries[lang] ??= Trie.fromSortedKeys(loadKeys(lang)));
}
