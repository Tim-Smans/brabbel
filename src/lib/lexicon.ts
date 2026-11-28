import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { DictLanguage, Lexicon } from "@/engine";

/**
 * Server-side lexicon backed by data/words/*.txt (prebuilt by
 * scripts/build-wordlists.mts). Each list is loaded lazily, once per server
 * instance, so a warm serverless function answers lookups from memory.
 */
const cache: Partial<Record<DictLanguage, Set<string>>> = {};

function load(lang: DictLanguage): Set<string> {
  let set = cache[lang];
  if (!set) {
    const text = readFileSync(join(process.cwd(), "data", "words", `${lang}.txt`), "utf8");
    set = new Set(text.split("\n").filter(Boolean));
    cache[lang] = set;
  }
  return set;
}

export const serverLexicon: Lexicon = {
  has: (lang, key) => load(lang).has(key),
};
