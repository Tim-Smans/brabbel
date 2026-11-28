import type { Coord, Premium } from "./types";

export interface BoardLayout {
  id: string;
  name: string;
  size: number;
  start: Coord;
  /** Row-major, `size * size`. */
  premiums: (Premium | null)[];
}

/**
 * Build a layout with 8-fold symmetry from entries in the top-left quadrant.
 * Each [row, col] is mirrored over the diagonal and over both centre lines.
 */
export function symmetricLayout(
  id: string,
  name: string,
  size: number,
  entries: [row: number, col: number, premium: Premium][],
): BoardLayout {
  const premiums: (Premium | null)[] = new Array(size * size).fill(null);
  const last = size - 1;
  for (const [r, c, premium] of entries) {
    for (const [a, b] of [
      [r, c],
      [c, r],
    ]) {
      for (const [row, col] of [
        [a, b],
        [a, last - b],
        [last - a, b],
        [last - a, last - b],
      ]) {
        const i = row * size + col;
        if (premiums[i] !== null && premiums[i] !== premium) {
          throw new Error(`Layout ${id}: conflicting premiums at ${row},${col}`);
        }
        premiums[i] = premium;
      }
    }
  }
  const mid = Math.floor(size / 2);
  return { id, name, size, start: { row: mid, col: mid }, premiums };
}

/**
 * The Brabbel board: 15×15 with its own premium pattern.
 * 8 TW, 17 DW (incl. the centre start square), 12 TL, 24 DL.
 */
const BRABBEL = symmetricLayout("brabbel", "Brabbelbord", 15, [
  [0, 3, "TW"],
  [1, 1, "DW"],
  [4, 4, "DW"],
  [2, 6, "DW"],
  [7, 7, "DW"],
  [1, 5, "TL"],
  [5, 5, "TL"],
  [0, 0, "DL"],
  [0, 7, "DL"],
  [2, 4, "DL"],
  [6, 6, "DL"],
  [3, 7, "DL"],
]);

export const LAYOUTS: Record<string, BoardLayout> = {
  [BRABBEL.id]: BRABBEL,
};

export const DEFAULT_LAYOUT_ID = BRABBEL.id;

export function getLayout(id: string): BoardLayout {
  const layout = LAYOUTS[id];
  if (!layout) throw new Error(`Unknown board layout: ${id}`);
  return layout;
}
