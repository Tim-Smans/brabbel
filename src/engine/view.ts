import type { GameState, Tile } from "./types";

export interface PlayerView {
  id: string;
  score: number;
  resigned: boolean;
  rackCount: number;
  /** Only present for the viewing player. */
  rack?: Tile[];
}

export type GameView = Omit<GameState, "bag" | "players" | "rngState" | "lastRejection"> & {
  bagCount: number;
  players: PlayerView[];
  /** Only present when the viewer's own play was rejected. */
  lastRejection: GameState["lastRejection"];
};

/**
 * What one player is allowed to see. Never send the raw GameState to a client:
 * it contains the bag order and every rack.
 */
export function viewForPlayer(state: GameState, viewerId: string | null): GameView {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { bag, players, rngState, lastRejection, ...rest } = state;
  return {
    ...structuredClone(rest),
    bagCount: bag.length,
    players: players.map((p) => ({
      id: p.id,
      score: p.score,
      resigned: p.resigned,
      rackCount: p.rack.length,
      ...(p.id === viewerId || state.status === "ended" ? { rack: structuredClone(p.rack) } : {}),
    })),
    lastRejection: lastRejection && lastRejection.playerId === viewerId ? structuredClone(lastRejection) : null,
  };
}
