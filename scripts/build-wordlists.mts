/**
 * Turns raw word lists into Brabbel lookup keys (one per line, sorted).
 *
 *   node scripts/build-wordlists.mts <opentaal-wordlist.txt> <enable1.txt>
 *
 * Sources:
 *   NL: https://github.com/OpenTaal/opentaal-wordlist (wordlist.txt) â€” BSD / CC BY 3.0
 *   EN: https://github.com/dolph/dictionary (enable1.txt) â€” public domain
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeWord } from "../src/engine/words.ts";

const MAX_LENGTH = 15; // the board is 15 wide

const [nlPath, enPath] = process.argv.slice(2);
if (!nlPath || !enPath) {
  console.error("Usage: node scripts/build-wordlists.mts <opentaal.txt> <enable1.txt>");
  process.exit(1);
}

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "words");
mkdirSync(outDir, { recursive: true });

for (const [lang, path] of [
  ["nl", nlPath],
  ["en", enPath],
] as const) {
  const keys = new Set<string>();
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const key = normalizeWord(line, lang);
    if (key && [...key].length <= MAX_LENGTH) keys.add(key);
  }
  const sorted = [...keys].sort();
  writeFileSync(join(outDir, `${lang}.txt`), sorted.join("\n") + "\n");
  console.log(`${lang}: ${sorted.length} words`);
}
