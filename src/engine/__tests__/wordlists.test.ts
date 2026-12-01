import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createLexicon, DICT_LANGUAGES, normalizeWord, type DictLanguage } from "..";

const read = (lang: string) => readFileSync(join(process.cwd(), "data", "words", `${lang}.txt`), "utf8").split("\n").filter(Boolean);

/** What a key may look like per language (one tile per character). */
const KEY_PATTERN: Record<DictLanguage, RegExp> = {
  nl: /^[A-ZĲ]{2,15}$/u,
  en: /^[A-Z]{2,15}$/u,
  de: /^[A-Z]{2,15}$/u,
  fr: /^[A-Z]{2,15}$/u,
  it: /^[A-Z]{2,15}$/u,
  sv: /^[A-ZÅÄÖ]{2,15}$/u,
  ja: /^[ぁ-ゔ]{2,15}$/u,
};

const COMMON: Record<DictLanguage, string[]> = {
  nl: ["kat", "ijs", "bij", "brabbel", "één", "vrienden"],
  en: ["cat", "friends", "quiz", "hijack"],
  de: ["Katze", "Mädchen", "Straße", "spielen", "Freunde"],
  fr: ["chat", "cœur", "être", "amis", "jouer"],
  it: ["gatto", "città", "amici", "giocare"],
  sv: ["katt", "björn", "år", "vänner", "spela"],
  ja: ["ねこ", "がっこう", "さくら", "ともだち", "テレビ"],
};

describe("bundled word lists", () => {
  for (const lang of DICT_LANGUAGES) {
    it(`${lang}: has common words and only normalised keys`, { timeout: 60_000 }, () => {
      const keys = read(lang);
      const lexicon = createLexicon({ [lang]: keys }, { normalized: true });
      for (const w of COMMON[lang]) expect(lexicon.has(lang, normalizeWord(w, lang)!), w).toBe(true);
      expect(keys.filter((k) => !KEY_PATTERN[lang].test(k)).slice(0, 5)).toEqual([]);
    });
  }
});
