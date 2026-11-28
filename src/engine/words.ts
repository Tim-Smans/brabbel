import type { DictLanguage, Letter, Lexicon } from "./types";

/** The IJ tile is stored as the single ligature character in lookup keys. */
export const IJ_KEY = "Ĳ";

export function letterToKey(letter: Letter): string {
  return letter === "IJ" ? IJ_KEY : letter;
}

export function lettersToKey(letters: Letter[]): string {
  return letters.map(letterToKey).join("");
}

export function lettersToDisplay(letters: Letter[]): string {
  return letters.join("");
}

/**
 * Normalise a raw dictionary entry into a lookup key, or `null` if it cannot be
 * played (proper nouns, punctuation, digits, too short).
 *
 * - Diacritics are stripped (één → EEN), as tiles have no accents.
 * - Dutch: "ij" becomes the IJ tile. Spelling it with separate I and J tiles is
 *   not a valid Dutch word, just like on a real Dutch board.
 */
export function normalizeWord(raw: string, lang: DictLanguage): string | null {
  const word = raw.trim();
  if (word.length < 2) return null;
  // Proper nouns and abbreviations start with a capital in both word lists.
  if (word[0] !== word[0].toLowerCase()) return null;
  let key = word
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toUpperCase();
  if (!/^[A-Z]+$/.test(key)) return null;
  if (lang === "nl") key = key.replaceAll("IJ", IJ_KEY);
  return [...key].length >= 2 ? key : null;
}

/** In-memory lexicon built from word lists. */
export function createLexicon(lists: Partial<Record<DictLanguage, Iterable<string>>>, options?: { normalized?: boolean }): Lexicon {
  const sets: Record<DictLanguage, Set<string>> = { nl: new Set(), en: new Set() };
  for (const lang of ["nl", "en"] as const) {
    for (const raw of lists[lang] ?? []) {
      const key = options?.normalized ? raw : normalizeWord(raw, lang);
      if (key) sets[lang].add(key);
    }
  }
  return { has: (lang, key) => sets[lang].has(key) };
}
