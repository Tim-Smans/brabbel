import { getLayout } from "../layouts";
import { languagesOf } from "../settings";
import { alphabetFor } from "../tiles";
import { letterToKey } from "../words";
import type { Board, GameSettings, Placement, Tile } from "../types";
import type { Trie } from "./trie";

const keyToLetter = (ch: string) => (ch === "Ĳ" ? "IJ" : ch);

interface Placed {
  index: number; // position along the line
  tile: Tile;
  blankLetter?: string;
}

class OutOfTime extends Error {}

/**
 * All legal placements for `rack` (Appel–Jacobson anchor search).
 *
 * - `tries`: one per dictionary the language mode allows; main words come from these.
 * - `isWord`: full validity check (all dictionaries + Brabbelboek), used for cross words.
 *
 * Words are guaranteed to be in one of the tries; the caller still scores and
 * double-checks every placement with the engine.
 */
export function generateMoves(
  state: { board: Board; settings: GameSettings },
  rack: Tile[],
  tries: Trie[],
  isWord: (key: string) => boolean,
  options: { deadline?: number; maxMoves?: number } = {},
): Placement[][] {
  const layout = getLayout(state.settings.layoutId);
  const n = layout.size;
  const board = state.board;
  const alphabet = alphabetFor(languagesOf(state.settings)).map(letterToKey);
  const boardEmpty = board.every((c) => c === null);
  const deadline = options.deadline ?? Infinity;
  const maxMoves = options.maxMoves ?? 50_000;

  // Rack as letter -> tiles, plus blanks.
  const byLetter = new Map<string, Tile[]>();
  const blanks: Tile[] = [];
  for (const t of rack) {
    if (t.letter === null) blanks.push(t);
    else {
      const k = letterToKey(t.letter);
      byLetter.set(k, [...(byLetter.get(k) ?? []), t]);
    }
  }

  const results: Placement[][] = [];
  const seen = new Set<string>();
  let steps = 0;

  /** Use a real tile for `ch`, then (if available) a blank. */
  const tryLetter = (ch: string, fn: (tile: Tile, blankLetter?: string) => void) => {
    const stack = byLetter.get(ch);
    if (stack && stack.length > 0) {
      const tile = stack.pop()!;
      fn(tile);
      stack.push(tile);
    }
    if (blanks.length > 0 && alphabet.includes(ch)) {
      const blank = blanks.pop()!;
      fn(blank, keyToLetter(ch));
      blanks.push(blank);
    }
  };

  try {
    for (const dir of ["H", "V"] as const) {
      for (let line = 0; line < n; line++) {
        const cellIndex = (i: number) => (dir === "H" ? line * n + i : i * n + line);
        const keyAt = (i: number) => {
          const t = board[cellIndex(i)];
          return t ? letterToKey(t.letter) : null;
        };
        // Perpendicular neighbour: offset -1/+1 across the line.
        const across = (i: number, offset: number) => {
          const l = line + offset;
          if (l < 0 || l >= n) return null;
          const t = board[dir === "H" ? l * n + i : i * n + l];
          return t ? letterToKey(t.letter) : null;
        };

        // Cross-checks and anchors for this line.
        const cross: (Set<string> | null)[] = new Array(n).fill(null);
        const anchor: boolean[] = new Array(n).fill(false);
        for (let i = 0; i < n; i++) {
          if (keyAt(i) !== null) continue;
          let before = "";
          for (let l = line - 1; l >= 0; l--) {
            const t = board[dir === "H" ? l * n + i : i * n + l];
            if (!t) break;
            before = letterToKey(t.letter) + before;
          }
          let after = "";
          for (let l = line + 1; l < n; l++) {
            const t = board[dir === "H" ? l * n + i : i * n + l];
            if (!t) break;
            after += letterToKey(t.letter);
          }
          if (before || after) {
            cross[i] = new Set(alphabet.filter((ch) => isWord(before + ch + after)));
          }
          if (boardEmpty) {
            const isStart = dir === "H" ? line === layout.start.row && i === layout.start.col : line === layout.start.col && i === layout.start.row;
            anchor[i] = isStart;
          } else {
            anchor[i] =
              (i > 0 && keyAt(i - 1) !== null) || (i + 1 < n && keyAt(i + 1) !== null) || across(i, -1) !== null || across(i, 1) !== null;
          }
        }

        const record = (placed: Placed[]) => {
          if (placed.length === 0) return;
          const placements: Placement[] = placed.map((p) => ({
            tileId: p.tile.id,
            row: dir === "H" ? line : p.index,
            col: dir === "H" ? p.index : line,
            ...(p.blankLetter ? { blankLetter: p.blankLetter } : {}),
          }));
          const key = placements
            .map((p) => `${p.row},${p.col},${p.tileId},${p.blankLetter ?? ""}`)
            .sort()
            .join("|");
          if (seen.has(key)) return;
          seen.add(key);
          results.push(placements);
          if (results.length >= maxMoves) throw new OutOfTime();
        };

        for (const trie of tries) {
          const extendRight = (node: number, i: number, anchorAt: number, placed: Placed[]) => {
            if (++steps % 4096 === 0 && Date.now() > deadline) throw new OutOfTime();
            const existing = i < n ? keyAt(i) : null;
            if (existing !== null) {
              const next = trie.child(node, existing);
              if (next !== -1) extendRight(next, i + 1, anchorAt, placed);
              return;
            }
            if (i > anchorAt && trie.isTerminal(node)) record(placed);
            if (i >= n) return;
            const allowed = cross[i];
            trie.forEachChild(node, (ch, next) => {
              if (allowed && !allowed.has(ch)) return;
              tryLetter(ch, (tile, blankLetter) => {
                placed.push({ index: i, tile, blankLetter });
                extendRight(next, i + 1, anchorAt, placed);
                placed.pop();
              });
            });
          };

          const leftPart = (node: number, left: { tile: Tile; blankLetter?: string }[], limit: number, anchorAt: number) => {
            const start = anchorAt - left.length;
            extendRight(
              node,
              anchorAt,
              anchorAt,
              left.map((l, k) => ({ index: start + k, tile: l.tile, blankLetter: l.blankLetter })),
            );
            if (limit === 0) return;
            trie.forEachChild(node, (ch, next) => {
              tryLetter(ch, (tile, blankLetter) => {
                left.push({ tile, blankLetter });
                leftPart(next, left, limit - 1, anchorAt);
                left.pop();
              });
            });
          };

          for (let i = 0; i < n; i++) {
            if (!anchor[i]) continue;
            if (i > 0 && keyAt(i - 1) !== null) {
              // Left part is fixed: the tiles already on the board.
              let j = i - 1;
              while (j > 0 && keyAt(j - 1) !== null) j--;
              let node = 0;
              for (let k = j; k < i && node !== -1; k++) node = trie.child(node, keyAt(k)!);
              if (node !== -1) extendRight(node, i, i, []);
            } else {
              // Left part from the rack, over empty non-anchor squares only.
              let limit = 0;
              for (let j = i - 1; j >= 0 && keyAt(j) === null && !anchor[j]; j--) limit++;
              leftPart(0, [], Math.min(limit, rack.length - 1), i);
            }
          }
        }
      }
    }
  } catch (e) {
    if (!(e instanceof OutOfTime)) throw e;
  }

  return results;
}
