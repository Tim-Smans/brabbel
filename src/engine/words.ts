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
 * - German: nouns are capitalised (the list has no proper nouns); ä ö ü ß are
 *   written AE OE UE SS, as in German crosswords.
 * - Swedish: Å Ä Ö are letters of their own with their own tiles.
 * - Japanese: hiragana, see `normalizeKana`.
 */
/** Ring (Å) and diaeresis (Ä, Ö): Swedish letters, not accents. */
const KEEP_SV_MARKS = [String.fromCharCode(0x30a), String.fromCharCode(0x308)];

export function normalizeWord(raw: string, lang: DictLanguage): string | null {
  if (lang === "ja") return normalizeKana(raw);
  const word = raw.trim();
  if (word.length < 2) return null;
  // Proper nouns and abbreviations start with a capital in the word lists.
  if (lang !== "de" && word[0] !== word[0].toLowerCase()) return null;
  let key = word;
  if (lang === "de") key = key.replace(/ä/gi, "ae").replace(/ö/gi, "oe").replace(/ü/gi, "ue");
  key = key.replace(/œ/gi, "oe").replace(/æ/gi, "ae");
  if (lang === "sv") {
    // Keep the ring and diaeresis (Å Ä Ö), drop other accents (armé → ARME).
    key = key
      .normalize("NFD")
      .replace(/\p{M}/gu, (mark) => (KEEP_SV_MARKS.includes(mark) ? mark : ""))
      .normalize("NFC")
      .toUpperCase();
    if (!/^[A-ZÅÄÖ]+$/.test(key)) return null;
  } else {
    key = key
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .toUpperCase(); // ß → SS
    if (!/^[A-Z]+$/.test(key)) return null;
  }
  if (lang === "nl") key = key.replaceAll("IJ", IJ_KEY);
  return [...key].length >= 2 ? key : null;
}

/** In-memory lexicon built from word lists. */
export function createLexicon(lists: Partial<Record<DictLanguage, Iterable<string>>>, options?: { normalized?: boolean }): Lexicon {
  const sets = new Map<DictLanguage, Set<string>>();
  for (const [lang, list] of Object.entries(lists) as [DictLanguage, Iterable<string>][]) {
    const set = new Set<string>();
    for (const raw of list) {
      const key = options?.normalized ? raw : normalizeWord(raw, lang);
      if (key) set.add(key);
    }
    sets.set(lang, set);
  }
  return { has: (lang, key) => sets.get(lang)?.has(key) ?? false };
}

/**
 * Hiragana for the Japanese game. Like in Japanese crosswords, small kana are
 * written with the normal tile (っ → つ, ゃ → や) and voiced kana (が, ぱ) have
 * their own tiles. The long-vowel mark ー and the rare ゐ ゑ を ゔ are not used.
 */

/** Hepburn romaji per tile, shown above the kana. */
export const ROMAJI: Readonly<Record<string, string>> = {
  あ: "a", い: "i", う: "u", え: "e", お: "o",
  か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
  さ: "sa", し: "shi", す: "su", せ: "se", そ: "so",
  た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
  な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no",
  は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
  ま: "ma", み: "mi", む: "mu", め: "me", も: "mo",
  や: "ya", ゆ: "yu", よ: "yo",
  ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro",
  わ: "wa", ん: "n",
  が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go",
  ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
  だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do",
  ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
  ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po",
};

/** Romaji for a kana tile, or null for a Latin letter. */
export function romajiFor(letter: string | null): string | null {
  return (letter && ROMAJI[letter]) ?? null;
}

const SMALL_TO_LARGE: Readonly<Record<string, string>> = {
  ぁ: "あ", ぃ: "い", ぅ: "う", ぇ: "え", ぉ: "お",
  っ: "つ", ゃ: "や", ゅ: "ゆ", ょ: "よ", ゎ: "わ", ゕ: "か", ゖ: "け",
};

/**
 * Normalise a kana reading into a lookup key: katakana becomes hiragana and
 * small kana become normal-size. `null` when it contains anything else.
 */
export function normalizeKana(raw: string): string | null {
  let key = "";
  for (const ch of raw.trim().normalize("NFC")) {
    const code = ch.codePointAt(0)!;
    // Katakana ァ..ヶ sit exactly 0x60 above their hiragana.
    let kana = code >= 0x30a1 && code <= 0x30f6 ? String.fromCodePoint(code - 0x60) : ch;
    kana = SMALL_TO_LARGE[kana] ?? kana;
    if (!(kana in ROMAJI)) return null;
    key += kana;
  }
  return key.length >= 2 ? key : null;
}
