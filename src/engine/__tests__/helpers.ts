import { applyAction, createGame, createLexicon, tileSetFor, type EngineContext, type GameAction, type GameState, type Placement } from "..";
import type { SettingsInput } from "../settings";

export const NOW = 1_000_000;

export const lexicon = createLexicon({
  nl: ["kat", "as", "ijs", "bananen", "te", "katten"],
  en: ["cat", "cats", "en"],
  de: ["katze", "hund"],
  fr: ["chat", "ou"],
  ja: ["ねこ", "こい", "がっこう"],
});

export function ctx(overrides: Partial<EngineContext> = {}): EngineContext {
  return { now: NOW, lexicon, ...overrides };
}

export function newGame(players = ["p1", "p2"], settings: SettingsInput = {}): GameState {
  return createGame({ playerIds: players, settings: { turnSeconds: 0, ...settings }, seed: 42, now: NOW });
}

/** Replace a player's rack with known letters. `null` = blank. */
export function setRack(state: GameState, playerId: string, letters: (string | null)[]) {
  const set = tileSetFor(state.settings.languages);
  const player = state.players.find((p) => p.id === playerId)!;
  player.rack = letters.map((letter, i) => ({
    id: `${playerId}-${i}`,
    letter,
    points: letter === null ? 0 : set.letters[letter].points,
  }));
}

/** Build placements for a word, using the player's rack tiles in order of letters. */
export function word(
  state: GameState,
  playerId: string,
  letters: string[],
  start: { row: number; col: number },
  dir: "H" | "V",
  blanks: Record<number, string> = {},
): Placement[] {
  const rack = [...state.players.find((p) => p.id === playerId)!.rack];
  return letters.map((letter, i) => {
    const isBlank = i in blanks;
    const index = rack.findIndex((t) => (isBlank ? t.letter === null : t.letter === letter));
    if (index === -1) throw new Error(`No ${letter} in rack of ${playerId}`);
    const [tile] = rack.splice(index, 1);
    return {
      tileId: tile.id,
      row: start.row + (dir === "V" ? i : 0),
      col: start.col + (dir === "H" ? i : 0),
      ...(isBlank ? { blankLetter: blanks[i] } : {}),
    };
  });
}

export function act(state: GameState, action: GameAction, context: EngineContext = ctx()) {
  const result = applyAction(state, action, context);
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result;
}
