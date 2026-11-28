import type { Language, Letter, Tile } from "./types";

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

export const TILE_SETS: Record<string, TileSet> = { nl: NL, en: EN };

/** Mix mode uses the Dutch set (it has the IJ tile). */
export function tileSetFor(language: Language): TileSet {
  return language === "en" ? EN : NL;
}

/** Letters a blank may represent in this language mode. */
export function alphabetFor(language: Language): Letter[] {
  return Object.keys(tileSetFor(language).letters);
}

export function createBag(language: Language): Tile[] {
  const set = tileSetFor(language);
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
