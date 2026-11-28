import type { GameError, GameEvent, GameView } from "@/engine";
import type { SettingsInput } from "@/engine/settings";

/** Data shapes shared between server actions and client components. */

export interface PlayerInfo {
  id: string;
  displayName: string;
  username: string;
  avatarUrl: string | null;
}

/** A player in a game, with the rating change once the game has ended. */
export interface GamePlayerInfo extends PlayerInfo {
  ratingBefore: number | null;
  ratingAfter: number | null;
}

export interface LobbyView {
  id: string;
  code: string;
  hostId: string;
  status: "open" | "started" | "closed";
  settings: SettingsInput;
  gameId: string | null;
  players: (PlayerInfo & { ready: boolean })[];
  /** Bot player ids; they take seats too. */
  bots: string[];
}

export interface OnlineGameView {
  id: string;
  /** The lobby the game came from; its chat continues in the game. */
  lobbyId: string | null;
  version: number;
  view: GameView;
  players: GamePlayerInfo[];
  /** Server clock when this view was made, to correct client clock skew. */
  serverNow: number;
}

export type ActionOutcome =
  | { ok: true; events: GameEvent[]; game: OnlineGameView }
  | { ok: false; error: GameError };

export interface ChatMessage {
  id: number;
  userId: string;
  text: string;
  createdAt: string;
}

export interface FriendsOverview {
  friends: PlayerInfo[];
  incoming: PlayerInfo[];
  outgoing: PlayerInfo[];
}

/** Someone from one of your Discord servers who isn't your friend yet. */
export interface FriendSuggestion extends PlayerInfo {
  /** Names of the shared Discord servers. */
  servers: string[];
}

export interface InviteView {
  id: number;
  code: string;
  from: PlayerInfo;
  createdAt: string;
}

export const TURN_TIMER_OPTIONS = [0, 60, 120, 300, 600] as const;
export const MAX_LOBBY_PLAYERS = 4;
