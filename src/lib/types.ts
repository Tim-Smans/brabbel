import type { GameError, GameEvent, GameView } from "@/engine";
import type { SettingsInput } from "@/engine/settings";

/** Data shapes shared between server actions and client components. */

export interface PlayerInfo {
  id: string;
  displayName: string;
  username: string;
  avatarUrl: string | null;
}

export interface LobbyView {
  id: string;
  code: string;
  hostId: string;
  status: "open" | "started" | "closed";
  settings: SettingsInput;
  gameId: string | null;
  players: (PlayerInfo & { ready: boolean })[];
}

export interface OnlineGameView {
  id: string;
  version: number;
  view: GameView;
  players: PlayerInfo[];
  /** Server clock when this view was made, to correct client clock skew. */
  serverNow: number;
}

export type ActionOutcome =
  | { ok: true; events: GameEvent[]; game: OnlineGameView }
  | { ok: false; error: GameError };

export const TURN_TIMER_OPTIONS = [0, 60, 120, 300, 600] as const;
export const MAX_LOBBY_PLAYERS = 4;
