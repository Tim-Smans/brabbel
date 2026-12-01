import type { DictLanguage, Letter, Tile } from "./types";

export interface TileSet {
  id: string;
  blanks: number;
  letters: Record<Letter, { count: number; points: number }>;
}

/** Dutch set with the IJ tile. 102 tiles. */
const NL: TileSet = {
  id: "nl",
  blanks: 2,
  letters: {
    A: { count: 6, points: 1 },
    B: { count: 2, points: 3 },
    C: { count: 2, points: 5 },
    D: { count: 5, points: 2 },
    E: { count: 16, points: 1 },
    F: { count: 2, points: 4 },
    G: { count: 3, points: 3 },
    H: { count: 2, points: 4 },
    I: { count: 4, points: 1 },
    J: { count: 2, points: 4 },
    K: { count: 3, points: 3 },
    L: { count: 3, points: 3 },
    M: { count: 3, points: 3 },
    N: { count: 10, points: 1 },
    O: { count: 6, points: 1 },
    P: { count: 2, points: 3 },
    Q: { count: 1, points: 10 },
    R: { count: 5, points: 2 },
    S: { count: 5, points: 2 },
    T: { count: 5, points: 2 },
    U: { count: 3, points: 4 },
    V: { count: 2, points: 4 },
    W: { count: 2, points: 5 },
    X: { count: 1, points: 8 },
    Y: { count: 1, points: 8 },
    Z: { count: 2, points: 4 },
    IJ: { count: 2, points: 4 },
  },
};

/** English set. 100 tiles. */
const EN: TileSet = {
  id: "en",
  blanks: 2,
  letters: {
    A: { count: 9, points: 1 },
    B: { count: 2, points: 3 },
    C: { count: 2, points: 3 },
    D: { count: 4, points: 2 },
    E: { count: 12, points: 1 },
    F: { count: 2, points: 4 },
    G: { count: 3, points: 2 },
    H: { count: 2, points: 4 },
    I: { count: 9, points: 1 },
    J: { count: 1, points: 8 },
    K: { count: 1, points: 5 },
    L: { count: 4, points: 1 },
    M: { count: 2, points: 3 },
    N: { count: 6, points: 1 },
    O: { count: 8, points: 1 },
    P: { count: 2, points: 3 },
    Q: { count: 1, points: 10 },
    R: { count: 6, points: 1 },
    S: { count: 4, points: 1 },
    T: { count: 6, points: 1 },
    U: { count: 4, points: 1 },
    V: { count: 2, points: 4 },
    W: { count: 2, points: 4 },
    X: { count: 1, points: 8 },
    Y: { count: 2, points: 4 },
    Z: { count: 1, points: 10 },
  },
};


/** German set (ä ö ü are written AE OE UE, so their tiles went to A, O and U). 102 tiles. */
const DE: TileSet = {
  id: "de",
  blanks: 2,
  letters: {
    A: { count: 6, points: 1 },
    B: { count: 2, points: 3 },
    C: { count: 2, points: 4 },
    D: { count: 4, points: 1 },
    E: { count: 15, points: 1 },
    F: { count: 2, points: 4 },
    G: { count: 3, points: 2 },
    H: { count: 4, points: 2 },
    I: { count: 6, points: 1 },
    J: { count: 1, points: 6 },
    K: { count: 2, points: 4 },
    L: { count: 3, points: 2 },
    M: { count: 4, points: 3 },
    N: { count: 9, points: 1 },
    O: { count: 4, points: 2 },
    P: { count: 1, points: 4 },
    Q: { count: 1, points: 10 },
    R: { count: 6, points: 1 },
    S: { count: 7, points: 1 },
    T: { count: 6, points: 1 },
    U: { count: 7, points: 1 },
    V: { count: 1, points: 6 },
    W: { count: 1, points: 3 },
    X: { count: 1, points: 8 },
    Y: { count: 1, points: 10 },
    Z: { count: 1, points: 3 },
  },
};

/** French set. 102 tiles. */
const FR: TileSet = {
  id: "fr",
  blanks: 2,
  letters: {
    A: { count: 9, points: 1 },
    B: { count: 2, points: 3 },
    C: { count: 2, points: 3 },
    D: { count: 3, points: 2 },
    E: { count: 15, points: 1 },
    F: { count: 2, points: 4 },
    G: { count: 2, points: 2 },
    H: { count: 2, points: 4 },
    I: { count: 8, points: 1 },
    J: { count: 1, points: 8 },
    K: { count: 1, points: 10 },
    L: { count: 5, points: 1 },
    M: { count: 3, points: 2 },
    N: { count: 6, points: 1 },
    O: { count: 6, points: 1 },
    P: { count: 2, points: 3 },
    Q: { count: 1, points: 8 },
    R: { count: 6, points: 1 },
    S: { count: 6, points: 1 },
    T: { count: 6, points: 1 },
    U: { count: 6, points: 1 },
    V: { count: 2, points: 4 },
    W: { count: 1, points: 10 },
    X: { count: 1, points: 10 },
    Y: { count: 1, points: 10 },
    Z: { count: 1, points: 10 },
  },
};

/** Italian set (no J K W X Y). 120 tiles. */
const IT: TileSet = {
  id: "it",
  blanks: 2,
  letters: {
    A: { count: 14, points: 1 },
    B: { count: 3, points: 5 },
    C: { count: 6, points: 2 },
    D: { count: 3, points: 5 },
    E: { count: 11, points: 1 },
    F: { count: 3, points: 5 },
    G: { count: 2, points: 8 },
    H: { count: 2, points: 8 },
    I: { count: 12, points: 1 },
    L: { count: 5, points: 3 },
    M: { count: 5, points: 3 },
    N: { count: 5, points: 3 },
    O: { count: 15, points: 1 },
    P: { count: 3, points: 5 },
    Q: { count: 1, points: 10 },
    R: { count: 6, points: 2 },
    S: { count: 6, points: 2 },
    T: { count: 6, points: 2 },
    U: { count: 5, points: 3 },
    V: { count: 3, points: 5 },
    Z: { count: 2, points: 8 },
  },
};

/** Swedish set with Å Ä Ö. 100 tiles. */
const SV: TileSet = {
  id: "sv",
  blanks: 2,
  letters: {
    A: { count: 8, points: 1 },
    B: { count: 2, points: 4 },
    C: { count: 1, points: 8 },
    D: { count: 5, points: 1 },
    E: { count: 7, points: 1 },
    F: { count: 2, points: 3 },
    G: { count: 3, points: 2 },
    H: { count: 2, points: 2 },
    I: { count: 5, points: 1 },
    J: { count: 1, points: 7 },
    K: { count: 3, points: 2 },
    L: { count: 5, points: 1 },
    M: { count: 3, points: 2 },
    N: { count: 6, points: 1 },
    O: { count: 5, points: 2 },
    P: { count: 2, points: 4 },
    R: { count: 8, points: 1 },
    S: { count: 8, points: 1 },
    T: { count: 8, points: 1 },
    U: { count: 3, points: 4 },
    V: { count: 2, points: 3 },
    X: { count: 1, points: 8 },
    Y: { count: 1, points: 7 },
    Z: { count: 1, points: 10 },
    Å: { count: 2, points: 4 },
    Ä: { count: 2, points: 3 },
    Ö: { count: 2, points: 4 },
  },
};

/**
 * Japanese hiragana set: counts follow how often each kana occurs in the word
 * list (short words), points go up as kana get rarer. 106 tiles.
 */
const JA: TileSet = {
  id: "ja",
  blanks: 2,
  letters: {
    ん: { count: 6, points: 1 },
    い: { count: 5, points: 1 },
    う: { count: 4, points: 1 },
    し: { count: 3, points: 1 },
    く: { count: 3, points: 1 },
    つ: { count: 3, points: 1 },
    か: { count: 3, points: 2 },
    き: { count: 3, points: 2 },
    り: { count: 2, points: 2 },
    よ: { count: 2, points: 2 },
    こ: { count: 2, points: 2 },
    と: { count: 2, points: 2 },
    た: { count: 2, points: 3 },
    る: { count: 2, points: 3 },
    あ: { count: 2, points: 3 },
    ち: { count: 2, points: 3 },
    す: { count: 2, points: 3 },
    じ: { count: 2, points: 3 },
    ら: { count: 2, points: 3 },
    ま: { count: 2, points: 3 },
    や: { count: 1, points: 3 },
    お: { count: 1, points: 3 },
    な: { count: 1, points: 3 },
    さ: { count: 1, points: 3 },
    み: { count: 1, points: 3 },
    が: { count: 1, points: 3 },
    ゆ: { count: 1, points: 3 },
    け: { count: 1, points: 3 },
    は: { count: 1, points: 3 },
    せ: { count: 1, points: 4 },
    え: { count: 1, points: 4 },
    て: { count: 1, points: 4 },
    も: { count: 1, points: 4 },
    ば: { count: 1, points: 4 },
    ろ: { count: 1, points: 4 },
    め: { count: 1, points: 4 },
    ふ: { count: 1, points: 4 },
    ど: { count: 1, points: 4 },
    れ: { count: 1, points: 4 },
    に: { count: 1, points: 4 },
    だ: { count: 1, points: 4 },
    の: { count: 1, points: 4 },
    そ: { count: 1, points: 4 },
    わ: { count: 1, points: 4 },
    ぶ: { count: 1, points: 4 },
    ひ: { count: 1, points: 4 },
    ご: { count: 1, points: 4 },
    ぎ: { count: 1, points: 4 },
    む: { count: 1, points: 4 },
    び: { count: 1, points: 4 },
    ぐ: { count: 1, points: 5 },
    ほ: { count: 1, points: 5 },
    ね: { count: 1, points: 5 },
    げ: { count: 1, points: 5 },
    ぼ: { count: 1, points: 5 },
    ず: { count: 1, points: 5 },
    で: { count: 1, points: 5 },
    ざ: { count: 1, points: 5 },
    べ: { count: 1, points: 6 },
    ぱ: { count: 1, points: 6 },
    ぜ: { count: 1, points: 6 },
    へ: { count: 1, points: 6 },
    ぞ: { count: 1, points: 6 },
    ぷ: { count: 1, points: 6 },
    ぬ: { count: 1, points: 6 },
    づ: { count: 1, points: 8 },
    ぽ: { count: 1, points: 8 },
    ぴ: { count: 1, points: 8 },
    ぺ: { count: 1, points: 10 },
    ぢ: { count: 1, points: 10 },
  },
};
export const TILE_SETS: Record<DictLanguage, TileSet> = { nl: NL, en: EN, de: DE, fr: FR, it: IT, sv: SV, ja: JA };

/**
 * Several languages share one bag: every letter of any of them, with the
 * average count (at least one, so IJ and Å Ä Ö stay in) and average points.
 */
function mergeSets(sets: TileSet[]): TileSet {
  const letters: TileSet["letters"] = {};
  const all = [...new Set(sets.flatMap((s) => Object.keys(s.letters)))];
  for (const letter of all) {
    const having = sets.filter((s) => letter in s.letters);
    const count = Math.max(1, Math.round(having.reduce((sum, s) => sum + s.letters[letter].count, 0) / sets.length));
    const points = Math.round(having.reduce((sum, s) => sum + s.letters[letter].points, 0) / having.length);
    letters[letter] = { count, points };
  }
  return { id: sets.map((s) => s.id).join("+"), blanks: 2, letters };
}

const merged = new Map<string, TileSet>();

export function tileSetFor(languages: readonly DictLanguage[]): TileSet {
  if (languages.length === 1) return TILE_SETS[languages[0]];
  const id = [...languages].sort().join("+");
  let set = merged.get(id);
  if (!set) merged.set(id, (set = mergeSets(languages.map((l) => TILE_SETS[l]))));
  return set;
}

/** Letters a blank may represent in a game with these languages. */
export function alphabetFor(languages: readonly DictLanguage[]): Letter[] {
  return Object.keys(tileSetFor(languages).letters).sort((a, b) => a.localeCompare(b, "sv"));
}

export function createBag(languages: readonly DictLanguage[]): Tile[] {
  const set = tileSetFor(languages);
  const bag: Tile[] = [];
  let n = 0;
  for (const [letter, { count, points }] of Object.entries(set.letters)) {
    for (let i = 0; i < count; i++) bag.push({ id: `t${n++}`, letter, points });
  }
  for (let i = 0; i < set.blanks; i++) bag.push({ id: `t${n++}`, letter: null, points: 0 });
  return bag;
}

export function rackValue(rack: Tile[]): number {
  return rack.reduce((sum, t) => sum + t.points, 0);
}
