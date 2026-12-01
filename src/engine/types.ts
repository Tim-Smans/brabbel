/**
 * Brabbel game engine — core types.
 *
 * The engine is pure TypeScript: no React, no database, no I/O. The server is
 * authoritative and runs these functions; the client may run them for previews.
 */

/** A concrete dictionary. A game uses one or more of them (Japanese only on its own). */
export type DictLanguage = "nl" | "en" | "de" | "fr" | "it" | "sv" | "ja";

/** Old single-choice language setting, still found in games stored before multi-language support. */
export type LegacyLanguage = "nl" | "en" | "mix";

/** "A".."Z", "IJ" for the Dutch IJ tile, "Å"/"Ä"/"Ö" for Swedish, or one hiragana character. */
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
  /** Multi-language games: bonus points when one move needs words from two different languages. 0 = off. */
  bilingualBonus: number;
  /**
   * Accept words from the group's Brabbelboek, and at the end of the game let
   * the players choose one of this game's approved words to add to it.
   */
  brabbelboek: boolean;
  /** Allow a player to dispute a rejected word and let the others vote. */
  disputes: boolean;
  /** What happens when a dispute is voted down. */
  failedDisputePenalty: "lose-turn" | "none";
}

export interface GameSettings {
  /** Dictionaries a word may come from. Read through `languagesOf()`, which also handles old games. */
  languages: DictLanguage[];
  /** @deprecated Only present in games and lobbies stored before `languages` existed. */
  language?: LegacyLanguage;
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
export type WordSource = DictLanguage | "brabbel" | "dispute";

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

/** A word the group approved during this game: a candidate for the Brabbelboek. */
export interface BrabbelCandidate extends WordRef {
  /** Who disputed it. Every player gets one approved dispute per game. */
  playerId: string;
}

/** After the game: the players choose one candidate for the Brabbelboek. */
export interface BrabbelVote {
  /** Keys still in the race: every candidate, or only the tied ones in a tiebreak. */
  options: string[];
  /** 1 = the vote, 2 = tiebreak between the tied words. A tie after that is settled by lot. */
  round: number;
  /** Humans who vote (bots don't). */
  voters: string[];
  /** voterId -> chosen key */
  votes: Record<string, string>;
  deadline: number | null;
  /** The chosen key, once decided. */
  winner: string | null;
  byLot: boolean;
}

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
  /** When the game started (ms). Missing in games created before this was tracked. */
  startedAt?: number;
  /** When the game ended (ms). */
  endedAt?: number;
  /** Words approved by vote in this game (missing in older games). */
  brabbelCandidates?: BrabbelCandidate[];
  /** The Brabbelboek vote after the game, when there were two or more candidates. */
  brabbelVote?: BrabbelVote | null;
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
  | { type: "resolveDispute" }
  /** After the game: vote for the word that goes into the Brabbelboek. */
  | { type: "brabbelVote"; playerId: string; key: string }
  /** Anyone may send this once the Brabbelboek vote deadline has passed. */
  | { type: "resolveBrabbelVote" };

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
  | { type: "game-ended"; reason: EndReason; winnerIds: string[] }
  | { type: "brabbel-vote-started"; options: string[]; round: number }
  /** This word goes into the Brabbelboek for good. */
  | { type: "brabbel-chosen"; word: BrabbelCandidate; byLot: boolean };

export type ActionResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; error: GameError };
