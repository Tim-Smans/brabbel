/**
 * Turns raw word lists into Brabbel lookup keys (one per line, sorted).
 *
 *   node scripts/build-wordlists.mts nl=<file> en=<file> de=<file> ...
 *
 * Any subset of languages can be rebuilt. Input is one word per line, a JSON
 * array of words, or (for ja) the JMdict JSON from jmdict-simplified.
 *
 * Sources (see data/words/LICENSE.md):
 *   nl: https://github.com/OpenTaal/opentaal-wordlist (wordlist.txt)
 *   en: https://github.com/dolph/dictionary (enable1.txt)
 *   de: https://github.com/enz/german-wordlist (words)
 *   fr: https://github.com/words/an-array-of-french-words (index.json)
 *   it: https://github.com/napolux/paroleitaliane (280000_parole_italiane.txt)
 *   sv: https://github.com/martinlindhe/wordlist_swedish (swe_wordlist)
 *   ja: https://github.com/scriptin/jmdict-simplified (jmdict-eng-*.json)
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeWord } from "../src/engine/words.ts";
import type { DictLanguage } from "../src/engine/types.ts";

const MAX_LENGTH = 15; // the board is 15 wide
const LANGS = ["nl", "en", "de", "fr", "it", "sv", "ja"];

const jobs = process.argv.slice(2).map((arg) => {
  const [lang, path] = arg.split("=");
  if (!LANGS.includes(lang) || !path) {
    console.error("Usage: node scripts/build-wordlists.mts <lang>=<file> ...   (lang: " + LANGS.join(", ") + ")");
    process.exit(1);
  }
  return { lang: lang as DictLanguage, path };
});
if (jobs.length === 0) {
  console.error("Usage: node scripts/build-wordlists.mts <lang>=<file> ...");
  process.exit(1);
}

interface JmdictWord {
  kana: { text: string; tags: string[] }[];
}

function readWords(lang: DictLanguage, path: string): string[] {
  const text = readFileSync(path, "utf8");
  if (lang === "ja") {
    // Every kana reading, except search-only spellings ("sk").
    const { words } = JSON.parse(text) as { words: JmdictWord[] };
    return words.flatMap((w) => w.kana.filter((k) => !k.tags.includes("sk")).map((k) => k.text));
  }
  if (text.trimStart().startsWith("[")) return JSON.parse(text) as string[];
  return text.split(/\r?\n/);
}

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "words");
mkdirSync(outDir, { recursive: true });

for (const { lang, path } of jobs) {
  const keys = new Set<string>();
  for (const word of readWords(lang, path)) {
    const key = normalizeWord(word, lang);
    if (key && [...key].length <= MAX_LENGTH) keys.add(key);
  }
  const sorted = [...keys].sort();
  writeFileSync(join(outDir, `${lang}.txt`), sorted.join("\n") + "\n");
  console.log(`${lang}: ${sorted.length} words`);
}
