import { getLayout, type BoardLayout } from "./layouts";
import { languagesOf } from "./settings";
import { alphabetFor } from "./tiles";
import { lettersToDisplay, lettersToKey } from "./words";
import type {
  Board,
  BoardTile,
  Coord,
  FormedWord,
  GameError,
  GameState,
  Placement,
  PlayerState,
  Result,
  Tile,
  WordCell,
} from "./types";

export interface PlacedTile extends Coord {
  tile: Tile;
  boardTile: BoardTile;
}

export interface EvaluatedPlay {
  placed: PlacedTile[];
  words: FormedWord[];
  /** Sum of word scores, without bonuses. */
  wordScore: number;
}

const err = (code: string, message: string): { ok: false; error: GameError } => ({
  ok: false,
  error: { code, message },
});

/**
 * Check that a placement is legal on the board (geometry, rack, blanks) and
 * return every word it forms with its score. Does NOT check the dictionary.
 */
export function evaluatePlacement(
  state: Pick<GameState, "settings" | "board" | "turn">,
  player: Pick<PlayerState, "id" | "rack">,
  placements: Placement[],
): Result<EvaluatedPlay> {
  const layout = getLayout(state.settings.layoutId);
  const n = layout.size;

  if (!Array.isArray(placements) || placements.length === 0) {
    return err("no-tiles", "Leg minstens één steen.");
  }

  const alphabet = new Set(alphabetFor(languagesOf(state.settings)));
  const usedTiles = new Set<string>();
  const usedCells = new Set<number>();
  const placed: PlacedTile[] = [];

  for (const p of placements) {
    if (!Number.isInteger(p.row) || !Number.isInteger(p.col) || p.row < 0 || p.col < 0 || p.row >= n || p.col >= n) {
      return err("out-of-bounds", "Die steen ligt buiten het bord.");
    }
    if (usedTiles.has(p.tileId)) return err("duplicate-tile", "Je gebruikt dezelfde steen twee keer.");
    usedTiles.add(p.tileId);

    const tile = player.rack.find((t) => t.id === p.tileId);
    if (!tile) return err("tile-not-in-rack", "Die steen zit niet in je rek.");

    const index = p.row * n + p.col;
    if (usedCells.has(index)) return err("duplicate-cell", "Twee stenen op hetzelfde vakje.");
    usedCells.add(index);
    if (state.board[index]) return err("cell-occupied", "Dat vakje is al bezet.");

    let letter: string;
    if (tile.letter === null) {
      if (!p.blankLetter || !alphabet.has(p.blankLetter)) {
        return err("blank-letter", "Kies een letter voor de blanco steen.");
      }
      letter = p.blankLetter;
    } else {
      if (p.blankLetter !== undefined) return err("not-blank", "Alleen een blanco steen kan een andere letter krijgen.");
      letter = tile.letter;
    }

    placed.push({
      row: p.row,
      col: p.col,
      tile,
      boardTile: {
        tileId: tile.id,
        letter,
        points: tile.points,
        isBlank: tile.letter === null,
        playedBy: player.id,
        turn: state.turn,
      },
    });
  }

  const sameRow = placed.every((t) => t.row === placed[0].row);
  const sameCol = placed.every((t) => t.col === placed[0].col);
  if (!sameRow && !sameCol) return err("not-in-line", "Alle stenen moeten op één rij of kolom liggen.");

  const temp: Board = state.board.slice();
  for (const t of placed) temp[t.row * n + t.col] = t.boardTile;

  // No gaps between the new tiles (existing tiles may fill them).
  if (placed.length > 1) {
    const along = sameRow ? "col" : "row";
    const values = placed.map((t) => t[along]);
    const min = Math.min(...values);
    const max = Math.max(...values);
    for (let v = min; v <= max; v++) {
      const row = sameRow ? placed[0].row : v;
      const col = sameRow ? v : placed[0].col;
      if (!temp[row * n + col]) return err("gap", "Er mag geen gat tussen je stenen zitten.");
    }
  }

  const boardEmpty = state.board.every((c) => c === null);
  if (boardEmpty) {
    if (!placed.some((t) => t.row === layout.start.row && t.col === layout.start.col)) {
      return err("must-cover-start", "Het eerste woord moet over het middelste vakje gaan.");
    }
  } else {
    const touches = placed.some(({ row, col }) =>
      neighbours(row, col, n).some(([r, c]) => state.board[r * n + c] !== null),
    );
    if (!touches) return err("not-connected", "Je woord moet aansluiten op stenen die al op het bord liggen.");
  }

  const newCells = new Set(placed.map((t) => t.row * n + t.col));
  const words: FormedWord[] = [];
  const add = (start: Coord, dir: "H" | "V") => {
    const w = wordAt(temp, layout, newCells, start, dir);
    if (w) words.push(w);
  };

  if (placed.length > 1) {
    const main = sameRow ? "H" : "V";
    const cross = sameRow ? "V" : "H";
    add(placed[0], main);
    for (const t of placed) add(t, cross);
  } else {
    add(placed[0], "H");
    add(placed[0], "V");
  }

  if (words.length === 0) return err("too-short", "Een woord moet minstens 2 letters hebben.");

  return {
    ok: true,
    value: { placed, words, wordScore: words.reduce((s, w) => s + w.score, 0) },
  };
}

function neighbours(row: number, col: number, n: number): [number, number][] {
  return (
    [
      [row - 1, col],
      [row + 1, col],
      [row, col - 1],
      [row, col + 1],
    ] as [number, number][]
  ).filter(([r, c]) => r >= 0 && c >= 0 && r < n && c < n);
}

/** The full word through `start` in direction `dir`, or null if it is a single letter. */
function wordAt(
  board: Board,
  layout: BoardLayout,
  newCells: Set<number>,
  start: Coord,
  dir: "H" | "V",
): FormedWord | null {
  const n = layout.size;
  const [dr, dc] = dir === "H" ? [0, 1] : [1, 0];
  let { row, col } = start;
  while (row - dr >= 0 && col - dc >= 0 && board[(row - dr) * n + (col - dc)]) {
    row -= dr;
    col -= dc;
  }
  const cells: WordCell[] = [];
  while (row < n && col < n && board[row * n + col]) {
    const index = row * n + col;
    const tile = board[index]!;
    const isNew = newCells.has(index);
    cells.push({
      row,
      col,
      letter: tile.letter,
      points: tile.isBlank ? 0 : tile.points,
      isNew,
      premium: isNew ? layout.premiums[index] : null,
    });
    row += dr;
    col += dc;
  }
  if (cells.length < 2) return null;
  const letters = cells.map((c) => c.letter);
  return {
    key: lettersToKey(letters),
    display: lettersToDisplay(letters),
    direction: dir,
    cells,
    score: scoreWord(cells),
  };
}

/** Letter premiums multiply the tile, word premiums multiply the whole word. Only new tiles count. */
export function scoreWord(cells: WordCell[]): number {
  let sum = 0;
  let multiplier = 1;
  for (const c of cells) {
    let points = c.points;
    if (c.premium === "DL") points *= 2;
    if (c.premium === "TL") points *= 3;
    if (c.premium === "DW") multiplier *= 2;
    if (c.premium === "TW") multiplier *= 3;
    sum += points;
  }
  return sum * multiplier;
}
