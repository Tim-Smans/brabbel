import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createLexicon, normalizeWord } from "..";

const read = (lang: string) => readFileSync(join(process.cwd(), "data", "words", `${lang}.txt`), "utf8").split("\n").filter(Boolean);

describe("bundled word lists", () => {
  const lexicon = createLexicon({ nl: read("nl"), en: read("en") }, { normalized: true });
  const has = (lang: "nl" | "en", w: string) => lexicon.has(lang, normalizeWord(w, lang)!);

  it("contains common words", () => {
    for (const w of ["kat", "ijs", "bij", "brabbel", "één", "vrienden"]) expect(has("nl", w), w).toBe(true);
    for (const w of ["cat", "friends", "quiz", "hijack"]) expect(has("en", w), w).toBe(true);
  });

  it("only contains normalised keys", () => {
    for (const lang of ["nl", "en"]) {
      for (const key of read(lang)) expect(/^[A-ZĲ]{2,15}$/u.test(key), key).toBe(true);
    }
  });
});
