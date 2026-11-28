/**
 * Brabbel game engine — core types.
 *
 * The engine is pure TypeScript: no React, no database, no I/O. The server is
 * authoritative and runs these functions; the client may run them for previews.
 */

/** Language mode of a lobby. `mix` accepts words from both dictionaries. */
export type Language = "nl" | "en" | "mix";

/** A concrete dictionary. */
export type DictLanguage = "nl" | "en";

/** "A".."Z", or "IJ" for the Dutch IJ tile. */
export type Letter = string;

export type Premium = "DL" | "TL" | "DW" | "TW";

export interface Coord {
  row: number;
  col: number;
}

/** A tile in the bag or on a rack. `letter === null` means a blank tile. */
export interface Tile {
  id: string;
  letter: Letter | null;
  points: number;
}

/** A tile that lies on the board. Blanks carry the letter the player chose. */
export interface BoardTile {
  tileId: string;
  letter: Letter;
  points: number;
  isBlank: boolean;
  playedBy: string;
  turn: number;
}

/** Row-major array of `size * size` cells. */
export type Board = (BoardTile | null)[];

/** One tile the player wants to put on the board. */
export interface Placement extends Coord {
  tileId: string;
  /** Required for blank tiles: the letter the blank represents. */
  blankLetter?: Letter;
}

/** Lobby-level feature flags. Add new house rules here. */
export interface FeatureFlags {
  /** Mix mode only: bonus points when one move forms both an NL-only and an EN-only word. 0 = off. */
  bilingualBonus: number;
  /** Accept words from the group's Brabbelboek (words approved earlier by vote). */
  brabbelboek: boolean;
  /** Allow a player to dispute a rejected word and let the others vote. */
  disputes: boolean;
  /** What happens when a dispute is voted down. */
  failedDisputePenalty: "lose-turn" | "none";
}

export interface GameSettings {
  language: Language;
  layoutId: string;
  rackSize: number;
  bingoBonus: number;
  /** Seconds per turn. 0 = no timer. */
  turnSeconds: number;
  /** Seconds the voters get during a dispute. 0 = wait until everybody voted. */
  disputeSeconds: number;
  features: FeatureFlags;
}

export interface PlayerState {
  id: string;
  rack: Tile[];
  score: number;
  resigned: boolean;
}

/** Where an accepted word came from. */
export type WordSource = "nl" | "en" | "brabbel" | "dispute";

export interface WordCell extends Coord {
  letter: Letter;
  points: number;
  isNew: boolean;
  /** Only set for newly placed tiles (premiums count once). */
  premium: Premium | null;
}

export interface FormedWord {
  /** Lookup key: uppercase, IJ tile encoded as "Ĳ". */
  key: string;
  /** Human-readable: IJ tile shown as "IJ". */
  display: string;
  direction: "H" | "V";
  cells: WordCell[];
  score: number;
}

export interface CheckedWord {
  word: FormedWord;
  sources: WordSource[];
  valid: boolean;
}

export interface WordRef {
  key: string;
  display: string;
}

export interface PlayedWord extends WordRef {
  score: number;
  sources: WordSource[];
}

export type MoveRecord =
  | {
      type: "play";
      playerId: string;
      turn: number;
      placements: Placement[];
      words: PlayedWord[];
      score: number;
      bonuses: { bingo: number; bilingual: number };
      disputed: boolean;
    }
  | { type: "exchange"; playerId: string; turn: number; count: number }
  | {
      type: "pass";
      playerId: string;
      turn: number;
      reason: "pass" | "timeout" | "failed-dispute";
    }
  | { type: "resign"; playerId: string; turn: number };

/** The last play of the current player that the dictionary rejected. */
export interface Rejection {
  playerId: string;
  placements: Placement[];
  invalidWords: WordRef[];
}

export interface Dispute {
  playerId: string;
  placements: Placement[];
  /** Tiles as they would lie on the board, so voters can see the play. */
  tiles: (Coord & { letter: Letter; points: number; isBlank: boolean })[];
  /** The words that are being disputed. */
  words: WordRef[];
  /** voterId -> approve? */
  votes: Record<string, boolean>;
  deadline: number | null;
}

export type GameStatus = "playing" | "disputing" | "ended";

export type EndReason = "out" | "scoreless" | "resign";

export interface GameState {
  version: 1;
  settings: GameSettings;
  board: Board;
  bag: Tile[];
  players: PlayerState[];
  currentPlayerIndex: number;
  turn: number;
  scorelessTurns: number;
  status: GameStatus;
  turnDeadline: number | null;
  lastRejection: Rejection | null;
  dispute: Dispute | null;
  moves: MoveRecord[];
  rngState: number;
  endReason: EndReason | null;
  winnerIds: string[];
}

export interface GameError {
  code: string;
  message: string;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: GameError };

/** Dictionary lookup, injected so tests and server can supply their own word lists. */
export interface Lexicon {
  has(lang: DictLanguage, key: string): boolean;
}

export interface EngineContext {
  /** Current time in ms (Date.now() on the server). */
  now: number;
  lexicon: Lexicon;
  /** Word keys the group approved earlier. */
  brabbelboek?: ReadonlySet<string>;
}

export type GameAction =
  | { type: "play"; playerId: string; placements: Placement[] }
  | { type: "exchange"; playerId: string; tileIds: string[] }
  | { type: "pass"; playerId: string }
  | { type: "resign"; playerId: string }
  | { type: "dispute"; playerId: string }
  | { type: "vote"; playerId: string; approve: boolean }
  /** Anyone may send this once the turn deadline has passed. */
  | { type: "timeout" }
  /** Anyone may send this once the dispute deadline has passed. */
  | { type: "resolveDispute" };

export type GameEvent =
  | { type: "move-played"; move: MoveRecord }
  | { type: "move-rejected"; playerId: string; invalidWords: WordRef[] }
  | { type: "dispute-started"; playerId: string; words: WordRef[] }
  | {
      type: "dispute-resolved";
      approved: boolean;
      words: WordRef[];
      votes: Record<string, boolean>;
    }
  | { type: "game-ended"; reason: EndReason; winnerIds: string[] };

export type ActionResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; error: GameError };
